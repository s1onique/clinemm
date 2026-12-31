/**
 * ACT-CLINEMM-TDI-01-DETERMINISTIC-TOOLCHAIN-INJECTION-AND-EXECUTION-CONTEXT-PARITY-01
 *
 * W1 — NORMATIVE FAILING WITNESS at the REAL RECEIVING BOUNDARY.
 *
 * THE INCIDENT THIS WITNESS REPRODUCES (RCT-01-C2-C1-C6)
 * -----------------------------------------------------
 * A host-executed gate (the fixed toolchain VERIFICATION producer) resolved its
 * configured tool and received a PASS receipt, while the ORDINARY ADMITTED
 * MANAGED CHILD could not resolve the same tool at all.
 *
 * WHAT IS MEASURED (never assigned)
 * --------------------------------
 * Every observation comes from a REAL incumbent production seam:
 *   - the REAL host-owned execution-context provider
 *     (`createHostExecutionEnvironmentProvider`), configured with an explicitly
 *     provisioned toolchain directory;
 *   - the REAL bounded verification producer
 *     (`createToolchainVerificationProducer`), whose fixed check is the
 *     incumbent `execFile(shell:false)` boundary;
 *   - the REAL `CommandJobManager.start` ordinary managed route;
 *   - the REAL macOS Seatbelt backend (`SeatbeltSandboxBackendExperimental`),
 *     wrapped ONLY to OBSERVE the prepared invocation (backend id, canonical
 *     cwd and the REDACTED shape of the child PATH — never the environment);
 *   - the REAL production child process.
 *
 * NO SECRET-BEARING ENVIRONMENT IS CAPTURED: only presence/absence booleans,
 * a PATH entry count and the identity string the child itself printed.
 */

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import { createHostExecutionEnvironmentProvider } from "./execution-context-binding"
import { createHostToolchainBindingProvider } from "./toolchain-dependency-binding"
import { createHostToolchainReadinessObservationProvider } from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	mintOperatorToolchainVerificationAuthorization,
} from "./toolchain-verification-producer"

const NOW = 1800000000000
const OWNER = "tdi01-owner"
const REV = "cfg:rev-tdi01"

const declaredContext = {
	environment: "vscodeTerminal",
	packageIdentity: "pkg:tdi01",
	configurationRevision: REV,
} as const

/** The inert provisioned toolchain: `/bin/sh` shims that report an identity. */
interface Provisioned {
	readonly binDir: string
	readonly identity: string
	readonly shadowIdentity: string
	readonly shadowBinDir: string
}

let root = ""
let provisioned: Provisioned
let workspaceDir = ""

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

/**
 * A script whose shebang is `#!/usr/bin/env node` — the shape of the local
 * Vitest runner and of Dafny's compiled JS output. It resolves `node` through
 * the CHILD's own lookup path, not through the fixed-check route.
 */
function writeEnvNodeDependent(dir: string, name: string): string {
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, name)
	fs.writeFileSync(file, "#!/usr/bin/env node\nconsole.log('dependent-ran')\n", { encoding: "utf8", mode: 0o755 })
	fs.chmodSync(file, 0o755)
	return file
}

/** Presence booleans over the ambient PATH — never the environment itself. */
function ambientPathShape(): { entryCount: number; hasProvisionedDir: boolean } {
	const raw = process.env.PATH ?? ""
	const entries = raw.split(path.delimiter).filter((e) => e.length > 0)
	return {
		entryCount: entries.length,
		hasProvisionedDir: entries.includes(provisioned.binDir),
	}
}

interface FixedCheckOutcome {
	readonly executed: boolean
	readonly outcome: string
	readonly recorded: boolean
	readonly reason: string
}

