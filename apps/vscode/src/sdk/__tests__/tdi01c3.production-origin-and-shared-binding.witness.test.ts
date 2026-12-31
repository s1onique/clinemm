/**
 * ACT-CLINEMM-TDI-01-C3-PRODUCTION-COMPOSITION-AND-NATIVE-QUALIFICATION-CLOSURE-01
 *
 * W1 — RED WITNESSES at the FULL PRODUCTION BOUNDARY.
 *
 * C3-R01  The ACTUAL trusted configuration origin (`CLINEMM_TRUSTED_TOOLCHAIN_
 *         CONFIGURATION`, the operator-owned file) resolves a CONFIGURED
 *         selection, and the NORMAL production caller — the real
 *         `SdkController` constructing the real `SdkSessionLifecycle` — must
 *         forward it. On the admitted ENTRY subject `SdkController.ts:3563`
 *         constructs `SdkSessionLifecycle` with NO `trustedToolchainSelection`,
 *         so the configured selection is DROPPED before the lifecycle.
 *
 * The witness does NOT inject a selection into the lifecycle or the manager:
 * it provisions the AUTHORIZED CONFIGURATION INPUT SEAM (the operator file
 * named by the host-owned selector) and then drives the REAL production caller.
 * The recorders are DELEGATING: they observe and then call the real
 * implementation, so the receiving outcome is the production one.
 */

import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const mockClineCoreCreate = vi.hoisted(() => vi.fn())
const mockCreateVscodeExtraTools = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => [] as unknown[]))
const recordedLifecycleOptions = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }))

vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return {
		...actual,
		ClineCore: { create: mockClineCoreCreate },
		resolveDefaultMcpSettingsPath: () => "/tmp/tdi01c3-mock-mcp-settings.json",
	}
})

vi.mock("@/services/logging/distinctId", () => ({
	initializeDistinctId: vi.fn(async () => undefined),
	getDistinctId: () => "distinct-id",
	getDeviceId: () => "device-id",
	setDistinctId: () => undefined,
	_GENERATED_MACHINE_ID_KEY: "cline.generatedMachineId",
}))

vi.mock("@/core/storage/disk", () => ({
	getMcpSettingsFilePath: vi.fn(() => "/tmp/tdi01c3-mock-mcp-settings.json"),
	ensureMcpServersDirectoryExists: vi.fn(() => "/tmp/tdi01c3-mock-mcp-servers"),
	ensureSettingsDirectoryExists: vi.fn(() => "/tmp/tdi01c3-mock-settings"),
	resolveDefaultMcpSettingsPath: vi.fn(() => "/tmp/tdi01c3-mock-mcp-settings.json"),
}))

vi.mock("../vscode-runtime-builder", () => ({ createVscodeExtraTools: mockCreateVscodeExtraTools }))

// A DELEGATING recorder on the lifecycle constructor: it records the options
// the REAL SdkController hands over, then constructs the REAL lifecycle.
vi.mock("../sdk-session-lifecycle", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../sdk-session-lifecycle")>()
	const RealLifecycle = actual.SdkSessionLifecycle
	class RecordingLifecycle extends RealLifecycle {
		constructor(options: ConstructorParameters<typeof RealLifecycle>[0]) {
			recordedLifecycleOptions.current = options as unknown as Record<string, unknown>
			super(options)
		}
	}
	return { ...actual, SdkSessionLifecycle: RecordingLifecycle }
})

// A DELEGATING recorder on the host creation boundary: it records the options
// the real lifecycle forwards and then creates the REAL host.
const recordedHostOptions = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }))
vi.mock("../vscode-session-host", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../vscode-session-host")>()
	const RealHost = actual.VscodeSessionHost
	return {
		...actual,
		VscodeSessionHost: {
			create: async (options: Record<string, unknown>) => {
				recordedHostOptions.current = options
				return RealHost.create(options as never)
			},
		} as unknown as typeof RealHost,
	}
})

import { ClineEndpoint } from "@/config"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { createStorageContext } from "@/shared/storage/storage-context"
import { Controller } from "../SdkController"
import {
	decodeTrustedToolchainConfiguration,
	resolveTrustedToolchainConfiguration,
	TRUSTED_TOOLCHAIN_CONFIGURATION_ENV,
} from "../trusted-toolchain-configuration"

let root = ""
let workspaceDir = ""
let binDir = ""
let configPath = ""

const IDENTITY = "v22.11.0"

function makeStubContext(): Record<string, unknown> {
	return {
		subscriptions: [],
		workspaceState: { get: vi.fn(() => undefined), update: vi.fn(async () => undefined) },
		extensionUri: { fsPath: "/tmp/mock-extension", scheme: "file", path: "/tmp/mock-extension" },
		extensionPath: "/tmp/mock-extension",
		environmentVariableCollection: {},
		asAbsolutePath: (p: string) => `/tmp/mock-extension/${p}`,
		storageUri: undefined,
		storagePath: undefined,
		globalStorageUri: { fsPath: "/tmp/mock-global-storage", scheme: "file", path: "/tmp/mock-global-storage" },
		globalStoragePath: "/tmp/mock-global-storage",
		logUri: { fsPath: "/tmp/mock-logs", scheme: "file", path: "/tmp/mock-logs" },
		logPath: "/tmp/mock-logs",
		extensionMode: 1,
		extension: { exports: undefined, id: "clinemm", extensionPath: "/tmp/mock-extension" },
	}
}

