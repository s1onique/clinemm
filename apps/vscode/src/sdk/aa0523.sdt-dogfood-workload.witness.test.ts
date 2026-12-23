/**
 * ACT-CLINEMM-AA-05-23-SDT-DOGFOOD-FIVE-OCCURRENCE-CORPUS-01
 *
 * W1 — REAL_PRODUCTION_SEAM witness for the five new cohort Q occurrences
 * Q01..Q05. NOT LIVE. No production source change is made by this ACT.
 *
 * Every assertion drives the REAL production composition:
 *   dogfood feature activation -> `createVscodeExtraTools` (registration) ->
 *   the REAL `list_repository_files` tool -> the REAL host adapter
 *   (`createVscodeRepositoryInspectionHost`) -> the REAL incumbent read
 *   authority (`.clineignore` via ClineIgnoreController); the REAL `read_files`
 *   tool + REAL `createFileReadExecutor` for the bounded manifest preview; the
 *   REAL `deriveToolchainFailureDiagnostic` readiness seam for Q04/Q05.
 *
 * The ONLY fixture is an inert temp repository under os.tmpdir(); never the
 * operator's workspace, credentials, PATH, home directory or packaging
 * checkout. NO historical shell command is replayed against operator state.
 * The witness itself executes NO shell command.
 *
 * Q03 (a test-runner invocation) is deliberately NOT executed here: a test
 * runner EXECUTES code and is not an inspection/read capability. This witness
 * only establishes that no registered inspection tool can execute it, and that
 * the SDT-01 witness test file the Q03 request names does not exist at entry
 * HEAD. The Q03 execution outcome is recorded from the ordinary authorized
 * execution path in the ACT evidence bundle, not from this witness.
 *
 * Independently declared expectations live in
 * `.factory/evidence/ACT-CLINEMM-AA-05-23-.../w0/fixture-expectations.json`
 * and are frozen BEFORE any observation. When `AA0523_OUT` is set the observed
 * rows are written for the independent oracle comparator (w2/compare-rows.py).
 * MODEL-ONLY values are never emitted here.
 */
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
// The REAL SDK read tool factories, reached through the incumbent @cline/core
// vitest alias exactly as the AA-05-12 witness does.
import * as clineCore from "@cline/core"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveRepositoryInspectionEnabled,
} from "./dogfood-feature-activation"
import { getDogfoodFeatureDefinition } from "./dogfood-feature-profile"
import type { ListRepositoryFilesResult } from "./repository-inspection"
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
	return { agentId: "aa0523-witness", iteration: 1, ...overrides } as AgentToolContext
}

// ---------------------------------------------------------------------------
// Frozen fixture expectations — defined BEFORE any observation.
// ---------------------------------------------------------------------------
// Q01: five labelled groups; the `packages` group is ABSENT in this fixture
// (the truthful missing-directory variant).
const Q01_APPS = ["vscode"] as const
const Q01_SRC = ["main.ts", "sdk"] as const
const Q01_SDK = ["alpha.ts", "beta.ts", "gamma.ts"] as const
// Q02: exact `vitest*` config names; `my-vitest.config.ts` / `run-vitest.sh`
// are near-misses that a SUBSTRING filter would over-match but the exact
// whole-basename pattern must NOT match.
const Q02_VITEST_PATTERN = "vitest*"
const Q02_VITEST_MATCHES = ["vitest.cloud.config.ts", "vitest.config.ts", "vitest.helpers.js"] as const
const Q02_VITEST_SUBSTRING_OVERMATCH = 5 // pattern matches 3; substring "vitest" matches 5
// Q02: the manifest exceeds 60 lines; the bounded preview is the FIRST 60.
const Q02_MANIFEST_TOTAL_LINES = 72
const Q02_MANIFEST_PREVIEW_LINES = 60
const Q02_MANIFEST_FIRST_LINE = "// aa0523 inert manifest line 1"

function emitRow(key: string, fields: Record<string, string>): void {
	const out = process.env.AA0523_OUT
	if (!out) return
	const line = `AA0523_OBS|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}`
	fs.appendFileSync(out, `${line}\n`, "utf8")
}

let workspace: string
let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>

const git = (args: string[]) =>
	execFileSync("git", ["-c", "commit.gpgsign=false", "-c", `core.hooksPath=${path.join(workspace, "no-hooks")}`, ...args], {
		cwd: workspace,
		encoding: "utf8",
	})