async function runFixedCheckAgainstProvisionedToolchain(): Promise<FixedCheckOutcome> {
	const provider = createHostToolchainReadinessObservationProvider({
		ownerId: OWNER,
		resolveConfigurationRevision: () => REV,
		now: () => NOW,
	})
	// The TRUSTED PROVISIONED toolchain, declared as a CONFIGURED execution
	// context. This is the host's own trusted selection, not an ambient read.
	const executionEnvironment = createHostExecutionEnvironmentProvider({
		provenance: "configured",
		resolveConfiguredEnvironment: () => ({ PATH: provisioned.binDir }),
	})
	const producer = createToolchainVerificationProducer({
		provider,
		resolveWorkspaceTrust: () => true,
		resolveContext: () => declaredContext,
		resolveExecutionEnvironment: executionEnvironment,
		now: () => NOW,
	})
	const authorization = mintOperatorToolchainVerificationAuthorization({
		tools: ["node"],
		context: declaredContext,
		now: NOW,
	})
	const result = await producer.verify(authorization)
	const entry = result.results[0]
	return {
		executed: result.executed,
		outcome: entry?.outcome ?? "NO_ENTRY",
		recorded: entry?.recorded ?? false,
		reason: entry?.reason ?? "NO_REASON",
	}
}

interface ManagedChildOutcome {
	/** Opaque backend id that actually prepared the invocation. */
	readonly backendId: string
	/** Canonical cwd the backend used. */
	readonly preparedCwd: string
	/** Whether the CHILD's own PATH carries the provisioned toolchain dir. */
	readonly childPathHasProvisionedDir: boolean
	/** The child's PATH entry count (a shape, not a value). */
	readonly childPathEntryCount: number
	/** Whatever the child itself printed (identity or a lookup failure). */
	readonly stdout: string
	readonly exitCode: number | undefined
	readonly state: string
	/**
	 * True when the OS sandbox wrapper itself refused to apply (observed
	 * `sandbox_apply` denial in the child's stderr). When this is true the child
	 * NEVER RAN, so an exit code/non-identity output is NOT evidence of a lookup
	 * failure. Reported separately so the two are never conflated.
	 */
	readonly sandboxWrapperRefused: boolean
	/** The child's stderr (bounded) — used only for the classification above. */
	readonly stderr: string
	/**
	 * The LOOKUP outcome measured by executing the command with the EXACT
	 * prepared environment. This is the receiving-boundary fact the OS wrapper
	 * cannot confound: `envSemantics: "complete"` means the prepared env IS the
	 * whole child env, so this is the child's real lookup path.
	 */
	readonly lookup: { readonly status: number | null; readonly stdout: string }
}

/**
 * Execute the child with the EXACT prepared environment (`envSemantics:
 * "complete"` ⇒ the prepared env IS the whole child env), bypassing the OS
 * sandbox wrapper that this admitted host refuses to apply. Isolates the
 * LOOKUP outcome from the wrapper's own failure.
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
 * Drive the ORDINARY admitted managed route: `CommandJobManager.start` under
 * the host's default (Seatbelt, secure-by-default on darwin) sandbox mode. The
 * production backend is wrapped ONLY to observe the PREPARED invocation.
 */
