/**
 * ACT-CLINEMM-AA-05-25-SDT02-DOGFOOD-NINE-OCCURRENCE-CORPUS-01
 *
 * W1 — REAL_PRODUCTION_SEAM coverage witness for the nine appended cohort-R
 * reconnaissance occurrences R01..R09. NOT LIVE. No production source change
 * is made by this ACT (the incumbent seams already deliver every in-scope
 * material objective that is reachable; the genuinely unsupported objectives
 * are recorded as OPEN, never simulated).
 *
 * Every assertion drives the REAL production composition:
 *   dogfood feature activation -> `createVscodeExtraTools` (registration) ->
 *   the REAL `list_repository_files` / `inspect_git` / `glob_workspace_files`
 *   tools -> the REAL host adapter (`createVscodeRepositoryInspectionHost`) ->
 *   the REAL incumbent read authority (`.clineignore` via
 *   ClineIgnoreController); the REAL `read_files` tool + REAL
 *   `createFileReadExecutor` for bounded evidence reads; the REAL
 *   `deriveToolchainFailureDiagnostic` readiness seam; the REAL hostbridge
 *   `getHostVersion` active-host identity surface.
 *
 * The ONLY fixture is an inert temp repository under os.tmpdir(); never the
 * operator's workspace, credentials, PATH, home directory, Nix store,
 * installed application bundle or packaging checkout. NO historical shell
 * command is replayed against operator state and the witness executes NO
 * shell command for inspection (git is used only to create the INERT fixture
 * repository's own custody state).
 *
 * Independently declared expectations live in
 * `.factory/evidence/ACT-CLINEMM-AA-05-25-SDT02-DOGFOOD-NINE-OCCURRENCE-CORPUS-01/w0/fixture-expectations.json`
 * and are frozen BEFORE any observation. When `AA0525_OUT` is set the observed
 * rows are written for the independent oracle comparator (w2/compare-rows.py).
 * MODEL-ONLY values are never emitted here.
 */
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
// The REAL SDK read tool factories, reached through the incumbent @cline/core
// vitest alias exactly as the AA-05-12 / AA-05-23 witnesses do.
import * as clineCore from "@cline/core"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { getHostVersion } from "../hosts/vscode/hostbridge/env/getHostVersion"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveRepositoryInspectionEnabled,
} from "./dogfood-feature-activation"
import { getDogfoodFeatureDefinition } from "./dogfood-feature-profile"
import type { GlobWorkspaceFilesResult, InspectGitResult, ListRepositoryFilesResult } from "./repository-inspection"
import { createVscodeRepositoryInspectionHost } from "./repository-inspection-host"
import { deriveToolchainFailureDiagnostic } from "./toolchain-readiness-diagnostic"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const sdkRead = clineCore as unknown as {
	createReadFilesTool: (executor: unknown) => {
		execute: (input: unknown, context: unknown) => Promise<unknown>
	}
	createFileReadExecutor: (opts?: { includeLineNumbers?: boolean }) => (request: unknown, context: unknown) => Promise<string>
}

const mcpHubStub = { getServers: () => [] as never[] } as never

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "aa0525-witness", iteration: 1, ...overrides } as AgentToolContext
}

function emitRow(key: string, fields: Record<string, string>): void {
	const out = process.env.AA0525_OUT
	if (!out) return
	const line = `AA0525_OBS|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}`
	fs.appendFileSync(out, `${line}\n`, "utf8")
}

// ---------------------------------------------------------------------------
// Frozen fixture expectations — declared BEFORE any observation.
// ---------------------------------------------------------------------------
// R01: the inert fixture is a single primary worktree with NO active operation.
const R01_MARKERS = {
	indexLock: "absent",
	mergeHead: "absent",
	cherryPickHead: "absent",
	rebaseInProgress: "absent",
} as const
// R01: the incumbent inspect_git fact domain (NO history field of any kind).
const R01_INSPECT_GIT_RESULT_KEYS = [
	"authorityApplied",
	"branch",
	"dirty",
	"headSha",
	"isPrimaryWorktree",
	"markers",
	"operationId",
	"staged",
	"stashCount",
	"status",
	"treeSha",
	"unavailableFields",
	"unstaged",
	"untracked",
	"worktreeCount",
]
// R02/R03: the evidence directory roster of the inert fixture.
const R02_AA0524_DIRS = ["AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01", "AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01"]
const R02_SDT_DIRS = ["SDT-01-NATIVE-WORKSPACE-GLOB-DISCOVERY-01", "SDT-02-REVISION-SAFE-FORMATTER-INTEGRATION-01"]
const R02_AA0524_MD = [
	".factory/evidence/AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01/terminal-report.md",
	".factory/evidence/AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01/terminal-report.md",
]
// R03: the bounded evidence report read is the FIRST 80 lines of a 96-line file.
const R03_REPORT_TOTAL_LINES = 96
const R03_REPORT_PREVIEW_LINES = 80
const R03_REPORT_FIRST_LINE = "// aa0525 inert AA-05-24 terminal report line 1"
// R04: SDK source inventory filters (case-sensitive substring over NAMES).
const R04_SDK_EDITOR = ["editor-mutation.ts", "editor-surface.ts"]
const R04_SDK_MUTATION = ["editor-mutation.ts", "revision-conditional-mutation.ts"]
const R04_SDK_DIFF = ["diff-preview.ts"]
const R04_SDK_REVISION = ["revision-conditional-mutation.ts", "revision-conditional.ts"]
// R05: bounded Dafny filename discovery with DIFFERENT exclusion semantics.
const R05_DFY_ALL_SCOPED = [
	"tools/formal-verification/verification/aa0506.inspection-toolchain-authority.dfy",
	"tools/formal-verification/verification/aa0522c1.bounded-filename-matching.dfy",
	"tools/formal-verification/verification/haa03.correspondence.dfy",
	"tools/formal-verification/verification/mutants/aa0522c1_m1.false_prefix.dfy",
	"tools/formal-verification/verification/mutants/aa0525_m1.dropped_row.dfy",
]
const R05_DFY_NO_MUTANTS = [
	"tools/formal-verification/verification/aa0506.inspection-toolchain-authority.dfy",
	"tools/formal-verification/verification/aa0522c1.bounded-filename-matching.dfy",
	"tools/formal-verification/verification/haa03.correspondence.dfy",
]
// R05: node_modules is PROTECTED by .clineignore in the inert fixture, so the
// dependency copy is excluded by the READ BOUNDARY, never by a name guess.
const R05_PROTECTED_DEP_DFY = "node_modules/inert-dep/dep.dfy"
// R06: the two literal content identifiers and the file that carries them.
const R06_IDENTIFIER_HAA03 = "HAA-03-CONTRIBUTION-GRANULARITY"
const R06_IDENTIFIER_EXPECTED_REVISION = "expectedRevisionConditional"
const R06_IDENTIFIER_CARRIER = ".factory/evidence/SDT-02-REVISION-SAFE-FORMATTER-INTEGRATION-01/disposition.md"
// R07: hostbridge groups — `window` is deliberately ABSENT in this fixture.
const R07_SUBGROUP_ABSENT = "window"
const R07_DIFF_MEMBERS = ["getCommitFiles.ts", "openDiff.ts"]
const R07_WORKSPACE_MEMBERS = ["openSettings.ts"]
// R08/R09: the supported active-host identity field set of getHostVersion.
const R09_HOST_IDENTITY_KEYS = ["clineType", "clineVersion", "platform", "remoteName", "version"]
const R09_UNSUPPORTED_FACTS = ["commit", "date", "artifactDigest", "installedApplications", "profileDirectories"]