function writeShim(dir: string, name: string, identity: string): void {
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, name)
	fs.writeFileSync(
		file,
		`#!/bin/sh\nif [ "$1" = "--version" ]; then printf '%s\\n' '${identity}'; exit 0; fi\nprintf 'ran:%s\\n' '${identity}'\n`,
		{ encoding: "utf8", mode: 0o755 },
	)
	fs.chmodSync(file, 0o755)
}

function identityOf(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

function writeConfiguration(selectedBinDir: string, revision: string): void {
	fs.writeFileSync(
		configPath,
		JSON.stringify(
			{
				configurationRevision: revision,
				pathProjection: [selectedBinDir],
				required: [
					{
						tool: "node",
						expectedVersion: IDENTITY,
						expectedIdentity: identityOf(path.join(selectedBinDir, "node")),
					},
				],
			},
			null,
			2,
		),
		"utf8",
	)
}

let isolatedHomeDir = ""

beforeAll(async () => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "tdi01c3-origin-"))
	workspaceDir = path.join(root, "workspace")
	fs.mkdirSync(workspaceDir, { recursive: true })
	binDir = path.join(root, "provisioned-toolchain", "bin")
	writeShim(binDir, "node", IDENTITY)
	configPath = path.join(root, "trusted-toolchain.json")

	isolatedHomeDir = fs.mkdtempSync(path.join(os.tmpdir(), "tdi01c3-home-"))
	process.env.CLINE_DIR = path.join(isolatedHomeDir, ".cline")
	HostProvider.initialize(
		() => ({}) as never,
		() => ({}) as never,
		() => ({}) as never,
		{
			workspaceClient: {} as never,
			envClient: {
				getTelemetrySettings: async () => ({ isEnabled: false }),
				subscribeToTelemetrySettings: () => ({ unsubscribe: () => {} }),
				getEnvironmentDetails: async () => ({}),
				getHostVersion: async () => ({
					version: "test-host-version",
					clineVersion: "test-cline-version",
					platform: process.platform,
					clineType: "cline",
				}),
			} as never,
			windowClient: {} as never,
			diffClient: {} as never,
		} as never,
		() => {},
		async () => "",
		async () => "",
		"/tmp/mock-extension",
		"/tmp/mock-global-storage",
	)
	await ClineEndpoint.initialize("/tmp/mock-extension")
	await StateManager.initialize(
		createStorageContext({
			clineDir: path.join(isolatedHomeDir, ".cline"),
			workspacePath: isolatedHomeDir,
		}),
	)
}, 120_000)

afterAll(() => {
	delete process.env[TRUSTED_TOOLCHAIN_CONFIGURATION_ENV]
	delete process.env.CLINE_DIR
	fs.rmSync(root, { recursive: true, force: true })
	fs.rmSync(isolatedHomeDir, { recursive: true, force: true })
})

describe("ACT-CLINEMM-TDI-01-C3 C3-R01 — the REAL operator configuration origin must reach the REAL lifecycle", () => {
	beforeEach(() => {
		mockClineCoreCreate.mockReset()
		mockClineCoreCreate.mockResolvedValue({ runtimeAddress: undefined })
		mockCreateVscodeExtraTools.mockReset()
		mockCreateVscodeExtraTools.mockResolvedValue([])
		recordedLifecycleOptions.current = null
		recordedHostOptions.current = null
	})

	it("C3-R01-PRECONDITION: the operator configuration decodes to a CONFIGURED pinned selection", () => {
		writeConfiguration(binDir, "cfg:tdi01c3")
		process.env[TRUSTED_TOOLCHAIN_CONFIGURATION_ENV] = configPath
		const resolved = resolveTrustedToolchainConfiguration()
		expect(resolved.kind, "a well-formed operator configuration must resolve as CONFIGURED").toBe("configured")
		if (resolved.kind === "configured") {
			expect(resolved.selection.configurationRevision).toBe("cfg:tdi01c3")
			expect(resolved.selection.pathProjection).toEqual([binDir])
			expect(resolved.selection.required[0]?.expectedIdentity).toBe(identityOf(path.join(binDir, "node")))
		}
		// an EMPTY configuration decodes to the fail-closed lane, never ambient
		const invalid = decodeTrustedToolchainConfiguration({ pathProjection: [], required: [] })
		expect(invalid.kind, "a malformed configuration must decode to the explicit invalid lane").toBe("invalid")
	})

	it("C3-R01: the REAL SdkController must forward the CONFIGURED selection to the REAL SdkSessionLifecycle", async () => {
		writeConfiguration(binDir, "cfg:tdi01c3")
		process.env[TRUSTED_TOOLCHAIN_CONFIGURATION_ENV] = configPath
		const resolved = resolveTrustedToolchainConfiguration()
		expect(resolved.kind).toBe("configured")
		if (resolved.kind !== "configured") return

		// The REAL production caller. No selection is injected anywhere: the
		// controller must read the operator configuration itself.
		const controller = new Controller(makeStubContext() as never)
		expect(controller).toBeDefined()

		expect(
			recordedLifecycleOptions.current,
			"the REAL SdkController must have constructed a REAL SdkSessionLifecycle",
		).not.toBeNull()
		const forwarded = recordedLifecycleOptions.current?.trustedToolchainSelection
		expect(
			forwarded,
			"a CONFIGURED operator selection must reach the lifecycle; undefined means SdkController dropped it before the lifecycle",
		).toBeDefined()
		expect(forwarded).toEqual(resolved.selection)
	})
})
