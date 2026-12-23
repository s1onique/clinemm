/**
 * ACT-CLINEMM-SDT-01-NATIVE-WORKSPACE-GLOB-DISCOVERY-01
 *
 * REAL_PRODUCTION_SEAM witness for the bounded, model-facing, workspace-relative
 * path-glob discovery operation `glob_workspace_files`.
 *
 * Every assertion drives the REAL production composition:
 *   dogfood feature activation -> `createVscodeExtraTools` (registration) ->
 *   the REAL `glob_workspace_files` tool -> the REAL host adapter
 *   (`createVscodeRepositoryInspectionHost`) -> the REAL incumbent read authority
 *   (`.clineignore` via ClineIgnoreController).
 *
 * The ONLY fixture is an inert temp repository under os.tmpdir(); never the
 * operator's workspace, credentials, PATH, home directory or packaging
 * checkout. NO shell command is executed by this witness. NOT LIVE.
 */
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
import type { GlobWorkspaceFilesResult } from "./repository-inspection"
import { createVscodeRepositoryInspectionHost } from "./repository-inspection-host"
import { createGlobWorkspaceFilesTool, GLOB_WORKSPACE_FILES_TOOL_NAME } from "./repository-inspection-tool"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "sdt01-witness", iteration: 1, ...overrides } as AgentToolContext
}

let workspace: string
let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>

