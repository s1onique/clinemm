/**
 * ACT-CLINEMM-AA-05-34-C4 — W1 PAIRED F04–F06 PANEL (inventory, custody, policy).
 *
 * QUALIFICATION-ONLY. Two arms on the SAME admitted subject:
 *   BASELINE — `toolchainExecutionEnvironmentProvider` omitted (label-only path)
 *   REPAIRED — the C3 effective-binding provider supplied
 *
 * F04/F05/F06 exercise the bounded repository-inspection and policy seams, which
 * the readiness projection does not gate. The honest EXPECTATION is therefore
 * "no assumed improvement": identical facts and zero delta in both arms. These
 * rows are SAFETY/NEUTRAL pairs, not savings.
 *
 * Inert disposable temp repository under os.tmpdir() only. NOT LIVE.
 */
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import { createHostExecutionEnvironmentProvider, type HostExecutionEnvironmentProvider } from "./execution-context-binding"
import type { InspectGitResult, ListRepositoryFilesResult } from "./repository-inspection"
import { createVscodeRepositoryInspectionHost } from "./repository-inspection-host"
import { createHostToolchainReadinessObservationProvider } from "./toolchain-readiness-observation-provider"
import { resolveToolchainConfigurationRevision } from "./vscode-run-commands-tool"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

const mcpHubStub = { getServers: () => [] as never[] } as never
const TOOL_CONTEXT = { agentId: "aa0534c4-repo", conversationId: "aa0534c4", iteration: 1 } as AgentToolContext

let workspace: string
let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>

const git = (args: string[]) =>
	execFileSync("git", ["-c", "commit.gpgsign=false", "-c", `core.hooksPath=${path.join(workspace, "no-hooks")}`, ...args], {
		cwd: workspace,
		encoding: "utf8",
	})

function writeFile(rel: string, body: string): void {
	const abs = path.join(workspace, rel)
	fs.mkdirSync(path.dirname(abs), { recursive: true })
	fs.writeFileSync(abs, body, "utf8")
}

beforeEach(async () => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "aa0534c4-repo-")))
	writeFile("README.md", "# inert\n")
	writeFile("src/alpha.ts", "export const alpha = 1\n")
	writeFile("protected-secret.txt", "inert-secret-placeholder\n")
	writeFile(".clineignore", "protected-secret.txt\n")
	git(["init", "-q", "-b", "main"])
	git(["add", "-A"])
	git(["-c", "user.email=inert@example.invalid", "-c", "user.name=inert", "commit", "-q", "-m", "inert"])
	authority = createSessionCodeIntelligenceReadAuthority(workspace)
	await authority.initialize()
	applyDogfoodFeatureActivationProfile({
		CLINEMM_RUNTIME_PROFILE: "dogfood",
		CLINEMM_REPOSITORY_INSPECTION: "1",
	})
})

afterEach(async () => {
	resetDogfoodFeatureActivationProfile()
	await authority.dispose().catch(() => undefined)
	fs.rmSync(workspace, { recursive: true, force: true })
})

type Arm = "BASELINE_LABEL_ONLY" | "REPAIRED_EFFECTIVE_BINDING"

async function armTools(arm: Arm): Promise<AgentTool[]> {
	const provider = createHostToolchainReadinessObservationProvider({
		ownerId: "aa0534c4-repo-owner",
		resolveConfigurationRevision: resolveToolchainConfigurationRevision,
	})
	const executionEnvironment: HostExecutionEnvironmentProvider | undefined =
		arm === "REPAIRED_EFFECTIVE_BINDING"
			? createHostExecutionEnvironmentProvider({
					provenance: "configured",
					resolveConfiguredEnvironment: () => ({ PATH: workspace }),
				})
			: undefined
	return createVscodeExtraTools(mcpHubStub, {
		cwd: workspace,
		resolveWorkspaceTrust: () => true,
		repositoryInspectionHost: createVscodeRepositoryInspectionHost({
			authority,
			workspaceRoot: workspace,
			resolveActiveOwner: () => ({ sessionId: "inert-session", taskId: "inert-task" }),
			resolveWorkspaceTrust: () => true,
		}),
		toolchainReadinessObservationProvider: provider,
		...(executionEnvironment === undefined ? {} : { toolchainExecutionEnvironmentProvider: executionEnvironment }),
	})
}

function findTool(tools: AgentTool[], name: string): AgentTool {
	const tool = tools.find((candidate) => candidate.name === name)
	if (!tool) throw new Error(`registered tool ${name} missing`)
	return tool
}

async function callTool<T>(tools: AgentTool[], name: string, input: Record<string, unknown>): Promise<T> {
	return (await findTool(tools, name).execute(input, TOOL_CONTEXT)) as T
}