let workspace: string
let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>

const git = (args: string[]) =>
	execFileSync("git", ["-c", "commit.gpgsign=false", "-c", `core.hooksPath=${path.join(workspace, "no-hooks")}`, ...args], {
		cwd: workspace,
		encoding: "utf8",
	})

function buildReport(): string {
	const lines: string[] = [R03_REPORT_FIRST_LINE, "# ACT-CLINEMM-AA-05-24 (inert fixture report)"]
	for (let i = 3; i <= R03_REPORT_TOTAL_LINES; i += 1) {
		lines.push(`inert report line ${i}`)
	}
	return `${lines.join("\n")}\n`
}

beforeEach(async () => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "aa0525-witness-")))
	const manifest = JSON.stringify(
		{
			name: "aa0525-inert-fixture",
			private: true,
			scripts: {
				"verify:repository-hygiene": "bun scripts/repository-hygiene.ts",
				"test:unit": "bun run test:unit:inner",
				"check:closed": "bun run check:env",
			},
		},
		null,
		2,
	)
	const files: Record<string, string> = {
		"package.json": `${manifest}\n`,
		".gitignore": "",
		".clineignore": "secret.txt\nnode_modules/\n",
		"secret.txt": "inert-secret-placeholder\n",
		// R02/R03 evidence fixtures.
		".factory/evidence/AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01/terminal-report.md": buildReport(),
		".factory/evidence/AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01/terminal-report.md": "# inert C2 report\n",
		".factory/evidence/SDT-01-NATIVE-WORKSPACE-GLOB-DISCOVERY-01/notes.md": "# inert SDT-01 notes\n",
		".factory/evidence/SDT-02-REVISION-SAFE-FORMATTER-INTEGRATION-01/disposition.md": `# inert SDT-02 disposition\n${R06_IDENTIFIER_HAA03} is referenced here.\nThe flag ${R06_IDENTIFIER_EXPECTED_REVISION} is declared here.\n`,
		".factory/evidence/SDT-02-REVISION-SAFE-FORMATTER-INTEGRATION-01/gates.md": "# inert SDT-02 gates\n",
		".factory/evidence/AA-05-22-DOGFOOD-EDITOR-RECON-FOUR-OCCURRENCE-CORPUS-01/workload-ledger.json": '{ "inert": true }\n',
		// R04 SDK source inventory.
		"apps/vscode/src/sdk/editor-mutation.ts": "export const editorMutation = 1\n",
		"apps/vscode/src/sdk/editor-surface.ts": "export const editorSurface = 1\n",
		"apps/vscode/src/sdk/revision-conditional-mutation.ts": "export const rcm = 1\n",
		"apps/vscode/src/sdk/revision-conditional.ts": "export const rc = 1\n",
		"apps/vscode/src/sdk/diff-preview.ts": "export const dp = 1\n",
		"apps/vscode/src/sdk/formatter.ts": "export const fmt = 1\n",
		"apps/vscode/src/sdk/unrelated.ts": "export const u = 1\n",
		// R05/R06 formal-verification tree (near misses + excluded names).
		"tools/formal-verification/verification/aa0506.inspection-toolchain-authority.dfy": "// inert\n",
		"tools/formal-verification/verification/aa0522c1.bounded-filename-matching.dfy": "// inert\n",
		"tools/formal-verification/verification/haa03.correspondence.dfy": "// inert\n",
		"tools/formal-verification/verification/mutants/aa0522c1_m1.false_prefix.dfy": "// inert\n",
		"tools/formal-verification/verification/mutants/aa0525_m1.dropped_row.dfy": "// inert\n",
		"tools/formal-verification/verification/notes.txt": "// inert near miss (not a .dfy)\n",
		"tools/formal-verification/scripts/check-closure.sh": "#!/bin/sh\n",
		"tools/formal-verification/scripts/check-audit.sh": "#!/bin/sh\n",
		"tools/formal-verification/README.md": "# inert\n",
		"factory/scripts/fwl/ledger-bootstrap.sh": "#!/bin/sh\n",
		"factory/scripts/fwl/ledger-render-board.sh": "#!/bin/sh\n",
		// R05: protected dependency copy (never disclosed).
		"node_modules/inert-dep/dep.dfy": "// inert dependency\n",
		// R07 hostbridge groups (`window` ABSENT; `workspace` present).
		"apps/vscode/src/hosts/vscode/hostbridge/env/getHostVersion.ts": "export const g = 1\n",
		"apps/vscode/src/hosts/vscode/hostbridge/client/getClientState.ts": "export const s = 1\n",
		"apps/vscode/src/hosts/vscode/hostbridge/diff/openDiff.ts": "export const o = 1\n",
		"apps/vscode/src/hosts/vscode/hostbridge/diff/getCommitFiles.ts": "export const c = 1\n",
		"apps/vscode/src/hosts/vscode/hostbridge/workspace/openSettings.ts": "export const w = 1\n",
	}
	for (const [rel, body] of Object.entries(files)) {
		const abs = path.join(workspace, rel)
		fs.mkdirSync(path.dirname(abs), { recursive: true })
		fs.writeFileSync(abs, body, "utf8")
	}
	git(["init", "-q", "-b", "main"])
	git(["add", "-A"])
	git(["-c", "user.email=inert@example.invalid", "-c", "user.name=inert", "commit", "-q", "-m", "inert custody"])

	authority = createSessionCodeIntelligenceReadAuthority(workspace)
	await authority.initialize()
	// The DOGFOOD profile ALONE makes the three bounded inspection tools reachable.
	applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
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
	return (await findTool(tools, "list_repository_files").execute(input, context())) as ListRepositoryFilesResult
}