async function runOrdinaryManagedChild(command: string, withBinding?: readonly string[]): Promise<ManagedChildOutcome> {
	const { SeatbeltSandboxBackendExperimental } = await import("@cline/core")
	let observedBackendId = "unprepared"
	let observedCwd = ""
	let childPathEntries: string[] = []
	let preparedChildEnv: NodeJS.ProcessEnv | undefined
	const observingBackend = {
		id: SeatbeltSandboxBackendExperimental.id,
		isAvailable: () => SeatbeltSandboxBackendExperimental.isAvailable(),
		async prepare(input: Parameters<typeof SeatbeltSandboxBackendExperimental.prepare>[0]) {
			const prepared = await SeatbeltSandboxBackendExperimental.prepare(input)
			observedBackendId = prepared.backendId
			observedCwd = prepared.cwd
			// OBSERVATION ONLY: the prepared invocation's env is the environment
			// the child will actually receive. We read the PATH shape and never
			// retain or print any value.
			childPathEntries = (prepared.env.PATH ?? "").split(path.delimiter).filter((e) => e.length > 0)
			preparedChildEnv = prepared.env
			return prepared
		},
	}
	// ACT-CLINEMM-TDI-01: when a host-owned toolchain projection is supplied, it
	// is the ONLY lookup path the child receives.
	const toolchainBindingProvider =
		withBinding === undefined
			? undefined
			: createHostToolchainBindingProvider({
					pathProjection: withBinding,
					// ACT-CLINEMM-TDI-01-C2 supersession: the C1 witness pinned only
					// the NAME. A qualified configured requirement must now pin the
					// exact trusted executable identity as well.
					required: [
						{
							tool: "node",
							expectedVersion: provisioned.identity,
							expectedIdentity: createHash("sha256")
								.update(fs.readFileSync(path.join(withBinding[0], "node")))
								.digest("hex"),
						},
					],
				})
	const manager = new CommandJobManager({
		sandboxBackendResolver: async () => observingBackend as never,
		experimentalSandboxWorkspaceRoots: [workspaceDir],
		...(toolchainBindingProvider !== undefined ? { toolchainBindingProvider } : {}),
	})
	try {
		const start = await manager.start({
			command,
			cwd: workspaceDir,
			waitBudgetMs: 20_000,
			executionDeadlineMs: 20_000,
		})
		const stderr = `${start.stderr ?? ""}`.trim()
		return {
			backendId: observedBackendId,
			preparedCwd: observedCwd,
			childPathHasProvisionedDir: childPathEntries.includes(fs.realpathSync(provisioned.binDir)),
			childPathEntryCount: childPathEntries.length,
			stdout: `${start.stdout ?? ""}`.trim(),
			exitCode: start.exitCode,
			state: start.state,
			sandboxWrapperRefused: /sandbox_apply|Operation not permitted/.test(stderr),
			stderr,
			// When the backend prepared no environment (prelaunch refusal) there
			// is no child env to measure: report an absent lookup, never a value.
			lookup:
				preparedChildEnv !== undefined ? lookupInPreparedEnv(preparedChildEnv, command) : { status: null, stdout: "" },
		}
	} finally {
		await manager.dispose()
	}
}

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "tdi01-witness-"))
	workspaceDir = path.join(root, "workspace")
	fs.mkdirSync(workspaceDir, { recursive: true })
	const binDir = path.join(root, "provisioned-toolchain", "bin")
	const shadowBinDir = path.join(root, "shadow-toolchain", "bin")
	provisioned = {
		binDir,
		identity: "v22.11.0",
		shadowIdentity: "v9.9.9",
		shadowBinDir,
	}
	writeShim(binDir, "node", provisioned.identity)
	writeShim(shadowBinDir, "node", provisioned.shadowIdentity)
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

describe("ACT-CLINEMM-TDI-01 W1: the host gate resolves the configured tool while the ordinary managed child cannot", () => {
	it("ambient precondition: the admitted runner PATH is REDUCED and does not carry the provisioned toolchain", () => {
		const shape = ambientPathShape()
		expect(shape.hasProvisionedDir).toBe(false)
	})

	it("RED 1: the FIXED host check resolves `node` from the provisioned toolchain and records a positive", async () => {
		const outcome = await runFixedCheckAgainstProvisionedToolchain()
		expect(outcome.executed).toBe(true)
		expect(outcome.outcome).toBe("VERIFIED_AVAILABLE")
		expect(outcome.recorded).toBe(true)
	})

	it("RED 2: the ORDINARY managed child receives the backend parent-env view and CANNOT resolve the same tool", async () => {
		const outcome = await runOrdinaryManagedChild("node --version")
		expect(outcome.backendId.length).toBeGreaterThan(0)
		expect(outcome.preparedCwd).toBe(fs.realpathSync(workspaceDir))
		// The RECEIVING-BOUNDARY DEFECT: the prepared invocation's PATH is the
		// backend's own parent-env view, so the provisioned toolchain the host
		// gate resolved is absent from the child's lookup path.
		expect(outcome.childPathHasProvisionedDir).toBe(false)
		// CLASSIFICATION: this admitted host refuses to apply the OS sandbox
		// wrapper (`sandbox_apply: Operation not permitted`), so the wrapped child
		// never ran. A non-zero exit code is therefore NOT evidence of a lookup
		// failure — reported separately, never conflated.
		if (outcome.sandboxWrapperRefused) {
			expect(outcome.stdout).toBe("")
		} else {
			expect(outcome.stdout).not.toContain(provisioned.identity)
			expect(outcome.exitCode).not.toBe(0)
		}
		// DECISIVE LOOKUP MEASUREMENT: with the EXACT prepared environment the
		// executor would hand the child (`envSemantics: "complete"`), the child
		// cannot resolve the tool the host gate just certified.
		expect(outcome.lookup.stdout).not.toContain(provisioned.identity)
		expect(outcome.lookup.status).not.toBe(0)
	})

	it("RED 3: a DESCENDANT lookup (an `#!/usr/bin/env node` dependent) also fails in the ordinary managed child", async () => {
		const dependent = writeEnvNodeDependent(workspaceDir, "dependent-runner")
		const outcome = await runOrdinaryManagedChild(dependent)
		expect(outcome.childPathHasProvisionedDir).toBe(false)
		// The dependent's `#!/usr/bin/env node` shebang resolves through the
		// child's own lookup path; the provisioned `node` is unreachable there, so
		// the dependent never reaches the provisioned node shim.
		expect(outcome.lookup.stdout).not.toContain(provisioned.identity)
	})
})

