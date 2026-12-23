/**
 * ACT-CLINEMM-SDT-01 — W1 RED/GREEN capability baseline probe.
 *
 * Runs against the REAL registration seam and the REAL incumbent model-facing
 * `list_repository_files` tool. At ENTRY_HEAD the assertion that a path-glob
 * operation exists is RED (no such tool) and the incumbent `namePattern` cannot
 * express a nested path glob (`**\/*.test.ts` is refused as `unsupported_input`).
 * After the bounded adaptation the same probe is GREEN.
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
} from "./dogfood-feature-activation"
import { createVscodeRepositoryInspectionHost } from "./repository-inspection-host"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never
const ctx = (): AgentToolContext => ({ agentId: "sdt01-red", iteration: 1 }) as AgentToolContext

let workspace: string
let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>

beforeEach(async () => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt01-red-ws-")))
	for (const rel of ["src/util/helper.test.ts", "root.test.ts", "src/app.ts"]) {
		const abs = path.join(workspace, rel)
		fs.mkdirSync(path.dirname(abs), { recursive: true })
		fs.writeFileSync(abs, "export const x = 1\n", "utf8")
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

async function buildTools(): Promise<AgentTool[]> {
	return createVscodeExtraTools(mcpHubStub, {
		cwd: workspace,
		resolveWorkspaceTrust: () => true,
		repositoryInspectionHost: createVscodeRepositoryInspectionHost({
			authority,
			workspaceRoot: workspace,
			resolveActiveOwner: () => ({ sessionId: "inert-session", taskId: "inert-task" }),
			resolveWorkspaceTrust: () => true,
		}),
	})
}

describe("SDT-01 RED baseline — path-glob discovery absent at ENTRY_HEAD", () => {
	it("the model-facing surface exposes a workspace path-glob operation", async () => {
		const tools = await buildTools()
		// RED at ENTRY_HEAD: this tool is NOT registered.
		expect(tools.some((t) => t.name === "glob_workspace_files")).toBe(true)
	})

	it("the incumbent namePattern cannot express a nested path glob", async () => {
		const tools = await buildTools()
		const tool = tools.find((candidate) => candidate.name === "list_repository_files") as AgentTool
		expect(tool).toBeDefined()
		const result = (await tool.execute(
			{ operationId: "red-incumbent", namePattern: "**/*.test.ts" },
			ctx(),
		)) as { status: string }
		expect(result.status).toBe("unsupported_input")
	})
})