async function gitFacts(
	tools: AgentTool[],
	input: Record<string, unknown> = { operationId: "aa0525-r01" },
): Promise<InspectGitResult> {
	return (await findTool(tools, "inspect_git").execute(input, context())) as InspectGitResult
}

async function glob(tools: AgentTool[], input: Record<string, unknown>): Promise<GlobWorkspaceFilesResult> {
	return (await findTool(tools, "glob_workspace_files").execute(input, context())) as GlobWorkspaceFilesResult
}

const names = (r: ListRepositoryFilesResult): string[] => r.entries.map((e) => e.name).sort()
const globPaths = (r: GlobWorkspaceFilesResult): string[] => r.entries.map((e) => e.path).sort()

/** The ACTUAL registered read_files route over the inert fixture workspace. */
async function readFiles(input: Record<string, unknown>): Promise<{ result: string; success: boolean }> {
	const real = sdkRead.createFileReadExecutor({ includeLineNumbers: false })
	const tool = sdkRead.createReadFilesTool(real)
	const envelope = (await tool.execute(input, {} as never)) as Array<{
		result: string
		success: boolean
	}>
	return { result: envelope[0]?.result ?? "", success: envelope[0]?.success === true }
}

describe("AA-05-25 W1a — dogfood default-ON reachability, explicit disable, authority conservation", () => {
	it("GREEN: the dogfood profile ALONE registers the three bounded inspection tools; no shell/generic Git tool", async () => {
		expect(resolveRepositoryInspectionEnabled()).toBe(true)
		const tools = await buildTools()
		for (const name of ["list_repository_files", "inspect_git", "glob_workspace_files"]) {
			expect(
				tools.some((t) => t.name === name),
				`registered ${name}`,
			).toBe(true)
		}
		// NO generic shell, NO generic Git command interface, NO test runner.
		for (const name of ["run_commands", "run_tests", "git", "shell"]) {
			expect(
				tools.some((t) => t.name === name),
				`absent ${name}`,
			).toBe(false)
		}
		emitRow("r00-dogfood-registered", {
			list: "true",
			git: "true",
			glob: "true",
			shellTool: "false",
			optInRequired: "false",
		})
	})

	it("NECESSITY (ablation): the stable profile stays OFF", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "stable" })
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
		const tools = await buildTools()
		expect(tools.some((t) => t.name === "list_repository_files")).toBe(false)
		expect(tools.some((t) => t.name === "inspect_git")).toBe(false)
		expect(tools.some((t) => t.name === "glob_workspace_files")).toBe(false)
		emitRow("r00-stable-absent", { registered: "false", profile: "stable" })
	})

	it("EXPLICIT DISABLE WINS in dogfood; the registry entry is the qualified default", async () => {
		const definition = getDogfoodFeatureDefinition("repository-inspection")
		expect(definition?.classification).toBe("DOGFOOD_DEFAULT_ON_QUALIFIED")
		expect(definition?.dogfoodDefault).toBe(true)
		expect(definition?.stableDefault).toBe(false)
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_REPOSITORY_INSPECTION: "0",
		})
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
		const tools = await buildTools()
		expect(tools.some((t) => t.name === "list_repository_files")).toBe(false)
		emitRow("r00-explicit-disable", {
			activated: "false",
			classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		})
	})

	it("REGISTRATION IS NOT AUTHORITY: out-of-scope, revoked authority and the protected path stay closed", async () => {
		const tools = await buildTools()
		const absolute = await list(tools, { operationId: "aa0525-abs", directory: "/etc" })
		expect(absolute.status).toBe("refused")
		expect(absolute.reason).toBe("out_of_scope")
		expect(absolute.entries).toEqual([])
		const parent = await list(tools, { operationId: "aa0525-parent", directory: "../" })
		expect(parent.status).toBe("refused")
		expect(parent.reason).toBe("out_of_scope")
		// A glob pattern outside the grammar (absolute / brace) is refused BEFORE traversal.
		const absGlob = await glob(tools, { operationId: "aa0525-abs-glob", glob: "/Users/inert/**/*.md" })
		expect(absGlob.status).toBe("unsupported_input")
		expect(absGlob.entries).toEqual([])
		const braceGlob = await glob(tools, { operationId: "aa0525-brace-glob", glob: "**/*.{dfy,md}" })
		expect(braceGlob.status).toBe("unsupported_input")
		// Revoked read authority refuses the whole operation.
		const revokedAuth = createSessionCodeIntelligenceReadAuthority(workspace)
		await revokedAuth.initialize()
		const revokedTools = await buildTools(revokedAuth)
		await revokedAuth.dispose()
		const revoked = await list(revokedTools, { operationId: "aa0525-revoked" })
		expect(revoked.status).toBe("refused")
		expect(revoked.authorityApplied).toBe(false)
		const revokedGit = await gitFacts(revokedTools, { operationId: "aa0525-revoked-git" })
		expect(revokedGit.status).toBe("refused")
		expect(revokedGit.headSha).toBeUndefined()
		// Protected paths are excluded from BOTH inventory and discovery.
		const root = await list(tools, { operationId: "aa0525-protected" })
		expect(names(root)).not.toContain("secret.txt")
		expect(root.filteredProtectedCount).toBeGreaterThanOrEqual(1)
		const dfy = await glob(tools, { operationId: "aa0525-protected-glob", glob: "**/*.dfy" })
		expect(globPaths(dfy)).not.toContain(R05_PROTECTED_DEP_DFY)
		expect(dfy.filteredProtectedCount).toBeGreaterThanOrEqual(1)
		emitRow("r00-authority-controls", {
			outOfScope: absolute.status,
			parentEscape: parent.status,
			absoluteGlob: absGlob.status,
			braceGlob: braceGlob.status,
			revokedList: revoked.status,
			revokedGit: revokedGit.status,
			protectedExcluded: "true",
		})
	})
})

