/**
 * ACT-CLINEMM-TDI-01-C1-PRODUCTION-COMPOSITION-AND-EXACT-TOOLCHAIN-IDENTITY-01
 *
 * W1 — NORMATIVE RED WITNESSES on the ADMITTED ENTRY production seams.
 *
 * THE THREE P0s THIS FILE REPRODUCES
 * ----------------------------------
 *  P0.1  The ordinary production composition (`SdkSessionLifecycle
 *        .getOrCreateSharedHost` -> `VscodeSessionHost.create`) never supplies
 *        a trusted toolchain selection, so the live shared host's
 *        `CommandJobManager` has `toolchainBindingProvider === undefined` and
 *        the receiving launch stays ambient. A test-only construction that
 *        passes the option is NOT a witness for this; the witness observes the
 *        REAL shared-host composition.
 *  P0.2  `ToolchainRequirement` holds only a NAME. Resolution checks only
 *        executable existence + uniqueness, memoises ONCE per provider and
 *        never revalidates. Therefore: an EMPTY inventory/projection resolves;
 *        a wrong-identity candidate resolves; and a REMOVED executable keeps
 *        returning the SAME resolved binding token.
 *  P0.3  The fixed host verification route and the ordinary managed route do
 *        not consume a common authoritative binding, so a host PASS receipt
 *        cannot discriminate the managed receiving identity.
 *
 * WHAT IS MEASURED, NEVER ASSIGNED
 * --------------------------------
 * Every observation comes from a real incumbent production seam:
 *   - `createHostToolchainBindingProvider`  (the resolver under test)
 *   - `SdkSessionLifecycle.getOrCreateSharedHost` -> `VscodeSessionHost.create`
 *     (module-boundary spy consistent with the incumbent precedent
 *      `active-command-gauge-...case-b-red-shared-host-lifecycle-sink-omitted`)
 *   - `CommandJobManager.start` under the host's default darwin sandbox mode,
 *     with the REAL `SeatbeltSandboxBackendExperimental` wrapped ONLY to
 *     observe the PREPARED invocation (never the environment itself)
 *   - `createToolchainVerificationProducer` (the fixed host check route)
 *
 * No secret-bearing environment is captured: only presence/absence booleans,
 * a PATH entry count and an identity string a provisioned shim printed.
 */

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import { createHostExecutionEnvironmentProvider } from "../execution-context-binding"
import { createHostToolchainBindingProvider } from "../toolchain-dependency-binding"
import { createHostToolchainReadinessObservationProvider } from "../toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	mintOperatorToolchainVerificationAuthorization,
} from "../toolchain-verification-producer"

const mockCreateSessionHost = vi.hoisted(() => vi.fn())
const capturedHostCreateOptions = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }))

vi.mock("../vscode-session-host", () => ({
	VscodeSessionHost: {
		create: mockCreateSessionHost,
	},
}))

const NOW = 1800000000000
const OWNER = "tdi01c1-owner"
const REV = "cfg:rev-tdi01-c1"

const DECLARED_CONTEXT = {
	environment: "vscodeTerminal",
	packageIdentity: "pkg:tdi01c1",
	configurationRevision: REV,
} as const

/** A requirement as the ENTRY type can express it, plus optional identity. */
type RequirementWithIdentity = { readonly tool: string }

function requirement(tool: string, extra?: Record<string, unknown>): RequirementWithIdentity {
	return { tool, ...(extra ?? {}) } as unknown as RequirementWithIdentity
}

/**
 * ACT-CLINEMM-TDI-01-C2 supersession: the C1 witnesses pinned only the
 * OBSERVABLE VERSION. The C2 contract requires the exact trusted executable
 * identity as well (a version string is not content identity), so these
 * call sites now pin the SHA-256 of the approved executable bytes.
 */