describe("ACT-CLINEMM-TDI-01 W2: the host-owned toolchain binding delivers the resolved toolchain to the child", () => {
	it("GREEN 1: with the binding, the ordinary managed child resolves `node` to the SAME provisioned identity the host gate verified", async () => {
		const gated = await runFixedCheckAgainstProvisionedToolchain()
		expect(gated.outcome).toBe("VERIFIED_AVAILABLE")
		const outcome = await runOrdinaryManagedChild("node --version", [provisioned.binDir])
		expect(outcome.backendId.length).toBeGreaterThan(0)
		// The child's lookup path IS the host-admitted projection, and it resolves
		// the very identity the fixed host check certified.
		expect(outcome.childPathHasProvisionedDir).toBe(true)
		expect(outcome.lookup.stdout).toBe(provisioned.identity)
		expect(outcome.lookup.status).toBe(0)
	})

	it("GREEN 2: a descendant `#!/usr/bin/env node` lookup resolves through the projection", async () => {
		const dependent = writeEnvNodeDependent(workspaceDir, "dependent-runner")
		const outcome = await runOrdinaryManagedChild(dependent, [provisioned.binDir])
		expect(outcome.childPathHasProvisionedDir).toBe(true)
		// The dependent's `#!/usr/bin/env node` shebang resolves through the
		// child's own lookup path. The provisioned `node` shim is reached — it
		// reports its own identity — which is exactly the descendant lookup the
		// RED 3 case could not perform.
		expect(outcome.lookup.stdout).toContain(provisioned.identity)
	})

	it("GREEN 3: a SHADOW installation is not reachable — the projection excludes it", async () => {
		const outcome = await runOrdinaryManagedChild("node --version", [provisioned.binDir])
		expect(outcome.lookup.stdout).toBe(provisioned.identity)
		expect(outcome.lookup.stdout).not.toBe(provisioned.shadowIdentity)
	})

	it("REFUSAL: an unresolvable configured toolchain refuses prelaunch with NO spawn and NO ambient fallback", async () => {
		const { SeatbeltSandboxBackendExperimental } = await import("@cline/core")
		let prepareCalls = 0
		const countingBackend = {
			id: SeatbeltSandboxBackendExperimental.id,
			isAvailable: () => SeatbeltSandboxBackendExperimental.isAvailable(),
			async prepare(input: Parameters<typeof SeatbeltSandboxBackendExperimental.prepare>[0]) {
				prepareCalls += 1
				return SeatbeltSandboxBackendExperimental.prepare(input)
			},
		}
		// `missing` tool: the projection admits no directory holding it.
		const binding = createHostToolchainBindingProvider({
			pathProjection: [provisioned.shadowBinDir],
			required: [{ tool: "definitely-not-a-tool" }],
		})
		expect(binding.resolve().kind).toBe("unavailable")
		const manager = new CommandJobManager({
			sandboxBackendResolver: async () => countingBackend as never,
			experimentalSandboxWorkspaceRoots: [workspaceDir],
			toolchainBindingProvider: binding,
		})
		try {
			const start = await manager.start({
				command: "node --version",
				cwd: workspaceDir,
				waitBudgetMs: 10_000,
				executionDeadlineMs: 10_000,
			})
			// Prelaunch refusal: nothing was prepared and nothing was spawned.
			expect(prepareCalls).toBe(0)
			expect(`${start.stdout ?? ""}`).not.toContain(provisioned.shadowIdentity)
			expect(start.state).not.toBe("running")
		} finally {
			await manager.dispose()
		}
	})
})