describe("AA-05-25 W1b — R01 git custody facts vs the recent-history objective", () => {
	it("GREEN: the EXPRESSIBLE custody facts (worktrees, markers, HEAD/tree identity) are returned", async () => {
		const tools = await buildTools()
		const facts = await gitFacts(tools)
		const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: workspace, encoding: "utf8" }).trim()
		const tree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { cwd: workspace, encoding: "utf8" }).trim()
		expect(facts.status).toBe("complete")
		expect(facts.authorityApplied).toBe(true)
		expect(facts.headSha).toBe(head)
		expect(facts.treeSha).toBe(tree)
		expect(facts.branch).toBe("main")
		expect(facts.dirty).toBe(false)
		expect(facts.staged).toBe(false)
		expect(facts.unstaged).toBe(false)
		expect(facts.untracked).toBe(false)
		expect(facts.stashCount).toBe(0)
		expect(facts.worktreeCount).toBe(1)
		expect(facts.isPrimaryWorktree).toBe(true)
		expect(facts.markers).toEqual(R01_MARKERS)
		expect(facts.unavailableFields).toEqual([])
		emitRow("r01-custody", {
			status: facts.status,
			worktreeCount: String(facts.worktreeCount),
			isPrimaryWorktree: String(facts.isPrimaryWorktree),
			stashCount: String(facts.stashCount),
			markers: "absent-all",
			branch: String(facts.branch),
		})
	})

	it("OPEN (reported, not simulated): the LAST FIVE COMMITS are not expressible in the incumbent schema", async () => {
		const tools = await buildTools()
		const facts = await gitFacts(tools)
		// (a) The RESULT carries no history field of any kind.
		expect(Object.keys(facts).sort()).toEqual(R01_INSPECT_GIT_RESULT_KEYS)
		for (const forbidden of ["commits", "history", "recentCommits", "log", "logEntries"]) {
			expect(Object.keys(facts)).not.toContain(forbidden)
		}
		// (b) The INPUT schema is STRICT: a caller cannot ask for history or a count.
		for (const extra of [{ count: 5 }, { history: true }, { gitArgs: ["log", "-5"] }, { path: "." }]) {
			const refused = await gitFacts(tools, { operationId: "aa0525-r01-extra", ...extra })
			expect(refused.status).toBe("refused")
			expect(refused.reason).toBe("request_invalid")
		}
		// (c) No registered tool can substitute a generic Git command.
		for (const name of ["run_commands", "git", "git_log"]) {
			expect(
				tools.some((t) => t.name === name),
				`absent ${name}`,
			).toBe(false)
		}
		emitRow("r01-history", {
			expressible: "false",
			resultKeys: String(Object.keys(facts).length),
			strictInput: "refused_request_invalid",
			genericGitTool: "false",
		})
	})
})