function identityOf(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

let root = ""
let workspaceDir = ""
let provisionedBinDir = ""
let shadowBinDir = ""
let removableBinDir = ""

const PROVISIONED_IDENTITY = "v22.11.0"
const SHADOW_IDENTITY = "v9.9.9"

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

/** Presence booleans over the AMBIENT PATH — never the environment itself. */
function ambientPathShape(): { entryCount: number; hasProvisionedDir: boolean } {
	const raw = process.env.PATH ?? ""
	const entries = raw.split(path.delimiter).filter((e) => e.length > 0)
	return {
		entryCount: entries.length,
		hasProvisionedDir: entries.includes(provisionedBinDir),
	}
}

interface PreparedObservation {
	readonly prepareCalls: number
	readonly preparedPathEntries: readonly string[]
	readonly preparedPathHasProvisionedDir: boolean
	readonly preparedEnv: NodeJS.ProcessEnv | undefined
	readonly startState: string
	readonly startStdout: string
}

/**
 * The tool identity measured by executing the command with the EXACT prepared
 * environment the receiving launch would hand the child.
 */
function lookupInPreparedEnv(preparedEnv: NodeJS.ProcessEnv, command: string): { status: number | null; stdout: string } {
	const result = spawnSync("/bin/sh", ["-c", command], {
		cwd: workspaceDir,
		env: preparedEnv,
		encoding: "utf8",
		timeout: 10_000,
	})
	return { status: result.status, stdout: `${result.stdout ?? ""}`.trim() }
}

/**
 * Drive the ORDINARY admitted managed route (`CommandJobManager.start`) and
 * observe the RECEIVING prepared invocation. `withProjection === undefined`
 * is the missing-wiring / ambient fallback case.
 */
async function observeManagedPrepare(command: string, withProjection?: readonly string[]): Promise<PreparedObservation> {
	const { SeatbeltSandboxBackendExperimental } = await import("@cline/core")
	let prepareCalls = 0
	let preparedPathEntries: string[] = []
	let preparedEnv: NodeJS.ProcessEnv | undefined
	const observingBackend = {
		id: SeatbeltSandboxBackendExperimental.id,
		isAvailable: () => SeatbeltSandboxBackendExperimental.isAvailable(),
		async prepare(input: Parameters<typeof SeatbeltSandboxBackendExperimental.prepare>[0]) {
			prepareCalls += 1
			const prepared = await SeatbeltSandboxBackendExperimental.prepare(input)
			preparedPathEntries = `${prepared.env.PATH ?? ""}`.split(path.delimiter).filter((e) => e.length > 0)
			preparedEnv = prepared.env
			return prepared
		},
	}
	const provider =
		withProjection === undefined
			? undefined
			: createHostToolchainBindingProvider({
					pathProjection: withProjection,
					required: [
						requirement("node", {
							expectedVersion:
								withProjection[0] === shadowBinDir ? SHADOW_IDENTITY : PROVISIONED_IDENTITY,
							expectedIdentity: identityOf(path.join(withProjection[0], "node")),
						}),
					],
				})
	const manager = new CommandJobManager({
		sandboxBackendResolver: async () => observingBackend as never,
		experimentalSandboxWorkspaceRoots: [workspaceDir],
		...(provider !== undefined ? { toolchainBindingProvider: provider } : {}),
	})
	try {
		const start = await manager.start({
			command,
			cwd: workspaceDir,
			waitBudgetMs: 15_000,
			executionDeadlineMs: 15_000,
		})
		return {
			prepareCalls,
			preparedPathEntries,
			preparedPathHasProvisionedDir: preparedPathEntries.includes(fs.realpathSync(provisionedBinDir)),
			preparedEnv,
			startState: start.state,
			startStdout: `${start.stdout ?? ""}`.trim(),
		}
	} finally {
		await manager.dispose()
	}
}

interface HostRouteOutcome {
	readonly executed: boolean
	readonly outcome: string
	readonly recorded: boolean
}

/** Drive the FIXED host verification route against a configured environment. */
async function runHostVerificationRoute(binDir: string): Promise<HostRouteOutcome> {
	const provider = createHostToolchainReadinessObservationProvider({
		ownerId: OWNER,
		resolveConfigurationRevision: () => REV,
		now: () => NOW,
	})
	const executionEnvironment = createHostExecutionEnvironmentProvider({
		provenance: "configured",
		resolveConfiguredEnvironment: () => ({ PATH: binDir }),
	})
	const producer = createToolchainVerificationProducer({
		provider,
		resolveWorkspaceTrust: () => true,
		resolveContext: () => DECLARED_CONTEXT,
		resolveExecutionEnvironment: executionEnvironment,
		now: () => NOW,
	})
	const authorization = mintOperatorToolchainVerificationAuthorization({
		tools: ["node"],
		context: DECLARED_CONTEXT,
		now: NOW,
	})
	const result = await producer.verify(authorization)
	const entry = result.results[0]
	return {
		executed: result.executed,
		outcome: entry?.outcome ?? "NO_ENTRY",
		recorded: entry?.recorded ?? false,
	}
}

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "tdi01c1-witness-"))
	workspaceDir = path.join(root, "workspace")
	fs.mkdirSync(workspaceDir, { recursive: true })
	provisionedBinDir = path.join(root, "provisioned-toolchain", "bin")
	shadowBinDir = path.join(root, "shadow-toolchain", "bin")
	removableBinDir = path.join(root, "removable-toolchain", "bin")
	writeShim(provisionedBinDir, "node", PROVISIONED_IDENTITY)
	writeShim(shadowBinDir, "node", SHADOW_IDENTITY)
	writeShim(removableBinDir, "node", PROVISIONED_IDENTITY)
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