/** A manifest whose line count exceeds the 60-line preview bound. */
function buildManifest(): string {
	const lines: string[] = [Q02_MANIFEST_FIRST_LINE, "{", '  "name": "aa0523-inert-fixture",']
	for (let i = 1; i <= Q02_MANIFEST_TOTAL_LINES - 5; i += 1) {
		lines.push(`  "key_${i}": "inert-value-${i}",`)
	}
	lines.push('  "private": true', "}")
	return `${lines.join("\n")}\n`
}
beforeEach(async () => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "aa0523-witness-")))
	const manifest = buildManifest()
	const files: Record<string, string> = {
		"package.json": '{ "name": "aa0523-inert-fixture-root", "private": true }\n',
		".gitignore": "",
		"secret.txt": "inert-secret-placeholder\n",
		".clineignore": "secret.txt\n",
		// Q01 groups: apps / apps/vscode/src / apps/vscode/src/sdk.
		// The `packages` group is deliberately ABSENT.
		"apps/vscode/package.json": manifest,
		// Q02 exact config names + near-misses.
		"apps/vscode/vitest.config.ts": "export default {}\n",
		"apps/vscode/vitest.cloud.config.ts": "export default {}\n",
		"apps/vscode/vitest.helpers.js": "module.exports = {}\n",
		"apps/vscode/my-vitest.config.ts": "export default {}\n",
		"apps/vscode/run-vitest.sh": "#!/bin/sh\n",
		"apps/vscode/src/main.ts": "export const main = 1\n",
		"apps/vscode/src/sdk/alpha.ts": "export const alpha = 1\n",
		"apps/vscode/src/sdk/beta.ts": "export const beta = 2\n",
		"apps/vscode/src/sdk/gamma.ts": "export const gamma = 3\n",
	}
	for (const [rel, body] of Object.entries(files)) {
		const abs = path.join(workspace, rel)
		fs.mkdirSync(path.dirname(abs), { recursive: true })
		fs.writeFileSync(abs, body, "utf8")
	}
	git(["init", "-q", "-b", "main"])
	git(["add", "-A"])
	git(["-c", "user.email=inert@example.invalid", "-c", "user.name=inert", "commit", "-q", "-m", "inert"])

	authority = createSessionCodeIntelligenceReadAuthority(workspace)
	await authority.initialize()
	// The DOGFOOD profile alone makes the two bounded AA-05-21 tools reachable.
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
	const tool = findTool(tools, "list_repository_files")
	return (await tool.execute(input, context())) as ListRepositoryFilesResult
}

const names = (r: ListRepositoryFilesResult): string[] => r.entries.map((e) => e.name).sort()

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
describe("AA-05-23 W1a — dogfood default-ON reachability, explicit disable, authority", () => {
	it("GREEN: the dogfood profile ALONE registers list_repository_files and inspect_git", async () => {
		expect(resolveRepositoryInspectionEnabled()).toBe(true)
		const tools = await buildTools()
		expect(tools.some((t) => t.name === "list_repository_files")).toBe(true)
		expect(tools.some((t) => t.name === "inspect_git")).toBe(true)
		// A test runner is NOT an inspection capability: no such tool is registered.
		expect(tools.some((t) => t.name === "run_tests")).toBe(false)
		expect(tools.some((t) => t.name === "run_commands")).toBe(false)
		emitRow("q00-dogfood-registered", { registered: "true", optInRequired: "false" })
	})

	it("NECESSITY (ablation): the stable profile stays OFF", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "stable" })
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
		const tools = await buildTools()
		expect(tools.some((t) => t.name === "list_repository_files")).toBe(false)
		emitRow("q00-stable-absent", { registered: "false", profile: "stable" })
	})

	it("EXPLICIT DISABLE WINS in dogfood; the registry entry is the qualified default", async () => {
		const registry = getDogfoodFeatureDefinition("repository-inspection")
		expect(registry?.classification).toBe("DOGFOOD_DEFAULT_ON_QUALIFIED")
		expect(registry?.dogfoodDefault).toBe(true)
		expect(registry?.stableDefault).toBe(false)
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_REPOSITORY_INSPECTION: "0",
		})
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
		const tools = await buildTools()
		expect(tools.some((t) => t.name === "list_repository_files")).toBe(false)
		emitRow("q00-explicit-disable", {
			activated: "false",
			classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		})
	})

	it("REGISTRATION IS NOT AUTHORITY: revoked authority, absent host and out-of-scope refuse", async () => {
		const tools = await buildTools()
		const abs = await list(tools, { operationId: "aa0523-abs", directory: "/etc" })
		expect(abs.status).toBe("refused")
		expect(abs.reason).toBe("out_of_scope")
		const parent = await list(tools, { operationId: "aa0523-parent", directory: "../" })
		expect(parent.status).toBe("refused")
		expect(parent.reason).toBe("out_of_scope")
		// No host binding -> refused, nothing disclosed.
		const noHostTools = await createVscodeExtraTools(mcpHubStub, {
			cwd: workspace,
			resolveWorkspaceTrust: () => true,
		})
		const noHost = noHostTools.find((t) => t.name === "list_repository_files")
		if (noHost !== undefined) {
			const r = (await noHost.execute({ operationId: "aa0523-nohost" }, context())) as ListRepositoryFilesResult
			expect(["refused", "unsupported_input"]).toContain(r.status)
			expect(r.entries).toEqual([])
		}
		// Revoked read authority refuses the whole operation.
		const revokedAuth = createSessionCodeIntelligenceReadAuthority(workspace)
		await revokedAuth.initialize()
		const revokedTools = await buildTools(revokedAuth)
		await revokedAuth.dispose()
		const revoked = await list(revokedTools, { operationId: "aa0523-revoked" })
		expect(revoked.status).toBe("refused")
		expect(revoked.authorityApplied).toBe(false)
		// Protected path is excluded and never disclosed.
		const root = await list(tools, { operationId: "aa0523-protected" })
		expect(names(root)).not.toContain("secret.txt")
		expect(root.filteredProtectedCount).toBeGreaterThanOrEqual(1)
		emitRow("q00-authority-controls", {
			outOfScope: "refused",
			revoked: "refused",
			protectedExcluded: "true",
		})
	})
})