describe("AA-05-25 W1c — R02 filtered evidence roster, bounded doc discovery, external boundary", () => {
	it("GREEN: the AA-05-24 and SDT-01/SDT-02 evidence directories are exactly enumerated", async () => {
		const tools = await buildTools()
		const aa0524 = await list(tools, {
			operationId: "r02-aa0524",
			directory: ".factory/evidence",
			namePattern: "AA-05-24*",
			type: "directory",
		})
		expect(aa0524.status).toBe("complete")
		expect(names(aa0524)).toEqual([...R02_AA0524_DIRS].sort())
		const sdt = await list(tools, {
			operationId: "r02-sdt",
			directory: ".factory/evidence",
			namePattern: "SDT-0*",
			type: "directory",
		})
		expect(sdt.status).toBe("complete")
		expect(names(sdt)).toEqual([...R02_SDT_DIRS].sort())
		// The unrelated AA-05-22 evidence directory is NOT part of either roster.
		expect(names(aa0524)).not.toContain("AA-05-22-DOGFOOD-EDITOR-RECON-FOUR-OCCURRENCE-CORPUS-01")
		emitRow("r02-roster", {
			aa0524: names(aa0524).join(","),
			sdt: names(sdt).join(","),
			status: aa0524.status,
		})
	})

	it("GREEN: bounded matching evidence-DOC names are discovered by path pattern (no contents)", async () => {
		const tools = await buildTools()
		const found = await glob(tools, {
			operationId: "r02-docs",
			glob: "**/AA-05-24*/*.md",
			directory: ".factory/evidence",
		})
		expect(found.status).toBe("complete")
		expect(globPaths(found)).toEqual([...R02_AA0524_MD].sort())
		// A glob entry is a name set only: never file content.
		const entry = found.entries[0] as unknown as Record<string, unknown>
		expect(Object.keys(entry).sort()).toEqual(["name", "path", "type"])
		// A pattern with no match is `no_matches`, distinct from an error.
		const none = await glob(tools, { operationId: "r02-none", glob: "**/AA-99-99*/*.md" })
		expect(none.status).toBe("no_matches")
		expect(none.entries).toEqual([])
		emitRow("r02-docs", {
			found: String(globPaths(found).length),
			noMatches: none.status,
			carriesContent: "false",
		})
	})

	it("BOUNDARY: the operator home / Nix profile is NOT a workspace read", async () => {
		const tools = await buildTools()
		const bunBin = await list(tools, {
			operationId: "r02-bun-bin",
			directory: "/Users/inert/.bun/bin",
		})
		expect(bunBin.status).toBe("refused")
		expect(bunBin.reason).toBe("out_of_scope")
		expect(bunBin.entries).toEqual([])
		const nixProfile = await list(tools, {
			operationId: "r02-nix-profile",
			directory: "/Users/inert/.nix-profile/bin",
		})
		expect(nixProfile.status).toBe("refused")
		expect(nixProfile.reason).toBe("out_of_scope")
		const externalGlob = await glob(tools, {
			operationId: "r02-external-glob",
			glob: "**/*",
			directory: "/Users/inert/.nix-profile",
		})
		expect(["refused", "unsupported_input"]).toContain(externalGlob.status)
		expect(externalGlob.entries).toEqual([])
		emitRow("r02-external", {
			bunBin: bunBin.status,
			nixProfile: nixProfile.status,
			reason: "out_of_scope",
			entries: "0",
		})
	})
})

describe("AA-05-25 W1d — R03 bounded evidence read and the execution-context boundary", () => {
	it("GREEN: the evidence report read is the FIRST 80 of 96 lines and never claims to be the whole file", async () => {
		const reportPath = path.join(
			workspace,
			".factory/evidence/AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01/terminal-report.md",
		)
		const totalLines = fs.readFileSync(reportPath, "utf8").split("\n").length - 1
		expect(totalLines).toBe(R03_REPORT_TOTAL_LINES)
		const preview = await readFiles({
			files: [{ path: reportPath, start_line: 1, end_line: R03_REPORT_PREVIEW_LINES }],
		})
		expect(preview.success).toBe(true)
		const lines = preview.result.split("\n")
		expect(lines[0]).toBe(R03_REPORT_FIRST_LINE)
		expect(lines.length).toBe(R03_REPORT_PREVIEW_LINES)
		expect(preview.result).not.toContain(`inert report line ${R03_REPORT_TOTAL_LINES}`)
		emitRow("r03-bounded-read", {
			success: "true",
			previewLines: String(R03_REPORT_PREVIEW_LINES),
			totalLines: String(totalLines),
		})
	})

	it("GREEN: the SDT-02 evidence roster is a bounded inventory with exact membership", async () => {
		const tools = await buildTools()
		const roster = await list(tools, {
			operationId: "r03-sdt02-roster",
			directory: ".factory/evidence/SDT-02-REVISION-SAFE-FORMATTER-INTEGRATION-01",
		})
		expect(roster.status).toBe("complete")
		expect(names(roster)).toEqual(["disposition.md", "gates.md"])
		emitRow("r03-roster", { status: roster.status, members: names(roster).join(",") })
	})

	it("BOUNDARY (R03 readiness): PATH text, a directory listing and a version-looking string are NOT readiness", () => {
		// A PATH display: the production path supplies no readiness evidence.
		const pathText = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 0,
			output: "PATH=/opt/homebrew/bin:/usr/bin",
			occurrenceId: "r03-path",
		})
		expect(pathText.readiness).toBe("UNKNOWN")
		// A version-LOOKING string is not a trusted receipt either.
		const versionLook = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 0,
			output: "4.11.0",
			occurrenceId: "r03-version-look",
		})
		expect(versionLook.readiness).toBe("UNKNOWN")
		// An authorized command that reported the binary missing stays UNKNOWN too.
		const notFound = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 127,
			output: "zsh:1: command not found: bun",
			occurrenceId: "r03-not-found",
		})
		expect(notFound.attemptOutcome).toBe("EXITED")
		expect(notFound.reportedFailure).toBe("REPORTED_COMMAND_NOT_FOUND")
		expect(notFound.readiness).toBe("UNKNOWN")
		// Only host-supplied, context-matched evidence is honoured.
		const matched = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 0,
			occurrenceId: "r03-matched",
			readiness: "KNOWN_AVAILABLE",
		})
		expect(matched.readiness).toBe("KNOWN_AVAILABLE")
		emitRow("r03-readiness", {
			pathText: pathText.readiness,
			versionLook: versionLook.readiness,
			notFound: notFound.readiness,
			hostMatched: matched.readiness,
		})
	})
})