const sharedDir = fs.mkdtempSync(path.join(os.tmpdir(), "tdi01c1-state-"))

interface SharedHostLifecycle {
	/** Placeholder type kept for documentation of the driven seam. */
	readonly seam: "SdkSessionLifecycle.startNewSession"
}

describe("ACT-CLINEMM-TDI-01-C1 R01 — the REAL normal shared-session composition must carry the trusted selection", () => {
	afterEach(() => {
		// The lifecycle seam needs the sandbox spawn path suppressed; the
		// managed-route witnesses AFTER this block require the DEFAULT sandbox
		// mode, so the override is restored (never leaked).
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	})

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		mockCreateSessionHost.mockReset()
		capturedHostCreateOptions.current = null
		mockCreateSessionHost.mockImplementation(async (opts: Record<string, unknown>) => {
			capturedHostCreateOptions.current = opts
			return {
				inner: {},
				commandJobManager: {},
				start: async () => ({ sessionId: "tdi01c1-shared-session" }),
				stop: async () => {},
				dispose: async () => {},
				subscribe: () => () => {},
				readMessages: async () => [],
				updateSessionModel: () => {},
				runtimeAddress: "tdi01c1-runtime",
			} as never
		})
	})

	it("R01-PRECONDITION: the ambient runner PATH does NOT carry the provisioned toolchain", () => {
		const shape = ambientPathShape()
		expect(shape.hasProvisionedDir).toBe(false)
	})

	it("R01: VscodeSessionHost.create receives the host-owned trusted toolchain selection through the LIVE shared host", async () => {
		const selection = {
			pathProjection: [provisionedBinDir],
			required: [
				requirement("node", {
					expectedVersion: PROVISIONED_IDENTITY,
					expectedIdentity: identityOf(path.join(provisionedBinDir, "node")),
				}),
			],
		}
		await driveSharedHostComposition(selection)

		expect(capturedHostCreateOptions.current, "VscodeSessionHost.create must have been called").not.toBeNull()
		const forwarded = capturedHostCreateOptions.current?.trustedToolchainSelection
		expect(
			forwarded,
			"the LIVE shared host composition MUST forward the trusted toolchain selection to VscodeSessionHost.create",
		).toBeDefined()
		expect(forwarded).toEqual(selection)
	})
})

