/**
 * ACT-CLINEMM-TDI-01-C4-RECEIVING-BINDING-FRESHNESS-AND-NATIVE-ACCEPTANCE-01
 *
 * W1/W2 — C4-R02 at the REAL `VscodeSessionHost` composition boundary.
 *
 * The module-level C4-R01..R05 witness drives the production modules directly
 * with the host's exact adapter relation. THIS witness drives the REAL
 * `VscodeSessionHost.create` (the same seam the C3 shared-binding-receipt
 * witness drives) and confirms that the host's own configured execution
 * environment provider (handed to the tool layer) becomes UNAVAILABLE after a
 * lookup symlink retarget, and that the host's fixed verification producer
 * (`verifyConfiguredToolchain`) refuses BEFORE invoking.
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

const IDENTITY = "v22.11.0"

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "tdi01c4-host-"))
	workspaceDir = path.join(root, "workspace")
	fs.mkdirSync(workspaceDir, { recursive: true })
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

function writeShim(dir: string, name: string, identity: string): string {
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, name)
	fs.writeFileSync(
		file,
		`#!/bin/sh\nif [ "$1" = "--version" ]; then printf '%s\\n' '${identity}'; exit 0; fi\nprintf 'ran:%s\\n' '${identity}'\n`,
		{ encoding: "utf8", mode: 0o755 },
	)
	fs.chmodSync(file, 0o755)
	return file
}

function identityOf(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

describe("ACT-CLINEMM-TDI-01-C4 C4-R02 — the REAL VscodeSessionHost configured env must not stay stale after a retarget", () => {
	beforeEach(() => {
		mockClineCoreCreate.mockReset()
		mockClineCoreCreate.mockResolvedValue({ runtimeAddress: undefined })
		mockCreateVscodeExtraTools.mockReset()
		mockCreateVscodeExtraTools.mockResolvedValue([])
	})

	it("C4-R02-HOST: retargeting the lookup makes the REAL host env provider unavailable and the REAL producer refuse before invoking", async () => {
		const base = path.join(root, "hostr02")
		const binDir = path.join(base, "bin")
		fs.mkdirSync(binDir, { recursive: true })
		const targetA = writeShim(path.join(base, "target-a"), "node-real", IDENTITY)
		const targetB = writeShim(path.join(base, "target-b"), "node-real", "unexpected-version")
		const lookup = path.join(binDir, "node")
		fs.symlinkSync(targetA, lookup)

		const selection = {
			configurationRevision: "cfg:tdi01c4-host",
			pathProjection: [binDir],
			required: [{ tool: "node", expectedVersion: IDENTITY, expectedIdentity: identityOf(targetA) }],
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
			config: { cwd: workspaceDir, extraTools: [], sessionId: "tdi01c4-host-session" },
		})

		const extraToolOptions = mockCreateVscodeExtraTools.mock.calls[0]?.[1] as Record<string, unknown> | undefined
		const provider = extraToolOptions?.toolchainExecutionEnvironmentProvider as
			| { resolve: () => { kind: string; provenance?: string; binding?: string } }
			| undefined
		expect(provider, "the REAL host must hand its execution-environment provider to the tool layer").toBeDefined()

		// Step 1 — the initial configured resolution resolves and the REAL host
		// verification executes and records a receipt.
		const initial = provider?.resolve()
		expect(initial?.kind, "step 1 — the REAL host configured env resolves").toBe("resolved")
		expect(initial?.provenance, "step 1 — configured provenance").toBe("configured")
		const verification1 = await host.verifyConfiguredToolchain()
		expect(verification1?.executed, "step 1 — the REAL host verification executed").toBe(true)

		// Step 2 — retarget the LOOKUP while the old referent stays intact.
		fs.rmSync(lookup, { force: true })
		fs.symlinkSync(targetB, lookup)
		expect(fs.existsSync(targetA), "the previous canonical target stays intact").toBe(true)

		// The REAL host configured env must now be UNAVAILABLE, and the REAL
		// production producer must refuse BEFORE invoking.
		const afterRetarget = provider?.resolve()
		expect(
			afterRetarget?.kind,
			"step 2 — the REAL host configured env must NOT stay resolved from stale memoisation after the retarget",
		).toBe("unavailable")
		const verification2 = await host.verifyConfiguredToolchain()
		expect(
			verification2?.executed,
			"step 2 — the REAL host verification producer must refuse BEFORE invoking after the configured binding is refused",
		).toBe(false)
	})
})