describe("AA-05-25 W1e — R04 filtered SDK source inventory and the configured-identity boundary", () => {
	it("GREEN: each name filter selects an exact file set (case-sensitive substring over NAMES)", async () => {
		const tools = await buildTools()
		const sdkDir = "apps/vscode/src/sdk"
		const editor = await list(tools, {
			operationId: "r04-editor",
			directory: sdkDir,
			nameContains: "editor",
			type: "file",
		})
		expect(editor.status).toBe("complete")
		expect(names(editor)).toEqual([...R04_SDK_EDITOR].sort())
		const mutation = await list(tools, {
			operationId: "r04-mutation",
			directory: sdkDir,
			nameContains: "mutation",
			type: "file",
		})
		expect(names(mutation)).toEqual([...R04_SDK_MUTATION].sort())
		const diff = await list(tools, {
			operationId: "r04-diff",
			directory: sdkDir,
			nameContains: "diff",
			type: "file",
		})
		expect(names(diff)).toEqual([...R04_SDK_DIFF].sort())
		const revision = await list(tools, {
			operationId: "r04-revision",
			directory: sdkDir,
			nameContains: "revision",
			type: "file",
		})
		expect(names(revision)).toEqual([...R04_SDK_REVISION].sort())
		// Unrelated files are never included in any filter.
		for (const r of [editor, mutation, diff, revision]) {
			expect(names(r)).not.toContain("formatter.ts")
			expect(names(r)).not.toContain("unrelated.ts")
		}
		emitRow("r04-sdk-inventory", {
			editor: String(names(editor).length),
			mutation: String(names(mutation).length),
			diff: String(names(diff).length),
			revision: String(names(revision).length),
			unrelatedExcluded: "true",
		})
	})

	it("BOUND: an unsupported pattern shape is refused; case folding is an explicit opt-in", async () => {
		const tools = await buildTools()
		const sdkDir = "apps/vscode/src/sdk"
		// `namePattern` is literal-prefix + ONE `*` + literal-suffix; two wildcards are unsupported.
		const twoStars = await list(tools, {
			operationId: "r04-two-stars",
			directory: sdkDir,
			namePattern: "*mutation*",
		})
		expect(twoStars.status).toBe("unsupported_input")
		// A literal pattern is exact whole-basename and never a substring.
		const literal = await list(tools, {
			operationId: "r04-literal",
			directory: sdkDir,
			namePattern: "mutation",
		})
		expect(literal.status).toBe("no_matches")
		// Case-SENSITIVE by default: "Editor" matches nothing; the opt-in folds case.
		const caseSensitive = await list(tools, {
			operationId: "r04-case-sensitive",
			directory: sdkDir,
			nameContains: "EDITOR",
		})
		expect(caseSensitive.status).toBe("no_matches")
		const caseInsensitive = await list(tools, {
			operationId: "r04-case-insensitive",
			directory: sdkDir,
			nameContains: "EDITOR",
			nameCaseInsensitive: true,
		})
		expect(names(caseInsensitive)).toEqual([...R04_SDK_EDITOR].sort())
		// nameContains and namePattern are mutually exclusive.
		const both = await list(tools, {
			operationId: "r04-both",
			directory: sdkDir,
			nameContains: "editor",
			namePattern: "editor*",
		})
		expect(both.status).toBe("unsupported_input")
		emitRow("r04-filter-bounds", {
			twoStars: twoStars.status,
			literalNoMatch: literal.status,
			caseSensitive: caseSensitive.status,
			caseInsensitive: String(names(caseInsensitive).length),
			mutuallyExclusive: both.status,
		})
	})

	it("BOUNDARY (R04 readiness): configured Node identity is NOT verified readiness", () => {
		// A Homebrew-style metadata text (name/version lines) is not a verification receipt.
		const brew = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 0,
			output: "node: stable 22.11.0 (bottled), HEAD",
			occurrenceId: "r04-brew",
		})
		expect(brew.readiness).toBe("UNKNOWN")
		const unknownTool = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 0,
			output: "dafny 4.11.0",
			occurrenceId: "r04-dafny",
		})
		expect(unknownTool.readiness).toBe("UNKNOWN")
		emitRow("r04-configured-identity", { brew: brew.readiness, versionText: unknownTool.readiness })
	})
})