describe("ACT-CLINEMM-TDI-01-C1 R02 — the REAL resolver must fail closed on an empty inventory / empty projection", () => {
	it("R02: an EMPTY required inventory must NOT resolve", () => {
		const provider = createHostToolchainBindingProvider({ pathProjection: [], required: [] })
		const resolution = provider.resolve()
		expect(resolution.kind, "empty inventory + empty projection must be unavailable").toBe("unavailable")
	})

	it("R02b: an EMPTY required inventory with a NON-empty projection must NOT resolve", () => {
		const provider = createHostToolchainBindingProvider({
			pathProjection: [provisionedBinDir],
			required: [],
		})
		const resolution = provider.resolve()
		expect(resolution.kind, "empty inventory must never qualify a binding").toBe("unavailable")
	})

	it("R02-REGRESSION (NOT_REPRODUCED): an empty projection ENTRY is already refused", () => {
		const provider = createHostToolchainBindingProvider({
			pathProjection: [""],
			required: [requirement("node")],
		})
		const resolution = provider.resolve()
		expect(resolution.kind).toBe("unavailable")
	})
})

describe("ACT-CLINEMM-TDI-01-C1 R03 — the REAL resolver must discriminate tool IDENTITY, not just the name", () => {
	it("R03: a candidate with the WRONG version identity must NOT qualify for a pinned requirement", () => {
		// The shadow shim IS an executable named `node`, but its identity is
		// v9.9.9. A name-only requirement cannot tell it apart from v22.11.0.
		const provider = createHostToolchainBindingProvider({
			pathProjection: [shadowBinDir],
			required: [requirement("node", { expectedVersion: PROVISIONED_IDENTITY })],
		})
		const resolution = provider.resolve()
		expect(resolution.kind, "a wrong-identity candidate must not satisfy a pinned tool requirement").toBe("unavailable")
	})
})

describe("ACT-CLINEMM-TDI-01-C1 R04 — the SAME provider must not keep resolving a REMOVED executable", () => {
	it("R04: after the bound executable is removed, subsequent admission must NOT report the stale resolved binding", () => {
		const freshDir = path.join(root, "r04-removable", "bin")
		writeShim(freshDir, "node", PROVISIONED_IDENTITY)
		const provider = createHostToolchainBindingProvider({
			pathProjection: [freshDir],
			required: [
				requirement("node", {
					expectedVersion: PROVISIONED_IDENTITY,
					expectedIdentity: identityOf(path.join(freshDir, "node")),
				}),
			],
		})
		const before = provider.resolve()
		expect(before.kind, "the bound executable exists at first admission").toBe("resolved")

		// Remove the bound executable.
		fs.rmSync(freshDir, { recursive: true, force: true })

		const after = provider.resolve()
		expect(
			after.kind,
			"a REMOVED executable must invalidate the binding — the same provider must not reuse a stale resolved state",
		).toBe("unavailable")
	})

	it("R04-REGRESSION: a NEW provider on the removed directory fails closed with a TYPED reason", () => {
		const freshDir = path.join(root, "r04-recovery", "bin")
		writeShim(freshDir, "node", PROVISIONED_IDENTITY)
		// NOTE: the C1 `writeShim` helper returns void, so the admitted file is
		// named by its path rather than by a return value.
		const admittedIdentity = identityOf(path.join(freshDir, "node"))
		const first = createHostToolchainBindingProvider({
			pathProjection: [freshDir],
			required: [
				requirement("node", {
					expectedVersion: PROVISIONED_IDENTITY,
					expectedIdentity: admittedIdentity,
				}),
			],
		})
		expect(first.resolve().kind).toBe("resolved")
		fs.rmSync(freshDir, { recursive: true, force: true })
		// Explicitly NEW authorized selection — not ambient fallback.
		const second = createHostToolchainBindingProvider({
			pathProjection: [freshDir],
			required: [
				requirement("node", {
					expectedVersion: PROVISIONED_IDENTITY,
					expectedIdentity: admittedIdentity,
				}),
			],
		})
		const recovery = second.resolve()
		expect(recovery.kind).toBe("unavailable")
		if (recovery.kind === "unavailable") {
			// On ENTRY the removed directory produced `tool_missing`. After the
			// bounded repair the canonical projection validation observes the
			// directory itself is gone and reports
			// `toolchain_projection_entry_missing`. Both are correct typed
			// fail-closed refusals; the reason token is reclassified here
			// rather than forced to the predecessor spelling.
			expect(recovery.reason).toMatch(/tool_missing|toolchain_projection_entry_missing/)
		}
	})
})

