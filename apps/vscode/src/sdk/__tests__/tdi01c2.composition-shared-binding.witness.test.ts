/**
 * ACT-CLINEMM-TDI-01-C2-PRODUCTION-CUTOVER-AND-IMMUTABLE-TOOLCHAIN-BINDING-01
 *
 * W1 — R-C2-02 EXECUTED RED WITNESS at the REAL host/session construction
 * boundary.
 *
 * P0.2 defect: `VscodeSessionHost` builds the fixed host-verification
 * execution-environment provider with provenance `default-ambient`
 * (vscode-session-host.ts:1292-1294) REGARDLESS of the host's configured
 * trusted toolchain selection. The fixed verification route and the managed
 * receiving path therefore do not share one authoritative configuration
 * identity: a configured selection cannot discriminate the route the fixed
 * check actually measured.
 *
 * This witness drives the REAL `VscodeSessionHost.create` and the REAL
 * production `prepare` seam (`applyToStartSessionInput`), with the same
 * focused module mocks the incumbent `vscode-session-host.test.ts` uses. It
 * does NOT inject a configured provider into the host; it OBSERVES the one the
 * host itself hands to the tool layer.
 */

import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { ITelemetryService } from "@cline/core"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const mockClineCoreCreate = vi.hoisted(() => vi.fn())
const mockCreateVscodeExtraTools = vi.hoisted(() =>
	// Declared with parameter positions so the witness can READ argument index 1
	// (`createVscodeExtraTools(mcpHub, options)`); a zero-argument mock makes
	// `mock.calls[0][1]` a tuple-index type error.
	vi.fn(async (..._args: unknown[]) => [] as unknown[]),
)

vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, ClineCore: { create: mockClineCoreCreate } }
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
vi.mock("../vscode-runtime-builder", () => ({ createVscodeExtraTools: mockCreateVscodeExtraTools }))

import { VscodeSessionHost } from "../vscode-session-host"

function makeTelemetry(): ITelemetryService {
	return {
		setDistinctId() {},
		setMetadata() {},
		updateMetadata() {},
		setCommonProperties() {},
		updateCommonProperties() {},
		isEnabled: () => true,
		capture() {},
		captureRequired() {},
		recordCounter() {},
		recordHistogram() {},
		recordGauge() {},
		flush: async () => {},
		dispose: async () => {},
	} as unknown as ITelemetryService
}

let root = ""
let workspaceDir = ""
let binDir = ""

const IDENTITY = "v22.11.0"

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "tdi01c2-composition-"))
	workspaceDir = path.join(root, "workspace")
	fs.mkdirSync(workspaceDir, { recursive: true })
	binDir = path.join(root, "provisioned-toolchain", "bin")
	fs.mkdirSync(binDir, { recursive: true })
	const file = path.join(binDir, "node")
	fs.writeFileSync(
		file,
		`#!/bin/sh\nif [ "$1" = "--version" ]; then printf '%s\\n' '${IDENTITY}'; exit 0; fi\nprintf 'ran:%s\\n' '${IDENTITY}'\n`,
		{ encoding: "utf8", mode: 0o755 },
	)
	fs.chmodSync(file, 0o755)
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

describe("ACT-CLINEMM-TDI-01-C2 R-C2-02 — ONE authoritative configured binding, shared by the host verification route and the managed receiving path", () => {
	beforeEach(() => {
		mockClineCoreCreate.mockReset()
		mockClineCoreCreate.mockResolvedValue({ runtimeAddress: undefined })
		mockCreateVscodeExtraTools.mockReset()
		mockCreateVscodeExtraTools.mockResolvedValue([])
	})

	it("R-C2-02: the environment provider the REAL host hands to the tool layer must carry the CONFIGURED provenance", async () => {
		const identity = createHash("sha256")
			.update(fs.readFileSync(path.join(binDir, "node")))
			.digest("hex")
		const selection = {
			pathProjection: [binDir],
			required: [{ tool: "node", expectedVersion: IDENTITY, expectedIdentity: identity }],
		}

		// The REAL host construction with a CONFIGURED trusted selection.
		await VscodeSessionHost.create({
			// biome-ignore lint/suspicious/noExplicitAny: focused host unit test
			mcpHub: {} as any,
			telemetry: makeTelemetry(),
			trustedToolchainSelection: selection,
		})

		// The REAL production prepare seam.
		const prepare = mockClineCoreCreate.mock.calls[0][0].prepare
		const bootstrap = await prepare()
		await bootstrap.applyToStartSessionInput({
			source: undefined,
			config: { cwd: workspaceDir, extraTools: [], sessionId: "tdi01c2-session" },
		})

		// `createVscodeExtraTools(mcpHub, options)` — the options object is the
		// SECOND argument of the real host call.
		const extraToolOptions = mockCreateVscodeExtraTools.mock.calls[0]?.[1] as Record<string, unknown> | undefined
		const provider = extraToolOptions?.toolchainExecutionEnvironmentProvider as
			| { resolve: () => { kind: string; provenance?: string } }
			| undefined
		expect(provider, "the real host must hand the shared execution-environment provider to the tool layer").toBeDefined()

		const resolution = provider?.resolve()
		expect(resolution?.kind, "the shared provider must resolve").toBe("resolved")
		expect(
			resolution?.provenance,
			"a CONFIGURED selection must give the shared environment CONFIGURED provenance — default-ambient means the fixed verification route and the managed receiving path do not share one configured identity",
		).toBe("configured")
	})
})