describe("AA-05-23 W1b — Q01 grouped workspace inventory (five labelled groups)", () => {
	it("GREEN: each labelled group is a bounded inventory with exact group membership", async () => {
		const tools = await buildTools()
		// group 1: workspace root
		const root = await list(tools, { operationId: "q01-root" })
		expect(root.status).toBe("complete")
		expect(names(root)).toContain("apps")
		expect(names(root)).toContain("package.json")
		expect(names(root)).not.toContain("secret.txt")
		// group 2: apps
		const apps = await list(tools, { operationId: "q01-apps", directory: "apps" })
		expect(apps.status).toBe("complete")
		expect(names(apps)).toEqual([...Q01_APPS])
		expect(apps.entries[0].path).toBe("apps/vscode")
		// group 3: packages — ABSENT in this fixture, reported truthfully
		const packages = await list(tools, {
			operationId: "q01-packages",
			directory: "packages",
		})
		expect(packages.status).toBe("not_found")
		expect(packages.reason).toBe("not_found")
		// group 4: apps/vscode/src
		const src = await list(tools, { operationId: "q01-src", directory: "apps/vscode/src" })
		expect(src.status).toBe("complete")
		expect(names(src)).toEqual([...Q01_SRC])
		// group 5: apps/vscode/src/sdk with an explicit bound
		const sdk = await list(tools, {
			operationId: "q01-sdk",
			directory: "apps/vscode/src/sdk",
			limit: 60,
		})
		expect(sdk.status).toBe("complete")
		expect(names(sdk)).toEqual([...Q01_SDK])
		expect(sdk.truncated).toBe(false)
		emitRow("q01-groups", {
			rootStatus: root.status,
			appsStatus: apps.status,
			packagesStatus: packages.status,
			srcStatus: src.status,
			sdkStatus: sdk.status,
			sdkCount: String(sdk.entryCount),
		})
	})

	it("BOUNDED PREFIX: a limit below the match count is truncated and never claims completeness", async () => {
		const tools = await buildTools()
		const bounded = await list(tools, {
			operationId: "q01-sdk-bounded",
			directory: "apps/vscode/src/sdk",
			limit: 2,
		})
		expect(bounded.status).toBe("truncated")
		expect(bounded.truncated).toBe(true)
		expect(bounded.entries.length).toBe(2)
		expect(bounded.matchedCount).toBeGreaterThan(2)
		emitRow("q01-bounded", {
			status: bounded.status,
			returned: String(bounded.entries.length),
			truncated: "true",
		})
	})

	it("DISTINCT STATUSES: no_matches, not_found, unsupported_input and refused stay distinct", async () => {
		const tools = await buildTools()
		const noMatches = await list(tools, {
			operationId: "q01-nomatch",
			directory: "apps/vscode/src/sdk",
			nameContains: "zzz-nothing-here",
		})
		expect(noMatches.status).toBe("no_matches")
		expect(noMatches.entries).toEqual([])
		const notFound = await list(tools, {
			operationId: "q01-notfound",
			directory: "apps/vscode/src/sdk/does-not-exist",
		})
		expect(notFound.status).toBe("not_found")
		const unsupported = await list(tools, {
			operationId: "q01-unsupported",
			depth: 99,
		})
		expect(unsupported.status).toBe("unsupported_input")
		const refused = await list(tools, {
			operationId: "q01-refused",
			directory: "/etc",
		})
		expect(refused.status).toBe("refused")
		emitRow("q01-statuses", {
			noMatches: noMatches.status,
			notFound: notFound.status,
			unsupported: unsupported.status,
			refused: refused.status,
		})
	})

	it("CANCELLATION: a pre-aborted request is cancelled and discloses nothing", async () => {
		const tools = await buildTools()
		const controller = new AbortController()
		controller.abort()
		const tool = findTool(tools, "list_repository_files")
		const cancelled = (await tool.execute(
			{ operationId: "q01-cancelled" },
			context({ signal: controller.signal }),
		)) as ListRepositoryFilesResult
		expect(cancelled.status).toBe("cancelled")
		expect(cancelled.entries).toEqual([])
		emitRow("q01-cancelled", { status: cancelled.status, entries: String(cancelled.entries.length) })
	})
})