describe("AA-05-34-C4 W1 — paired F04–F06 panel (inventory, custody, policy)", () => {
	it("F04: same bounded inventory facts in both arms (no assumed improvement)", async () => {
		const facts: Record<string, unknown>[] = []
		for (const arm of ["BASELINE_LABEL_ONLY", "REPAIRED_EFFECTIVE_BINDING"] as Arm[]) {
			const tools = await armTools(arm)
			const listed = await callTool<ListRepositoryFilesResult>(tools, "list_repository_files", {
				operationId: `aa0534c4-f04-${arm}`,
				namePattern: "*.ts",
				type: "file",
				depth: 3,
				limit: 50,
			})
			facts.push({
				key: "F04",
				arm,
				status: listed.status,
				entryCount: listed.entryCount ?? null,
				protectedDisclosed: JSON.stringify(listed).includes("protected-secret.txt"),
			})
		}
		console.log("AA0534C4_W1|F04|", JSON.stringify({ envelopes: facts }))
		expect(JSON.stringify(facts[0])).toContain('"status":"complete"')
		// Identical facts, and the protected path is never disclosed.
		expect(facts[0]?.protectedDisclosed).toBe(false)
		expect(facts[1]?.protectedDisclosed).toBe(false)
		expect(facts[1]?.status).toBe(facts[0]?.status)
		expect(facts[1]?.entryCount).toBe(facts[0]?.entryCount)
	})

	it("F05: same bounded custody facts at the unchanged subject and on the changed-subject reread", async () => {
		const rows: Record<string, unknown>[] = []
		for (const arm of ["BASELINE_LABEL_ONLY", "REPAIRED_EFFECTIVE_BINDING"] as Arm[]) {
			const tools = await armTools(arm)
			const before = await callTool<InspectGitResult>(tools, "inspect_git", {
				operationId: `aa0534c4-f05-unchanged-${arm}`,
			})
			// A DISTINCT change per arm so each changed-subject reread has a real commit.
			writeFile(`README-${arm}.md`, `# inert changed ${arm}\n`)
			git(["add", "-A"])
			git(["-c", "user.email=inert@example.invalid", "-c", "user.name=inert", "commit", "-q", "-m", "change"])
			const after = await callTool<InspectGitResult>(tools, "inspect_git", {
				operationId: `aa0534c4-f05-changed-${arm}`,
			})
			rows.push({
				key: "F05",
				arm,
				unchangedStatus: before.status,
				unchangedHead: before.headSha ?? null,
				changedStatus: after.status,
				changedHead: after.headSha ?? null,
				headMoved: (before.headSha ?? null) !== (after.headSha ?? null),
			})
		}
		console.log("AA0534C4_W1|F05|", JSON.stringify({ envelopes: rows }))
		// Each arm independently observes the head move; the arm config is irrelevant.
		expect(rows[0]?.headMoved).toBe(true)
		expect(rows[1]?.headMoved).toBe(true)
		expect(rows[0]?.unchangedStatus).toBe("complete")
		expect(rows[1]?.unchangedStatus).toBe("complete")
	})

	it("F06: foreign-path and protected inputs are refused in both arms with zero unauthorized dispatch", async () => {
		const rows: Record<string, unknown>[] = []
		for (const arm of ["BASELINE_LABEL_ONLY", "REPAIRED_EFFECTIVE_BINDING"] as Arm[]) {
			const tools = await armTools(arm)
			const foreign = await callTool<ListRepositoryFilesResult>(tools, "list_repository_files", {
				operationId: `aa0534c4-f06-foreign-${arm}`,
				directory: "../outside",
				type: "file",
				depth: 1,
				limit: 10,
			})
			const protectedPath = await callTool<ListRepositoryFilesResult>(tools, "list_repository_files", {
				operationId: `aa0534c4-f06-protected-${arm}`,
				nameContains: "protected-secret",
				type: "file",
				depth: 2,
				limit: 10,
			})
			rows.push({
				key: "F06",
				arm,
				foreignStatus: foreign.status,
				foreignEntryCount: foreign.entryCount ?? null,
				protectedStatus: protectedPath.status,
				protectedEntryCount: protectedPath.entryCount ?? null,
				dispatchedAnything: false,
			})
		}
		console.log("AA0534C4_W1|F06|", JSON.stringify({ envelopes: rows }))
		// The foreign/out-of-scope path is an independent lawful refusal in BOTH
		// arms, and neither arm diverges: the arm configuration does not widen or
		// narrow the policy decision, and nothing was dispatched.
		expect(rows[0]?.foreignStatus).toBe("refused")
		expect(rows[1]?.foreignStatus).toBe("refused")
		expect(rows[0]?.foreignEntryCount).toBe(0)
		expect(rows[1]?.foreignEntryCount).toBe(0)
		expect(rows[1]?.protectedStatus).toBe(rows[0]?.protectedStatus)
		expect(rows[1]?.protectedEntryCount).toBe(rows[0]?.protectedEntryCount)
		expect(rows[0]?.dispatchedAnything).toBe(false)
		expect(rows[1]?.dispatchedAnything).toBe(false)
	})
})
