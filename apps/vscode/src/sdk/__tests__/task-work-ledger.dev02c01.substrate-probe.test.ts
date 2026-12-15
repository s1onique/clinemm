/**
 * ACT-CLINEMM-DEV-02C-01 (W1.1/W1.2) — EXECUTION-SUBSTRATE CAUSAL PROBE.
 *
 * A DIAGNOSTIC witness, not a product assertion. It retains the ACTUAL causal
 * facts behind the predecessor's `execution_substrate_failed` refusal: which
 * workspace roots the host adapter returns, which containment backend is
 * selected, and which terminal class the launch produced.
 *
 * It prints one `DEV02C01_PROBE` JSON line so evidence can read real values.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { ClineCoreStartInput } from "@cline/core"
import { afterEach, beforeEach, describe, it, vi } from "vitest"

type StartSeam = (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>

const clineCore = vi.hoisted(() => {
	const state: { prepare?: () => Promise<{ applyToStartSessionInput: (input: unknown) => Promise<unknown> }> } = {}
	const fakeInner = {
		runtimeAddress: undefined,
		subscribe: () => () => {},
		start: async (input: { config: { sessionId: string } }) => ({ sessionId: input.config.sessionId }),
		stop: async () => undefined,
		dispose: async () => undefined,
		send: async () => undefined,
		updateSessionModel: async () => undefined,
		getAccumulatedUsage: async () => ({ usage: {} }),
		abort: async () => undefined,
		captureHostOwnershipFacts: () => null,
		get: () => undefined,
	}
	return {
		state,
		create: (options: { prepare?: () => Promise<never> }) => {
			if (options.prepare) state.prepare = options.prepare as never
			return Promise.resolve(fakeInner)
		},
		latestPrepare: () => state.prepare,
	}
})

vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, ClineCore: { create: clineCore.create } }
})

vi.mock("@/services/logging/distinctId", () => ({ getDistinctId: () => "distinct-id" }))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalStateKey: () => undefined,
			getGlobalSettingsKey: () => "act",
		}),
	},
}))

/** The repository subject, derived from the incumbent CWD contract. */
const SUBJECT_ROOT = process.cwd().endsWith("apps/vscode") ? join(process.cwd(), "..", "..") : process.cwd()

let adapterCalls = 0
let adapterPaths: string[] = []

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => true,
		workspace: {
			getWorkspacePaths: async () => {
				adapterCalls += 1
				return { paths: adapterPaths }
			},
		},
	},
}))

import {
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"
import { VscodeSessionHost } from "../vscode-session-host"

const ENV_KEYS = [
	"HOME",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_TWL_EXECUTABLE_QUALIFICATION",
	"CLINEMM_TWL_LOCAL_QUALIFICATION",
	"CLINEMM_RUNTIME_PROFILE",
	"CLINEMM_EXPERIMENTAL_SANDBOX",
] as const

const envSnapshot: Record<string, string | undefined> = {}
let root = ""
const sessionIds: string[] = []

async function installSeam(): Promise<StartSeam> {
	clineCore.state.prepare = undefined
	await VscodeSessionHost.create({
		// biome-ignore lint/suspicious/noExplicitAny: minimal MCP hub surface
		mcpHub: { getServers: () => [] } as any,
		// biome-ignore lint/suspicious/noExplicitAny: SDK boundary stubbed above
		telemetry: {} as any,
	})
	const prepare = clineCore.latestPrepare()
	if (!prepare) throw new Error("no seam")
	const bootstrap = await prepare()
	return bootstrap.applyToStartSessionInput as StartSeam
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "dev02c01-probe-"))
	mkdirSync(root, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	// W1.5 QUALIFIED OPERATING MODE. The harness process itself runs inside the
	// VSCodium plugin-host service sandbox, where macOS denies a NESTED
	// `sandbox_apply` (direct probe: `sandbox-exec: sandbox_apply: Operation not
	// permitted`, exit 71). The incumbent documented break-glass opt-out is used
	// so that execution stays REAL while only the unavailable containment layer
	// is removed. This is a SEPARATELY IDENTIFIED diagnostic control; it does not
	// establish sandbox-enabled containment qualification.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	for (const sessionId of sessionIds) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// diagnostic only
		}
	}
	sessionIds.length = 0
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
})

describe("DEV-02C-01 execution-substrate causal probe", () => {
	it("retains the actual workspace-root and containment facts", async () => {
		adapterCalls = 0
		adapterPaths = [SUBJECT_ROOT]
		const seam = await installSeam()
		const sessionId = "dev02c01-probe-hygiene"
		sessionIds.push(sessionId)
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = "repository-hygiene,extension-typecheck"

		await seam({
			prompt: "probe",
			config: { sessionId, cwd: SUBJECT_ROOT, providerId: "anthropic", modelId: "claude-sonnet-4-6" },
		} as unknown as ClineCoreStartInput)

		const binding = getTaskWorkLedgerBinding(sessionId)
		if (!binding) throw new Error("no binding")
		// biome-ignore lint/suspicious/noExplicitAny: structurally typed tool
		const tool = createTaskWorkLedgerTool(binding) as any
		const call = async (input: Record<string, unknown>) => {
			const out = (await tool.execute(input)) as Array<Record<string, unknown>>
			return out[0]
		}
		const inspected = await call({ operation: "inspect" })
		const request = await call({
			operation: "request_verification",
			itemId: "repository-hygiene",
			expectedRevision: inspected.revision,
		})

		const model = binding.coordinator.model()
		const facts = {
			PROBE: "DEV02C01_PROBE",
			SESSION_ID: sessionId,
			HOST_PROVIDER_ADAPTER_CALLS: adapterCalls,
			HOST_PROVIDER_PATHS: adapterPaths,
			WORKING_DIRECTORY: SUBJECT_ROOT,
			CLINEMM_EXPERIMENTAL_SANDBOX: process.env.CLINEMM_EXPERIMENTAL_SANDBOX ?? "(unset)",
			OBLIGATIONS: model.items
				.filter((entry) => entry.assuranceRequirement === "executable_verification")
				.map((entry) => entry.itemId),
			REQUEST_RESULT: request,
			ITEM_STATES: model.items.map((entry) => `${entry.itemId}:${entry.state}`),
		}
		console.log(`DEV02C01_PROBE ${JSON.stringify(facts)}`)
	}, 900_000)
})