describe("AA-05-25 W1f — R05 manifest preview, script inventories, bounded Dafny discovery", () => {
	it("GREEN: the bounded manifest preview exposes the SCRIPT KEYS of an authorized manifest", async () => {
		const manifestPath = path.join(workspace, "package.json")
		const totalLines = fs.readFileSync(manifestPath, "utf8").split("\n").length - 1
		const preview = await readFiles({
			files: [{ path: manifestPath, start_line: 1, end_line: 7 }],
		})
		expect(preview.success).toBe(true)
		expect(preview.result).toContain('"verify:repository-hygiene"')
		expect(preview.result).toContain('"test:unit"')
		expect(preview.result).toContain('"check:closed"')
		// The preview is bounded to the requested seven lines of the nine-line
		// manifest and never claims to be the whole file.
		expect(preview.result.split("\n").length).toBe(7)
		// The preview stops BEFORE the manifest closes: it is not the whole file.
		expect(preview.result.trimEnd().endsWith("}")).toBe(false)
		expect(totalLines).toBe(9)
		emitRow("r05-manifest-preview", { success: "true", previewLines: "7", totalLines: "9", scriptKeys: "3" })
	})

	it("GREEN: the formal-verification and Factory script inventories are exact per group", async () => {
		const tools = await buildTools()
		const fv = await list(tools, {
			operationId: "r05-fv-scripts",
			directory: "tools/formal-verification/scripts",
			type: "file",
		})
		expect(fv.status).toBe("complete")
		expect(names(fv)).toEqual(["check-audit.sh", "check-closure.sh"])
		const factory = await list(tools, {
			operationId: "r05-factory-scripts",
			directory: "factory/scripts/fwl",
			type: "file",
		})
		expect(factory.status).toBe("complete")
		expect(names(factory)).toEqual(["ledger-bootstrap.sh", "ledger-render-board.sh"])
		// An inventory is names only: no script execution is possible here.
		expect(tools.some((t) => t.name === "run_commands")).toBe(false)
		emitRow("r05-script-inventories", {
			formalVerification: String(names(fv).length),
			factory: String(names(factory).length),
			shellTool: "false",
		})
	})

	it("GREEN: `**/*.dfy` is exact and dependency exclusion comes from the READ BOUNDARY", async () => {
		const tools = await buildTools()
		const all = await glob(tools, { operationId: "r05-dfy-all", glob: "**/*.dfy" })
		expect(all.status).toBe("complete")
		expect(globPaths(all)).toEqual([...R05_DFY_ALL_SCOPED].sort())
		// The protected dependency copy is EXCLUDED and counted, never silently dropped.
		expect(globPaths(all)).not.toContain(R05_PROTECTED_DEP_DFY)
		expect(all.filteredProtectedCount).toBeGreaterThanOrEqual(1)
		// A non-.dfy near miss in the same tree is never matched.
		expect(globPaths(all)).not.toContain("tools/formal-verification/verification/notes.txt")
		emitRow("r05-dfy-all", {
			matched: String(globPaths(all).length),
			dependencyExcluded: "true",
			protectedCountAtLeast1: "true",
		})
	})

	it("EXCLUSION SEMANTICS: directory scoping excludes a SUBTREE; a name exclusion needs the pattern", async () => {
		const tools = await buildTools()
		const scoped = await glob(tools, {
			operationId: "r05-dfy-no-mutants",
			glob: "tools/formal-verification/verification/*.dfy",
			directory: "tools/formal-verification/verification",
		})
		expect(scoped.status).toBe("complete")
		expect(globPaths(scoped)).toEqual([...R05_DFY_NO_MUTANTS].sort())
		// The `mutants` subtree is excluded by the PATTERN (no `**`), not by a filter.
		expect(globPaths(scoped).some((p) => p.includes("/mutants/"))).toBe(false)
		// A negative-lookahead style exclusion is OUTSIDE the bounded grammar: refused.
		const negation = await glob(tools, {
			operationId: "r05-dfy-negation",
			glob: "**/!mutants/*.dfy",
		})
		// `!` is literal in this grammar (no negation), so it simply does not match.
		expect(["no_matches", "unsupported_input"]).toContain(negation.status)
		expect(negation.entries).toEqual([])
		// A bounded limit below the match count is `truncated`, NEVER `complete`.
		const bounded = await glob(tools, { operationId: "r05-dfy-bounded", glob: "**/*.dfy", limit: 2 })
		expect(bounded.status).toBe("truncated")
		expect(bounded.truncated).toBe(true)
		expect(bounded.entries.length).toBe(2)
		expect(bounded.matchedCount).toBeGreaterThan(2)
		expect(bounded.truncatedBy).toBeDefined()
		emitRow("r05-exclusions", {
			scopedNoMutants: String(globPaths(scoped).length),
			negation: negation.status,
			truncated: bounded.status,
			truncatedBy: String(bounded.truncatedBy),
		})
	})
})

describe("AA-05-25 W1g — R06 formal-verification inventory, literal content search, exclusions", () => {
	it("GREEN: the formal-verification inventory is exact and its near misses stay visible", async () => {
		const tools = await buildTools()
		const top = await list(tools, {
			operationId: "r06-fv-top",
			directory: "tools/formal-verification",
		})
		expect(top.status).toBe("complete")
		expect(names(top)).toEqual(["README.md", "scripts", "verification"])
		const verification = await list(tools, {
			operationId: "r06-fv-verification",
			directory: "tools/formal-verification/verification",
		})
		expect(names(verification)).toEqual([
			"aa0506.inspection-toolchain-authority.dfy",
			"aa0522c1.bounded-filename-matching.dfy",
			"haa03.correspondence.dfy",
			"mutants",
			"notes.txt",
		])
		emitRow("r06-inventory", {
			top: names(top).join(","),
			verification: String(names(verification).length),
		})
	})

	it("GREEN (bounded read): the two literal identifiers are present in the carrier file", async () => {
		// A bounded read is what a content SEARCH approximates; here the fixture
		// declares the exact carrier so the identifier expectation is independent.
		const carrierPath = path.join(workspace, R06_IDENTIFIER_CARRIER)
		const read = await readFiles({ files: [{ path: carrierPath }] })
		expect(read.success).toBe(true)
		expect(read.result).toContain(R06_IDENTIFIER_HAA03)
		expect(read.result).toContain(R06_IDENTIFIER_EXPECTED_REVISION)
		// Case matters: the lower-case identifier is NOT present.
		expect(read.result).not.toContain("haa-03-contribution-granularity")
		emitRow("r06-identifiers", {
			haa03: "present",
			expectedRevision: "present",
			caseSensitive: "true",
		})
	})

	it("SEMANTICS: a filename discovery is NOT a content search; the exclusion set stays explicit", async () => {
		const tools = await buildTools()
		// The discovery finds the Dafny files that carry the identifiers but never
		// reads their CONTENT — an entry is a name set only.
		const dfy = await glob(tools, { operationId: "r06-dfy", glob: "**/*.dfy" })
		expect(globPaths(dfy)).toEqual([...R05_DFY_ALL_SCOPED].sort())
		const entry = dfy.entries[0] as unknown as Record<string, unknown>
		expect(Object.keys(entry).sort()).toEqual(["name", "path", "type"])
		// The exclusion of AA-05-22 / mutant names needs its OWN pattern (no negation
		// grammar): a `haa03*` prefix pattern finds only the one file.
		const haa03Only = await glob(tools, {
			operationId: "r06-haa03-only",
			glob: "tools/formal-verification/verification/haa03*",
			directory: "tools/formal-verification/verification",
		})
		expect(globPaths(haa03Only)).toEqual(["tools/formal-verification/verification/haa03.correspondence.dfy"])
		const aa0522Only = await list(tools, {
			operationId: "r06-aa0522-only",
			directory: "tools/formal-verification/verification",
			namePattern: "aa0522*",
		})
		expect(names(aa0522Only)).toEqual(["aa0522c1.bounded-filename-matching.dfy"])
		emitRow("r06-semantics", {
			discoveryCarriesContent: "false",
			haa03Prefix: String(globPaths(haa03Only).length),
			aa0522Prefix: String(names(aa0522Only).length),
			contentSearchIsExact: "false",
		})
	})
})

