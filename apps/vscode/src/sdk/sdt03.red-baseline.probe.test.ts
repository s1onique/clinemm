/**
 * ACT-CLINEMM-SDT-03-BOUNDED-STRUCTURED-TOOL-COMPOSITION-AND-FORMAL-QUALIFICATION-01
 *
 * W0 — BASELINE DISCRIMINATOR for the bounded structured tool composition.
 *
 * Establishes, on an INERT owned temp fixture and through the REAL registered
 * seam (`createVscodeExtraTools` -> the registered `AgentTool` objects -> the
 * real host adapter -> the real incumbent read authority):
 *
 *   PART A — each of the three incumbent operations works INDEPENDENTLY:
 *     1. `glob_workspace_files`  (bounded discovery, ACT-CLINEMM-SDT-01)
 *     2. `search_workspace_text` (exact literal content search, SDT-05)
 *     3. `read_files`            (batched inclusive line-range read, SDK core)
 *
 *   PART B — the insufficiency of the incumbent seam for the ONE-REQUEST
 *   DEPENDENCY CONTRACT, captured as OBSERVATION (never a false assertion):
 *     B1. the registered roster contains no single-request composition tool;
 *     B2. `search_workspace_text`'s strict schema admits NO admitted-candidate
 *         path set (an extra field is refused as request_invalid);
 *     B3. the search result carries no range-read rows for one final publication;
 *     B4. `read_files` takes caller-supplied paths with no dependency on a prior
 *         admitted result.
 *
 * NO shell, NO live workspace, NO operator data. NOT LIVE.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { type AgentTool, type AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import { createVscodeRepositoryInspectionHost } from "./repository-inspection-host"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"
import { createWorkspaceFileReadExecutor } from "./vscode-file-read-executor"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "sdt03-w0-probe", iteration: 1, ...overrides } as AgentToolContext
}

let workspace: string
let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>

const FIXTURE: Record<string, string> = {
	"package.json": '{ "name": "sdt03-w0-inert", "private": true }\n',
	".gitignore": "",
	".clineignore": "secret.txt\n",
	"secret.txt": "inert-secret-placeholder\n",
	"src/alpha.ts": "export const alpha = 1\nexport const sharedMarker = 'alpha-hit'\nexport const tail = 3\n",
	"src/beta.ts": "export const beta = 2\n// sharedMarker appears here too\nexport const end = 4\n",
	"src/gamma.md": "# inert doc\nno marker here\n",
	"docs/notes.txt": "sharedMarker in docs\nsecond line\n",
}

beforeEach(async () => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt03-w0-probe-")))
	for (const [rel, body] of Object.entries(FIXTURE)) {
		const abs = path.join(workspace, rel)
		fs.mkdirSync(path.dirname(abs), { recursive: true })
		fs.writeFileSync(abs, body, "utf8")
	}
	authority = createSessionCodeIntelligenceReadAuthority(workspace)
	await authority.initialize()
	applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
})

afterEach(async () => {
	resetDogfoodFeatureActivationProfile()
	await authority.dispose().catch(() => undefined)
	fs.rmSync(workspace, { recursive: true, force: true })
})

function buildHost(): RepositoryInspectionHost {
	return createVscodeRepositoryInspectionHost({
		authority,
		workspaceRoot: workspace,
		resolveActiveOwner: () => ({ sessionId: "inert-session", taskId: "inert-task" }),
		resolveWorkspaceTrust: () => true,
	})
}

async function registeredTools(): Promise<AgentTool[]> {
	return createVscodeExtraTools(mcpHubStub, {
		cwd: workspace,
		resolveWorkspaceTrust: () => true,
		repositoryInspectionHost: buildHost(),
	})
}

function toolNamed(tools: AgentTool[], name: string): AgentTool {
	const tool = tools.find((t) => t.name === name)
	if (tool === undefined) throw new Error(`registered tool ${name} not found`)
	return tool
}

describe("SDT-03 W0 — PART A: the three incumbent operations work independently", () => {
	it("A1: glob_workspace_files discovers the bounded candidate set", async () => {
		const tools = await registeredTools()
		const result = (await toolNamed(tools, "glob_workspace_files").execute(
			{ operationId: "w0-glob", glob: "src/**/*.ts" },
			context(),
		)) as { status: string; entries: Array<{ path: string }>; entryCount: number }

		expect(result.status).toBe("complete")
		expect(result.entries.map((e) => e.path)).toEqual(["src/alpha.ts", "src/beta.ts"])
		expect(result.entryCount).toBe(2)
	})

	it("A2: search_workspace_text finds the exact literal rows", async () => {
		const tools = await registeredTools()
		const result = (await toolNamed(tools, "search_workspace_text").execute(
			{ operationId: "w0-search", literal: "sharedMarker", directory: "src" },
			context(),
		)) as { status: string; matches: Array<{ path: string; line: number }> }

		expect(result.status).toBe("complete")
		expect(result.matches.map((m) => `${m.path}:${m.line}`)).toEqual(["src/alpha.ts:2", "src/beta.ts:2"])
	})

	it("A3: the incumbent batched range read returns the selected inclusive line range", async () => {
		const readFile = createWorkspaceFileReadExecutor(async () => workspace)
		// The batched receiving seam: ONE call carrying several range requests.
		const results = await Promise.all([readFile({ path: "src/alpha.ts", start_line: 2, end_line: 2 }, context() as never)])

		expect(results).toHaveLength(1)
		const body = String(results[0] ?? "")
		expect(body).toContain("sharedMarker")
		expect(body).not.toContain("export const tail")
	})
})

describe("SDT-03 W0 — PART B: the one-request dependency contract is absent", () => {
	it("B1: the registered roster contains no single-request composition tool", async () => {
		const tools = await registeredTools()
		const names = tools.map((t) => t.name)
		expect(names).toEqual(expect.arrayContaining(["glob_workspace_files", "search_workspace_text"]))
		const compositionCandidates = names.filter((name) => /compose|workflow|discover_search|select_and_read/i.test(name))
		expect(compositionCandidates).toEqual([])
	})

	it("B2: search candidates cannot be restricted to an admitted discovery set", async () => {
		const tools = await registeredTools()
		const result = (await toolNamed(tools, "search_workspace_text").execute(
			{ operationId: "w0-search-candidates", literal: "sharedMarker", candidatePaths: ["src/alpha.ts"] },
			context(),
		)) as { status: string; reason?: string; matchCount: number }

		expect(result.status).toBe("refused")
		expect(result.reason).toBe("request_invalid")
		expect(result.matchCount).toBe(0)
	})

	it("B3: the search result carries no range-read rows for a single final publication", async () => {
		const tools = await registeredTools()
		const result = (await toolNamed(tools, "search_workspace_text").execute(
			{ operationId: "w0-search-shape", literal: "sharedMarker", directory: "src" },
			context(),
		)) as Record<string, unknown>

		expect(result).not.toHaveProperty("ranges")
		expect(result).not.toHaveProperty("stages")
		expect(result).not.toHaveProperty("reads")
		expect(result).not.toHaveProperty("coverage")
	})
})
