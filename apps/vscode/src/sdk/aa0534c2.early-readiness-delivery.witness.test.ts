/**
 * ACT-CLINEMM-AA-05-34-C2-READINESS-DELIVERY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01.
 *
 * W1 — REAL-SEAM WITNESS for EARLY (pre-discovery) model-visible
 * context-bound toolchain readiness delivery.
 *
 * Defect under test (C1 delivered only the membership):
 *   the operator-authorized verification producer records a genuine,
 *   context-bound observation in the incumbent host provider, yet the model
 *   cannot SEE that readiness until it has already spent a discovery command.
 *   The only readiness projection today is appended to a `run_commands`
 *   RESULT (after a command ran).
 *
 * Every assertion drives the REAL production composition:
 *   host-minted operator capability -> REAL producer -> REAL fixture tool
 *   -> REAL host observation provider
 *   -> REAL `createVscodeExtraTools` (ordinary runtime construction)
 *   -> the model-visible tool surface BEFORE any command.
 *
 * Disposable inert fixtures under os.tmpdir() only. NOT LIVE.
 */
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import type { AgentTool } from "@cline/shared"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createHostExecutionEnvironmentProvider, type HostExecutionEnvironmentProvider } from "./execution-context-binding"
import {
	createHostToolchainReadinessObservationProvider,
	type HostToolchainReadinessObservationProvider,
} from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	mintOperatorToolchainVerificationAuthorization,
	type ToolchainVerificationProducer,
} from "./toolchain-verification-producer"
import { resolveToolchainConfigurationRevision, resolveToolchainVerificationContext } from "./vscode-run-commands-tool"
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
const createdFixtures: string[] = []

afterEach(() => {
	for (const dir of createdFixtures.splice(0)) {
		try {
			rmSync(dir, { recursive: true, force: true })
		} catch {
			/* best-effort cleanup */
		}
	}
})

const WORKSPACE_ROOT = "/workspace"
const DAFNY_VERSION_SCRIPT = "#!/bin/sh\necho 4.11.0\n"

function makeFixtureDir(): string {
	const dir = mkdtempSync(path.join(tmpdir(), "aa0534c2-fixture-"))
	createdFixtures.push(dir)
	return dir
}

function writeFixtureTool(dir: string, name: string, script: string): void {
	const file = path.join(dir, name)
	writeFileSync(file, script, "utf8")
	chmodSync(file, 0o755)
}

interface UnderTest {
	readonly provider: HostToolchainReadinessObservationProvider
	readonly producer: ToolchainVerificationProducer
	readonly context: ReturnType<typeof resolveToolchainVerificationContext>
	readonly fixtureDir: string
	readonly executionEnvironment: HostExecutionEnvironmentProvider
}

function makeProducer(): UnderTest {
	const fixtureDir = makeFixtureDir()
	const provider = createHostToolchainReadinessObservationProvider({
		ownerId: "aa0534c2-owner",
		resolveConfigurationRevision: resolveToolchainConfigurationRevision,
	})
	const context = resolveToolchainVerificationContext(WORKSPACE_ROOT)
	const executionEnvironment = createHostExecutionEnvironmentProvider({
		provenance: "configured",
		resolveConfiguredEnvironment: () => ({ PATH: fixtureDir }),
	})
	const producer = createToolchainVerificationProducer({
		provider,
		resolveWorkspaceTrust: () => true,
		resolveContext: () => context,
		resolveExecutionEnvironment: executionEnvironment,
	})
	return { provider, producer, context, fixtureDir, executionEnvironment }
}

/** Read the model-visible tool surface BEFORE any command or tool execution. */
async function modelVisibleTools(
	provider: HostToolchainReadinessObservationProvider,
	executionEnvironment: HostExecutionEnvironmentProvider,
): Promise<AgentTool[]> {
	return createVscodeExtraTools(mcpHubStub, {
		cwd: WORKSPACE_ROOT,
		getTerminalManager: () => ({}) as never,
		toolchainReadinessObservationProvider: provider,
		toolchainExecutionEnvironmentProvider: executionEnvironment,
	})
}

function modelVisibleSurface(tools: AgentTool[]): string {
	return JSON.stringify(tools.map((tool) => ({ name: tool.name, description: (tool as { description?: string }).description })))
}

describe("AA-05-34-C2 W1 — early model-visible readiness delivery", () => {
	it("an authorized context-bound dafny observation is visible to the model BEFORE any discovery command", async () => {
		const underTest = makeProducer()
		writeFixtureTool(underTest.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)

		// The operator explicitly authorizes the existing FIXED version check.
		const authorization = mintOperatorToolchainVerificationAuthorization({
			tools: ["dafny"],
			context: underTest.context,
		})
		const result = await underTest.producer.verify(authorization)
		expect(result.results[0]?.outcome).toBe("VERIFIED_AVAILABLE")
		expect(result.results[0]?.recorded).toBe(true)

		// A genuine, context-bound accepted observation now exists in the
		// incumbent provider.
		const offered = underTest.provider.getObservations() ?? []
		expect(offered.some((entry) => (entry as { tool?: string }).tool === "dafny")).toBe(true)

		// The model-visible surface BEFORE it has run ANY command must carry the
		// bounded, context-labelled readiness (or an explicit UNKNOWN/operator
		// next step) — it must not have to guess Bun/Dafny paths first.
		const tools = await modelVisibleTools(underTest.provider, underTest.executionEnvironment)
		const visible = modelVisibleSurface(tools)
		expect(visible).toContain("tool=dafny")
	})
})