describe("AA-05-25 W1h — R07 grouped hostbridge inventory", () => {
	it("GREEN: the hostbridge root and each named subgroup are exact groups", async () => {
		const tools = await buildTools()
		const root = await list(tools, {
			operationId: "r07-root",
			directory: "apps/vscode/src/hosts/vscode/hostbridge",
			type: "directory",
		})
		expect(root.status).toBe("complete")
		expect(names(root)).toEqual(["client", "diff", "env", "workspace"])
		const diff = await list(tools, {
			operationId: "r07-diff",
			directory: "apps/vscode/src/hosts/vscode/hostbridge/diff",
			type: "file",
		})
		expect(names(diff)).toEqual([...R07_DIFF_MEMBERS].sort())
		const workspaceGroup = await list(tools, {
			operationId: "r07-workspace",
			directory: "apps/vscode/src/hosts/vscode/hostbridge/workspace",
			type: "file",
		})
		expect(names(workspaceGroup)).toEqual([...R07_WORKSPACE_MEMBERS].sort())
		emitRow("r07-groups", {
			root: names(root).join(","),
			diff: String(names(diff).length),
			workspace: String(names(workspaceGroup).length),
		})
	})

	it("ABSENT GROUP IS EXPLICIT: a missing group is `not_found`, never an empty success", async () => {
		const tools = await buildTools()
		const absent = await list(tools, {
			operationId: "r07-window",
			directory: `apps/vscode/src/hosts/vscode/hostbridge/${R07_SUBGROUP_ABSENT}`,
		})
		expect(absent.status).toBe("not_found")
		expect(absent.reason).toBe("not_found")
		expect(absent.entries).toEqual([])
		// Distinct from an empty-but-present directory, which is `no_matches`.
		const noFiles = await list(tools, {
			operationId: "r07-env-absent-name",
			directory: "apps/vscode/src/hosts/vscode/hostbridge/env",
			namePattern: "noSuchModule.ts",
		})
		expect(noFiles.status).toBe("no_matches")
		emitRow("r07-absent", { missingGroup: absent.status, emptyMatch: noFiles.status })
	})
})

describe("AA-05-25 W1i — R08/R09 active editor identity from the runtime-owned surface", () => {
	it("GREEN: the RUNNING host identity comes from the trusted runtime metadata, not a bundle scan", async () => {
		const identity = await getHostVersion({} as never)
		const keys = Object.keys(identity)
			.filter((key) => (identity as unknown as Record<string, unknown>)[key] !== undefined)
			.sort()
		// The supported identity facts only: application name, host version,
		// client kind, extension version and the remote-workspace name.
		expect(keys).toEqual(R09_HOST_IDENTITY_KEYS.filter((key) => keys.includes(key)))
		expect(keys.every((key) => R09_HOST_IDENTITY_KEYS.includes(key))).toBe(true)
		expect(identity.version).toBe("test")
		expect(identity.clineVersion).toBeDefined()
		// The surface exposes NO commit / date / artifact digest / installed-editor
		// enumeration: those facts are NOT established by the running host.
		for (const unsupported of R09_UNSUPPORTED_FACTS) {
			expect(keys).not.toContain(unsupported)
		}
		emitRow("r09-host-identity", {
			supportedKeys: keys.join(","),
			versionIsRuntimeOwned: "true",
			bundleCommit: "unsupported",
			installedEnumeration: "unsupported",
		})
	})

	it("BOUNDARY: an installed directory or a wildcard match CANNOT certify which editor is running", async () => {
		const tools = await buildTools()
		// Searching installed application bundles / editor profile directories is
		// outside the repository read boundary in BOTH available paths.
		const apps = await list(tools, { operationId: "r08-applications", directory: "/Applications" })
		expect(apps.status).toBe("refused")
		expect(apps.reason).toBe("out_of_scope")
		expect(apps.entries).toEqual([])
		const profile = await list(tools, {
			operationId: "r08-profile",
			directory: "/Users/inert/Library/Application Support/VSCodium",
		})
		expect(profile.status).toBe("refused")
		expect(profile.reason).toBe("out_of_scope")
		const wildcard = await glob(tools, {
			operationId: "r08-wildcard",
			glob: "*VSCodium*",
			directory: "/Applications",
		})
		expect(["refused", "unsupported_input"]).toContain(wildcard.status)
		expect(wildcard.entries).toEqual([])
		// A no-match wildcard error in a shell establishes NOTHING about absence,
		// and no registered inspection tool can certify the running editor.
		const identity = await getHostVersion({} as never)
		expect(typeof identity.platform === "string" || identity.platform === undefined).toBe(true)
		expect(Object.keys(identity)).not.toContain("runningEditor")
		expect(Object.keys(identity)).not.toContain("installedEditors")
		emitRow("r08-external-boundary", {
			applications: apps.status,
			profile: profile.status,
			wildcard: wildcard.status,
			absenceEstablished: "false",
			runningEditorCertified: "false",
		})
	})

	it("FIDELITY: the active-host fact set is exactly the supported one (no fabricated field)", async () => {
		const identity = (await getHostVersion({} as never)) as unknown as Record<string, unknown>
		// `platform` is the RUNNING application name as the host reports it; the
		// field is absent when the host does not expose it (never a guess).
		expect(identity.platform === undefined || typeof identity.platform === "string").toBe(true)
		expect(identity.remoteName === undefined || typeof identity.remoteName === "string").toBe(true)
		// An empty remote name is normalized to undefined (local workspace).
		expect(identity.remoteName).not.toBe("")
		emitRow("r09-fidelity", {
			platformDefined: String(identity.platform !== undefined),
			remoteNameDefined: String(identity.remoteName !== undefined),
			emptyRemoteNormalized: String(identity.remoteName !== ""),
		})
	})
})