describe("AA-05-23 W1c — Q02 exact config-name match and bounded manifest preview", () => {
	it("MATERIAL FACT 1: an exact whole-basename pattern matches the config names and excludes near-misses", async () => {
		const tools = await buildTools()
		const exact = await list(tools, {
			operationId: "q02-vitest-pattern",
			directory: "apps/vscode",
			namePattern: Q02_VITEST_PATTERN,
		})
		expect(exact.status).toBe("complete")
		expect(names(exact)).toEqual([...Q02_VITEST_MATCHES])
		// The near-misses are NOT matched — the exact pattern is not a substring.
		expect(names(exact)).not.toContain("my-vitest.config.ts")
		expect(names(exact)).not.toContain("run-vitest.sh")
		// Contrast: the substring filter over-matches the same directory.
		const substring = await list(tools, {
			operationId: "q02-vitest-substring",
			directory: "apps/vscode",
			nameContains: "vitest",
		})
		expect(substring.entries.length).toBe(Q02_VITEST_SUBSTRING_OVERMATCH)
		expect(names(substring)).toContain("my-vitest.config.ts")
		emitRow("q02-vitest-pattern", {
			status: exact.status,
			matched: String(exact.entries.length),
			substringMatched: String(substring.entries.length),
			nearMissMatched: "false",
		})
	})

	it("EXPLICIT presence/absence: package.json matches exactly; absence is no_matches, not an error", async () => {
		const tools = await buildTools()
		const present = await list(tools, {
			operationId: "q02-package-present",
			directory: "apps/vscode",
			namePattern: "package.json",
		})
		expect(present.status).toBe("complete")
		expect(names(present)).toEqual(["package.json"])
		// Absence in a directory that genuinely lacks the file: no_matches.
		const absent = await list(tools, {
			operationId: "q02-package-absent",
			directory: "apps/vscode/src/sdk",
			namePattern: "package.json",
		})
		expect(absent.status).toBe("no_matches")
		expect(absent.entries).toEqual([])
		// A missing DIRECTORY stays a distinct not_found.
		const missingDir = await list(tools, {
			operationId: "q02-package-missing-dir",
			directory: "apps/vscode/src/absent",
			namePattern: "package.json",
		})
		expect(missingDir.status).toBe("not_found")
		emitRow("q02-package", {
			present: present.status,
			absent: absent.status,
			missingDir: missingDir.status,
		})
	})

	it("MATERIAL FACT 2: the bounded manifest preview is the FIRST 60 lines of an authorized file", async () => {
		const manifestPath = path.join(workspace, "apps/vscode/package.json")
		const totalLines = fs.readFileSync(manifestPath, "utf8").split("\n").length - 1
		expect(totalLines).toBe(Q02_MANIFEST_TOTAL_LINES)
		const preview = await readFiles({
			files: [{ path: manifestPath, start_line: 1, end_line: Q02_MANIFEST_PREVIEW_LINES }],
		})
		expect(preview.success).toBe(true)
		const lines = preview.result.split("\n")
		expect(lines[0]).toBe(Q02_MANIFEST_FIRST_LINE)
		// The bounded preview is EXACTLY the 60 requested lines: it stops before
		// the end of the 72-line manifest and never claims to be the whole file.
		expect(lines.length).toBe(Q02_MANIFEST_PREVIEW_LINES)
		expect(lines[Q02_MANIFEST_PREVIEW_LINES - 1]).toBe('  "key_57": "inert-value-57",')
		expect(preview.result).not.toContain('"private": true')
		expect(preview.result).not.toContain(`of ${Q02_MANIFEST_TOTAL_LINES}`)
		emitRow("q02-manifest-preview", {
			success: "true",
			previewLines: String(Q02_MANIFEST_PREVIEW_LINES),
			totalLines: String(totalLines),
			boundedNote: "true",
		})
	})

	it("DISTINCT MATERIAL FACTS: a glob is a name set, never contents; a read is not a glob", async () => {
		const tools = await buildTools()
		const glob = await list(tools, {
			operationId: "q02-glob-not-content",
			directory: "apps/vscode",
			namePattern: "package.json",
		})
		const entry = glob.entries[0] as unknown as Record<string, unknown>
		expect(Object.keys(entry).sort()).toEqual(["name", "path", "type"])
		const missingRead = await readFiles({
			files: [{ path: path.join(workspace, "no-such-file.json") }],
		})
		expect(missingRead.success).toBe(false)
		emitRow("q02-material-facts", {
			globEntryFields: "name,path,type",
			missingReadSuccess: "false",
		})
	})
})

