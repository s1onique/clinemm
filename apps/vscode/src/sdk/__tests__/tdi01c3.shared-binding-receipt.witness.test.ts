/**
 * ACT-CLINEMM-TDI-01-C3-PRODUCTION-COMPOSITION-AND-NATIVE-QUALIFICATION-CLOSURE-01
 *
 * W1 — C3-R02b / C3-R02c at the REAL host/session boundary.
 *
 * C3-R02b  The HOST VERIFICATION route and the MANAGED RECEIVER/readiness
 *          consumer run in the SAME production session, and they must share
 *          ONE configured identity: the observation the real producer records
 *          must carry the SAME opaque effective-context binding the real
 *          consumer resolves from the SAME provider instance. On the admitted
 *          ENTRY subject the provider was provenance `default-ambient`, so a
 *          configured selection could never share that identity.
 *
 * C3-R02c  A previously recorded observation from an OLDER trusted
 *          configuration revision cannot qualify a successor: the readiness
 *          provider re-evaluates the revision at read time.
 *
 * The witness drives the REAL `VscodeSessionHost.create`, the REAL production
 * prepare seam, the REAL verification producer (`host.verifyConfiguredToolchain`)
 * and the REAL host observation provider. Nothing is hand-injected.
 */

import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const mockClineCoreCreate = vi.hoisted(() => vi.fn())
const mockCreateVscodeExtraTools = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => [] as unknown[]))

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

let root = ""
let workspaceDir = ""
let binDir = ""

const IDENTITY = "v22.11.0"

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "tdi01c3-receipt-"))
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

interface ReceiptShape {
	readonly tool?: string
	readonly context?: { readonly effectiveBinding?: string; readonly configurationRevision?: string }
}

describe("ACT-CLINEMM-TDI-01-C3 R-C2-02b/R02c — ONE shared receiving identity in the SAME production session", () => {
	beforeEach(() => {
		mockClineCoreCreate.mockReset()
		mockClineCoreCreate.mockResolvedValue({ runtimeAddress: undefined })
		mockCreateVscodeExtraTools.mockReset()
		mockCreateVscodeExtraTools.mockResolvedValue([])
	})

	it("C3-R02b: the observation the REAL host verification records carries the SAME configured binding the REAL receiver resolves", async () => {
		const identity = createHash("sha256")
			.update(fs.readFileSync(path.join(binDir, "node")))
			.digest("hex")
		const selection = {
			configurationRevision: "cfg:tdi01c3b",
			pathProjection: [binDir],
			required: [{ tool: "node", expectedVersion: IDENTITY, expectedIdentity: identity }],
		}
		const host = await VscodeSessionHost.create({
			// biome-ignore lint/suspicious/noExplicitAny: focused host unit test
			mcpHub: {} as any,
			trustedToolchainSelection: selection,
			resolveWorkspaceTrust: () => true,
		})

		const prepare = mockClineCoreCreate.mock.calls[0][0].prepare
		const bootstrap = await prepare()
		await bootstrap.applyToStartSessionInput({
			source: undefined,
			config: { cwd: workspaceDir, extraTools: [], sessionId: "tdi01c3b-session" },
		})

		const extraToolOptions = mockCreateVscodeExtraTools.mock.calls[0]?.[1] as Record<string, unknown> | undefined
		const provider = extraToolOptions?.toolchainExecutionEnvironmentProvider as
			| { resolve: () => { kind: string; provenance?: string; binding?: string } }
			| undefined
		const observationProvider = extraToolOptions?.toolchainReadinessObservationProvider as
			| { getObservations: () => readonly ReceiptShape[] | undefined }
			| undefined
		expect(provider, "the REAL host must hand its execution-environment provider to the tool layer").toBeDefined()
		expect(observationProvider, "the REAL host must hand its observation provider to the tool layer").toBeDefined()

		const receiverResolution = provider?.resolve()
		expect(receiverResolution?.kind, "the shared provider must resolve in the configured lane").toBe("resolved")
		expect(receiverResolution?.provenance, "a CONFIGURED selection gives CONFIGURED provenance").toBe("configured")

		const verification = await host.verifyConfiguredToolchain()
		expect(verification?.executed, "the REAL host verification must have executed").toBe(true)

		const observations = observationProvider?.getObservations() ?? []
		const nodeObservation = observations.find((entry) => entry.tool === "node")
		expect(nodeObservation, "the REAL verification must have recorded a node observation").toBeDefined()
		expect(
			nodeObservation?.context?.effectiveBinding,
			"the recorded receipt must carry the SAME opaque effective-context binding the receiving consumer resolves (one identity, not two equal strings)",
		).toBe(receiverResolution?.binding)
	})

	it("C3-R02c: an observation recorded under an OLDER configuration revision cannot qualify a successor", async () => {
		const identity = createHash("sha256")
			.update(fs.readFileSync(path.join(binDir, "node")))
			.digest("hex")
		const selection = {
			configurationRevision: "cfg:tdi01c3c",
			pathProjection: [binDir],
			required: [{ tool: "node", expectedVersion: IDENTITY, expectedIdentity: identity }],
		}
		const host = await VscodeSessionHost.create({
			// biome-ignore lint/suspicious/noExplicitAny: focused host unit test
			mcpHub: {} as any,
			trustedToolchainSelection: selection,
			resolveWorkspaceTrust: () => true,
		})
		const prepare = mockClineCoreCreate.mock.calls[0][0].prepare
		const bootstrap = await prepare()
		await bootstrap.applyToStartSessionInput({
			source: undefined,
			config: { cwd: workspaceDir, extraTools: [], sessionId: "tdi01c3c-session" },
		})
		const extraToolOptions = mockCreateVscodeExtraTools.mock.calls[0]?.[1] as Record<string, unknown> | undefined
		const observationProvider = extraToolOptions?.toolchainReadinessObservationProvider as
			| { getObservations: () => readonly ReceiptShape[] | undefined }
			| undefined
		const verification = await host.verifyConfiguredToolchain()
		expect(verification?.executed).toBe(true)
		const before = observationProvider?.getObservations() ?? []
		expect(
			before.some((entry) => entry.tool === "node"),
			"the observation exists under the current revision",
		).toBe(true)

		// The trusted configuration revision changes (the operator switches
		// runtime profile). The earlier receipt must NOT qualify the successor.
		const previousProfile = process.env.CLINEMM_RUNTIME_PROFILE
		process.env.CLINEMM_RUNTIME_PROFILE = "tdi01c3-successor"
		try {
			const after = observationProvider?.getObservations() ?? []
			expect(
				after.some((entry) => entry.tool === "node"),
				"a receipt recorded under an OLDER configuration revision must not qualify a successor",
			).toBe(false)
		} finally {
			if (previousProfile === undefined) delete process.env.CLINEMM_RUNTIME_PROFILE
			else process.env.CLINEMM_RUNTIME_PROFILE = previousProfile
		}
	})
})