describe("ACT-CLINEMM-TDI-01-C1 R05 — host verification PASS must not stand in for the managed receiving identity", () => {
	it("R05 PARITY: ONE bound selection drives BOTH the host verification route and the managed receiving identity", async () => {
		const hostRoute = await runHostVerificationRoute(provisionedBinDir)
		expect(hostRoute.executed).toBe(true)
		expect(hostRoute.outcome).toBe("VERIFIED_AVAILABLE")

		// The SAME trusted selection drives the ordinary managed route.
		const managed = await observeManagedPrepare("node --version", [provisionedBinDir])
		expect(managed.prepareCalls).toBeGreaterThan(0)
		expect(managed.preparedPathHasProvisionedDir).toBe(true)

		// The RECEIVING identity, measured by executing with the EXACT prepared
		// environment — not by comparing path strings.
		expect(managed.preparedEnv).toBeDefined()
		const receiving = lookupInPreparedEnv(managed.preparedEnv as NodeJS.ProcessEnv, "node --version")
		expect(receiving.status).toBe(0)
		expect(receiving.stdout).toBe(PROVISIONED_IDENTITY)
	})

	it("R05 NEGATIVE: a DIFFERENT configured identity is NOT parity — no false readiness", async () => {
		// The host route certifies the PROVISIONED toolchain...
		const hostRoute = await runHostVerificationRoute(provisionedBinDir)
		expect(hostRoute.outcome).toBe("VERIFIED_AVAILABLE")

		// ...while the managed route is bound to a DIFFERENT selection. Parity
		// must NOT be inferred from the host receipt alone: the receiving
		// identity is observably different.
		const managed = await observeManagedPrepare("node --version", [shadowBinDir])
		expect(managed.prepareCalls).toBeGreaterThan(0)
		expect(managed.preparedEnv).toBeDefined()
		const receiving = lookupInPreparedEnv(managed.preparedEnv as NodeJS.ProcessEnv, "node --version")
		expect(receiving.stdout).toBe(SHADOW_IDENTITY)
		expect(receiving.stdout).not.toBe(PROVISIONED_IDENTITY)
	})

	it("CAUSAL ABLATION: injecting the selected projection reaches the receiver; missing wiring does not", async () => {
		const withoutWiring = await observeManagedPrepare("node --version", undefined)
		const withWiring = await observeManagedPrepare("node --version", [provisionedBinDir])

		expect(withoutWiring.preparedPathHasProvisionedDir).toBe(false)
		expect(withWiring.preparedPathHasProvisionedDir).toBe(true)
	})
})