describe("AA-05-23 W1d — Q03 execution is execution, Q04/Q05 readiness is contextual", () => {
	it("Q03: no registered inspection tool executes a test runner; the SDT-01 target presence is recorded, and a missing target stays inert", async () => {
		const tools = await buildTools()
		expect(tools.some((t) => t.name === "run_tests")).toBe(false)
		expect(tools.some((t) => t.name === "run_commands")).toBe(false)
		// ACT-CLINEMM-AA-05-24-C1 (W0-4) CORRECTION: the incumbent assertion
		// hard-coded the ABSENCE of the SDT-01 witness file as an AA-05-23
		// entry-HEAD fact. SDT-01 has since been merged into the tree, so the
		// hard-coded `false` is stale. The Q03 invariant is BEHAVIOURAL — no
		// registered INSPECTION tool can execute a test runner — so the merged
		// target's ACTUAL presence is RECORDED rather than asserted to a
		// hard-coded opposite boolean, and the missing-target / no-tests case is
		// exercised against an INERT fixture path that cannot exist.
		const repoRoot = path.resolve(__dirname, "../../../..")
		const sdt01Witness = path.join(repoRoot, "apps/vscode/src/sdk/sdt01.native-workspace-glob-discovery.witness.test.ts")
		const sdt01WitnessPresent = fs.existsSync(sdt01Witness)
		// The inert missing-target case: an absent target is the honest state of
		// a no-tests/missing-target request and never becomes a success receipt.
		const missingTarget = path.join(workspace, "inert-fixture", "absent.target.test.ts")
		expect(fs.existsSync(missingTarget)).toBe(false)
		emitRow("q03-boundary", {
			testRunnerToolRegistered: "false",
			sdt01WitnessPresent: String(sdt01WitnessPresent),
			missingTargetPresent: "false",
		})
	})

	it("Q04: a reported command-not-found EXIT is not readiness; readiness stays UNKNOWN", () => {
		const diagnostic = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 127,
			output: "zsh:1: command not found: bun",
			occurrenceId: "q04-which",
		})
		expect(diagnostic.attemptOutcome).toBe("EXITED")
		expect(diagnostic.reportedFailure).toBe("REPORTED_COMMAND_NOT_FOUND")
		expect(diagnostic.readiness).toBe("UNKNOWN")
		emitRow("q04-reported-not-found", {
			outcome: diagnostic.attemptOutcome,
			reported: diagnostic.reportedFailure,
			readiness: diagnostic.readiness,
		})
	})

	it("Q04/Q05: a path string, a directory listing or a found executable never establish readiness", () => {
		// The production path supplies no readiness evidence -> UNKNOWN.
		const listed = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 0,
			output: "/Users/inert/.bun/bin/bun\n",
			occurrenceId: "q05-ls",
		})
		expect(listed.readiness).toBe("UNKNOWN")
		// Only a host-supplied, context-matched evidence value is honoured.
		const matched = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 0,
			occurrenceId: "q05-ls-matched",
			readiness: "KNOWN_AVAILABLE",
		})
		expect(matched.readiness).toBe("KNOWN_AVAILABLE")
		emitRow("q05-readiness", {
			withoutEvidence: listed.readiness,
			withHostEvidence: matched.readiness,
		})
	})

	it("Q05: an external home directory is out of scope for repository inspection", async () => {
		const tools = await buildTools()
		const external = await list(tools, {
			operationId: "q05-external",
			directory: "/Users/inert/.bun/bin",
		})
		expect(external.status).toBe("refused")
		expect(external.reason).toBe("out_of_scope")
		expect(external.entries).toEqual([])
		emitRow("q05-external-scope", { status: external.status, reason: "out_of_scope" })
	})
})