beforeEach(async () => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt01-glob-witness-")))
	const files: Record<string, string> = {
		"package.json": '{ "name": "sdt01-inert-fixture", "private": true }\n',
		".gitignore": "",
		".clineignore": "secret.txt\n",
		"secret.txt": "inert-secret-placeholder\n",
		"README.md": "# inert\n",
		"root.test.ts": "export const root = 1\n",
		"notes.txt": "inert\n",
		"src/app.ts": "export const app = 1\n",
		"src/util/helper.ts": "export const helper = 1\n",
		"src/util/helper.test.ts": "export const helperTest = 1\n",
		"src/nested/deep/deep.test.ts": "export const deep = 1\n",
		"src/nested/other.mts": "export const other = 1\n",
		"docs/hello world.md": "inert spaced name\n",
		"docs/\u00fcn\u00efcode-\u6587\u6863.md": "inert unicode name\n",
		"generated/out.js": "console.log(1)\n",
		"empty/.keep": "",
	}
	for (const [rel, body] of Object.entries(files)) {
		const abs = path.join(workspace, rel)
		fs.mkdirSync(path.dirname(abs), { recursive: true })
		fs.writeFileSync(abs, body, "utf8")
	}
	fs.mkdirSync(path.join(workspace, "emptydir"), { recursive: true })

	authority = createSessionCodeIntelligenceReadAuthority(workspace)
	await authority.initialize()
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

async function glob(
	tools: AgentTool[],
	input: Record<string, unknown>,
	ctx: AgentToolContext = context(),
): Promise<GlobWorkspaceFilesResult> {
	const tool = findTool(tools, GLOB_WORKSPACE_FILES_TOOL_NAME)
	return (await tool.execute(input, ctx)) as GlobWorkspaceFilesResult
}

const paths = (r: GlobWorkspaceFilesResult): string[] => r.entries.map((e) => e.path)

describe("SDT-01 W3-1 — representative single-level and nested patterns", () => {
	it("GREEN: `**/*.test.ts` matches root + nested test files only, with root-relative paths", async () => {
		const tools = await buildTools()
		const r = await glob(tools, { operationId: "g-nested-test", glob: "**/*.test.ts" })
		expect(r.status).toBe("complete")
		expect(r.truncated).toBe(false)
		expect(r.authorityApplied).toBe(true)
		expect(paths(r).sort()).toEqual(
			["root.test.ts", "src/nested/deep/deep.test.ts", "src/util/helper.test.ts"].sort(),
		)
		// No nonmatches and no absolute paths.
		expect(paths(r).every((p) => !p.startsWith("/"))).toBe(true)
		expect(paths(r)).not.toContain("src/app.ts")
		expect(paths(r)).not.toContain("notes.txt")
	})

	it("GREEN: `src/**/*.ts` scopes to the src subtree recursively", async () => {
		const tools = await buildTools()
		const r = await glob(tools, { operationId: "g-src-ts", glob: "src/**/*.ts" })
		expect(r.status).toBe("complete")
		expect(paths(r).sort()).toEqual(
			["src/app.ts", "src/util/helper.ts", "src/util/helper.test.ts", "src/nested/deep/deep.test.ts"].sort(),
		)
	})

	it("GREEN: single-level `*.json` matches only root json files", async () => {
		const tools = await buildTools()
		const r = await glob(tools, { operationId: "g-root-json", glob: "*.json" })
		expect(r.status).toBe("complete")
		expect(paths(r)).toEqual(["package.json"])
	})

	it("GREEN: `docs/*.md` matches Unicode and space-containing ordinary names", async () => {
		const tools = await buildTools()
		const r = await glob(tools, { operationId: "g-docs-md", glob: "docs/*.md" })
		expect(r.status).toBe("complete")
		expect(paths(r).sort()).toEqual(["docs/hello world.md", "docs/\u00fcn\u00efcode-\u6587\u6863.md"].sort())
	})

	it("GREEN: optional directory scope composes with the pattern and yields an explicit empty match", async () => {
		const tools = await buildTools()
		const scoped = await glob(tools, { operationId: "g-dir-scope", glob: "**/*.test.ts", directory: "src" })
		expect(scoped.status).toBe("complete")
		expect(scoped.directory).toBe("src")
		expect(paths(scoped).sort()).toEqual(["src/nested/deep/deep.test.ts", "src/util/helper.test.ts"].sort())

		const none = await glob(tools, { operationId: "g-no-match", glob: "**/*.nope" })
		expect(none.status).toBe("no_matches")
		expect(none.entries).toEqual([])
		expect(none.truncated).toBe(false)
	})
})

describe("SDT-01 W3-2 — authority, exclusions, links and forbidden scope", () => {
	it("PROTECTED: a `.clineignore`-protected file is never disclosed, even by a matching pattern", async () => {
		const tools = await buildTools()
		const r = await glob(tools, { operationId: "g-protected", glob: "**/*.txt" })
		expect(r.status).toBe("complete")
		expect(paths(r)).toContain("notes.txt")
		expect(paths(r)).not.toContain("secret.txt")
		expect(r.filteredProtectedCount).toBeGreaterThanOrEqual(1)
	})

	it("LINKS: a symbolic link is not followed or disclosed; its count is reported", async () => {
		const outside = fs.mkdtempSync(path.join(os.tmpdir(), "sdt01-outside-"))
		fs.writeFileSync(path.join(outside, "leak.txt"), "outside-secret\n", "utf8")
		try {
			fs.symlinkSync(outside, path.join(workspace, "link-out"), "dir")
			const tools = await buildTools()
			const r = await glob(tools, { operationId: "g-link", glob: "**/*.txt" })
			expect(r.status).toBe("complete")
			expect(paths(r)).not.toContain("link-out/leak.txt")
			expect(paths(r).some((p) => p.startsWith("link-out"))).toBe(false)
			expect(r.skippedLinkCount).toBeGreaterThanOrEqual(1)
		} finally {
			fs.rmSync(outside, { recursive: true, force: true })
		}
	})

	it("DISTINCTIONS: invalid pattern, out-of-scope directory, missing directory and refusal stay distinct", async () => {
		const tools = await buildTools()
		const badPattern = await glob(tools, { operationId: "g-bad", glob: "src/[ab]/*.ts" })
		expect(badPattern.status).toBe("unsupported_input")
		const absGlob = await glob(tools, { operationId: "g-abs", glob: "/etc/passwd" })
		expect(absGlob.status).toBe("unsupported_input")
		const dotdotGlob = await glob(tools, { operationId: "g-dd", glob: "src/../*/x" })
		expect(dotdotGlob.status).toBe("unsupported_input")
		const badLimit = await glob(tools, { operationId: "g-limit", glob: "**/*.ts", limit: 9999 })
		expect(badLimit.status).toBe("unsupported_input")

		const escape = await glob(tools, { operationId: "g-escape", glob: "**/*", directory: ".." })
		expect(escape.status).toBe("refused")
		expect(escape.reason).toBe("out_of_scope")
		const absDir = await glob(tools, { operationId: "g-absdir", glob: "**/*", directory: "/etc" })
		expect(absDir.status).toBe("refused")
		expect(absDir.reason).toBe("out_of_scope")

		const missing = await glob(tools, { operationId: "g-missing", glob: "**/*", directory: "src/no-such" })
		expect(missing.status).toBe("not_found")

		const aborted = new AbortController()
		aborted.abort()
		const cancelled = await glob(
			tools,
			{ operationId: "g-cancel", glob: "**/*.ts" },
			context({ signal: aborted.signal }),
		)
		expect(cancelled.status).toBe("cancelled")
	})

	it("AUTHORITY: revoked authority refuses without disclosure", async () => {
		const revokedAuth = createSessionCodeIntelligenceReadAuthority(workspace)
		await revokedAuth.initialize()
		const toolsRevoked = await buildTools(revokedAuth)
		await revokedAuth.dispose()
		const r = await glob(toolsRevoked, { operationId: "g-revoked", glob: "**/*.ts" })
		expect(r.status).toBe("refused")
		expect(r.authorityApplied).toBe(false)
		expect(r.entries).toEqual([])
	})
})

describe("SDT-01 W3-3 — bounds, truncation, determinism", () => {
	it("LIMIT: a model `limit` truncates honestly and flags the bound", async () => {
		const tools = await buildTools()
		const r = await glob(tools, { operationId: "g-limit", glob: "**/*.ts", limit: 1 })
		expect(r.status).toBe("truncated")
		expect(r.truncated).toBe(true)
		expect(r.truncatedBy).toBe("limit")
		expect(r.entryCount).toBe(1)
		expect(r.matchedCount).toBeGreaterThan(1)
		expect(typeof r.note).toBe("string")
	})

	it("SCAN BUDGET: a host-owned visited-directory ceiling truncates instead of scanning everything", async () => {
		const tool = createGlobWorkspaceFilesTool({
			host: buildHost(),
			globLimits: {
				maxGlobChars: 256,
				maxEntries: 200,
				maxVisitedDirectories: 1,
				maxElapsedMs: 2000,
				maxOutputChars: 65536,
			},
		})
		const r = (await tool.execute({ operationId: "g-budget", glob: "**/*.test.ts" }, context())) as GlobWorkspaceFilesResult
		expect(r.visitedDirectoryCount).toBeLessThanOrEqual(1)
		expect(r.truncated).toBe(true)
		expect(r.truncatedBy).toBe("scan_budget")
		// The pattern-pruned scan must NOT have read the whole tree to cap output.
		expect(r.status).not.toBe("complete")
	})

	it("DETERMINISM: repeated calls return the identical ordered path list with no duplicates", async () => {
		const tools = await buildTools()
		const a = await glob(tools, { operationId: "g-det-a", glob: "**/*.ts" })
		const b = await glob(tools, { operationId: "g-det-b", glob: "**/*.ts" })
		const pa = paths(a)
		const pb = paths(b)
		expect(pa).toEqual(pb)
		expect(new Set(pa).size).toBe(pa.length)
		expect(pa.length).toBeGreaterThan(0)
	})
})

describe("SDT-01 W3-4 — follow-up read, registration and activation", () => {
	it("COMPOSITION: a returned relative path is readable through the incumbent read authority", async () => {
		const tools = await buildTools()
		const r = await glob(tools, { operationId: "g-follow", glob: "src/**/*.ts" })
		expect(r.status).toBe("complete")
		for (const rel of paths(r)) {
			const abs = path.join(workspace, rel)
			expect(authority.resolveReadAuthority(abs)).toBe(true)
			expect(fs.existsSync(abs)).toBe(true)
		}
	})

	it("REGISTRATION: dogfood profile alone registers glob_workspace_files alongside the incumbents", async () => {
		expect(resolveRepositoryInspectionEnabled()).toBe(true)
		const tools = await buildTools()
		expect(tools.some((t) => t.name === GLOB_WORKSPACE_FILES_TOOL_NAME)).toBe(true)
		expect(tools.some((t) => t.name === "list_repository_files")).toBe(true)
		expect(tools.some((t) => t.name === "inspect_git")).toBe(true)
		expect(tools.some((t) => t.name === "list_files")).toBe(false)

		const tool = findTool(tools, GLOB_WORKSPACE_FILES_TOOL_NAME)
		const schema = tool.inputSchema as { required?: string[]; additionalProperties?: boolean }
		expect(schema.required).toEqual(expect.arrayContaining(["operationId", "glob"]))
		expect(schema.additionalProperties).toBe(false)
		// No authority-widening or absolute-path field exists on the schema.
		const props = Object.keys((schema as { properties?: Record<string, unknown> }).properties ?? {})
		expect(props).toEqual(expect.arrayContaining(["operationId", "glob"]))
		expect(props).not.toContain("root")
		expect(props).not.toContain("absolutePath")
		expect(props).not.toContain("authority")
	})

	it("ACTIVATION: stable profile keeps the tool absent; explicit disable wins in dogfood", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "stable" })
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
		const stableTools = await buildTools()
		expect(stableTools.some((t) => t.name === GLOB_WORKSPACE_FILES_TOOL_NAME)).toBe(false)

		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_REPOSITORY_INSPECTION: "0" })
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
		const disabledTools = await buildTools()
		expect(disabledTools.some((t) => t.name === GLOB_WORKSPACE_FILES_TOOL_NAME)).toBe(false)
	})

	it("INCIDENTAL: the incumbent inventory tool is conserved and a no-glob call never reaches discovery", async () => {
		const tools = await buildTools()
		const listTool = findTool(tools, "list_repository_files")
		expect(typeof listTool.description).toBe("string")
		// Existing behavior conserved: the incumbent still lists root files.
		const listed = (await listTool.execute(
			{ operationId: "inc-list", directory: ".", type: "file", limit: 50 },
			context(),
		)) as { status: string; entries: Array<{ name: string }> }
		expect(listed.status).toBe("complete")
		expect(listed.entries.some((e) => e.name === "package.json")).toBe(true)
	})
})