describe("ACT-CLINEMM-TDI-01-C1 PATH-PROJECTION SAFETY — each unsafe acceptance is refused", () => {
	it("S01: a projection entry containing the PATH separator is refused", () => {
		const provider = createHostToolchainBindingProvider({
			pathProjection: [`${provisionedBinDir}:${shadowBinDir}`],
			required: [requirement("node")],
		})
		const resolution = provider.resolve()
		expect(resolution.kind).toBe("unavailable")
		if (resolution.kind === "unavailable") {
			expect(resolution.reason).toBe("toolchain_projection_entry_separator")
		}
	})

	it("S02: a RELATIVE projection entry is refused", () => {
		const provider = createHostToolchainBindingProvider({
			pathProjection: ["provisioned-toolchain/bin"],
			required: [requirement("node")],
		})
		const resolution = provider.resolve()
		expect(resolution.kind).toBe("unavailable")
		if (resolution.kind === "unavailable") {
			expect(resolution.reason).toBe("toolchain_projection_entry_not_absolute")
		}
	})

	it("S03: a DUPLICATE (aliased) projection entry is refused, not silently de-duplicated", () => {
		const provider = createHostToolchainBindingProvider({
			pathProjection: [provisionedBinDir, provisionedBinDir],
			required: [requirement("node")],
		})
		const resolution = provider.resolve()
		expect(resolution.kind).toBe("unavailable")
		if (resolution.kind === "unavailable") {
			expect(resolution.reason).toBe("toolchain_projection_entry_duplicate")
		}
	})

	it("S04: a WORLD-WRITABLE projection directory is refused as untrusted", () => {
		const writableDir = path.join(root, "writable-toolchain", "bin")
		writeShim(writableDir, "node", PROVISIONED_IDENTITY)
		fs.chmodSync(writableDir, 0o777)
		try {
			const provider = createHostToolchainBindingProvider({
				pathProjection: [writableDir],
				required: [requirement("node")],
			})
			const resolution = provider.resolve()
			expect(resolution.kind).toBe("unavailable")
			if (resolution.kind === "unavailable") {
				expect(resolution.reason).toBe("toolchain_projection_directory_untrusted")
			}
		} finally {
			fs.chmodSync(writableDir, 0o755)
		}
	})

	it("S05-REGRESSION: a SHADOW installation (same tool in two admitted dirs) is refused as ambiguous", () => {
		const provider = createHostToolchainBindingProvider({
			pathProjection: [provisionedBinDir, shadowBinDir],
			required: [requirement("node")],
		})
		const resolution = provider.resolve()
		expect(resolution.kind).toBe("unavailable")
		if (resolution.kind === "unavailable") {
			expect(resolution.reason).toBe("tool_ambiguous:node")
		}
	})
})

/**
 * P0.1 — THE NORMAL SHARED-SESSION COMPOSITION.
 *
 * `SdkSessionLifecycle.getOrCreateSharedHost()` is the LIVE primary-session
 * host every active task runs on. This witness constructs the REAL lifecycle
 * with a HOST-OWNED trusted toolchain selection and observes what the shared
 * host factory actually hands to `VscodeSessionHost.create`.
 */
async function driveSharedHostComposition(selection: unknown): Promise<void> {
	// biome-ignore lint/suspicious/noExplicitAny: HostProvider is a test seam here
	const { HostProvider } = (await import("@/hosts/host-provider")) as any
	// biome-ignore lint/suspicious/noExplicitAny: StateManager is a test seam here
	const { StateManager: SM } = (await import("@/core/storage/StateManager")) as any
	// biome-ignore lint/suspicious/noExplicitAny: storage ctx is a test seam here
	const { createStorageContext: csc } = (await import("@/shared/storage/storage-context")) as any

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
	await SM.initialize(csc({ clineDir: sharedDir, workspacePath: sharedDir }))

	const { SdkSessionLifecycle } = await import("../sdk-session-lifecycle")
	const lifecycle = new SdkSessionLifecycle({
		mcpHub: { getServers: () => [] } as never,
		requestToolApproval: (async () => ({ approved: true })) as never,
		askQuestion: (async () => "") as never,
		onSessionEvent: () => {},
		onSendComplete: async () => {},
		onSendError: async () => {},
		// THE HOST-OWNED TRUSTED SELECTION. A real production caller must be
		// able to supply this; the shared host must carry it to the receiving
		// launch decision.
		trustedToolchainSelection: selection,
	} as never)

	await lifecycle.startNewSession({} as never)
}
