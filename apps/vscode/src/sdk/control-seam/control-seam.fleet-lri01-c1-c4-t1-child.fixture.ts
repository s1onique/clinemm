/**
 * ACT-CLINEMM-LRI-01-C1-C6 (T1) — ABNORMAL TRANSPORT HANDLE-LIFETIME ORACLE
 * over the ACTUAL FLEET PRODUCTION COMPOSITION.
 *
 * A DISPOSABLE CHILD witness (not a `*.test.ts`). It is spawned by the T1
 * oracle under the repository's Bun test runtime and under the locally
 * available extension-host runtime (Electron run as Node).
 *
 * The C1-C5 child drove a bare `ControlSeamServer` whose bind pathname WAS
 * the published discovery pathname, so substituting the discovery tree took
 * the abnormal branch (`settleListenerWithoutPathnameUnlink`) and left the
 * runtime listener handle live. This child drives the REAL fleet production
 * creation/disposal (`startControlSeamFleetEndpoint`) instead:
 *
 *   B (bind)        the private transport bind pathname, in its OWN namespace
 *   P (publication) `<discoveryRoot>/x-<h24>/s.sock`, a validated ALIAS to B
 *
 * It then substitutes the DISCOVERY tree deterministically (as in O2) and
 * measures whether the runtime's TRANSPORT OWNERSHIP was settled through the
 * SUPPORTED close:
 *
 *   - the runtime listener state after a PUBLIC disposal (`listening`),
 *   - the runtime handle and its descriptor reference after disposal,
 *   - the native descriptor state (fstat on the retired number),
 *   - the runtime's own `close` event for that listener,
 *   - a live ACCEPTED client connection settling across the disposal,
 *   - deterministic descriptor REUSE, then event-loop work, an independent new
 *     listener and its normal shutdown,
 *   - the disposal DIAGNOSTICS actually emitted by the production,
 *   - repeated start/dispose cycles,
 *   - the controlled-negative legacy branches (unreachable handle, failing
 *     close), recorded as the production's OWN diagnostics,
 *   - the external discovery-tree sentinel bytes BEFORE and AFTER natural exit.
 *
 * The child NEVER calls `process.exit()` on the success path: it exits
 * NATURALLY so the runtime performs its own handle teardown.
 *
 * REAL_PROC / REAL_TRANSPORT / REAL_PRODUCTION_SEAM — a real disposable child,
 * a real AF_UNIX listener bound by the production fleet endpoint, and the real
 * production creation/disposal path.
 * SYNTHETIC_REAL — disposable private roots, synthetic sentinels and
 * test-controlled negatives.
 */

import {
	chmodSync,
	closeSync,
	existsSync,
	fstatSync,
	lstatSync,
	mkdirSync,
	openSync,
	readFileSync,
	readlinkSync,
	readSync,
	realpathSync,
	renameSync,
	symlinkSync,
	unlinkSync,
	writeFileSync,
	writeSync,
} from "node:fs"
import { createConnection, createServer, Server } from "node:net"
import { join } from "node:path"

import { Logger } from "@shared/services/Logger"

import type { ControlSeamAuthority } from "./control-seam-authority"
import { startControlSeamFleetEndpoint } from "./control-seam-fleet-endpoint"
import {
	CONTROL_SEAM_FLEET_BIND_FILE_NAME,
	controlSeamFleetIncarnationDirName,
	resolveControlSeamFleetInstanceDir,
} from "./control-seam-fleet-paths"
import { ControlSeamServer } from "./control-seam-server"

const reportPath = process.env.LRI01C1C4_T1_REPORT
const root = process.env.LRI01C1C4_T1_ROOT
const externalRoot = process.env.LRI01C1C4_T1_EXTERNAL

if (!reportPath || !root || !externalRoot) {
	process.exit(2)
}

/**
 * ACT-CLINEMM-LRI-01-C1-C7: the TRANSPORT ROOT LAYOUT under qualification.
 *
 *   "direct" — the configured transport root IS a private directory the fixture
 *              creates directly (the C1-C6 layout, conserved).
 *   "bridge" — the configured transport root is reached through an
 *              INTERMEDIATE SYMLINK BRIDGE inside the mutable discovery root
 *              (`<discovery>/bridge/b`, bridge -> stable external tree), so the
 *              configured spelling traverses the discovery namespace while its
 *              canonical target is an independent stable tree.
 *
 * With "bridge" the DISCOVERY ROOT ITSELF is substituted (deterministic
 * replacement, as in O2): the bridge is re-pointed at a FOREIGN tree carrying a
 * same-named sentinel at the redirected derived bind pathname. The admitted
 * canonical transport identity must survive that substitution untouched.
 */
const LAYOUT: "direct" | "bridge" = process.env.LRI01C1C4_T1_LAYOUT === "bridge" ? "bridge" : "direct"

/**
 * The real production listener instances are captured through the runtime's
 * OWN `net.Server.prototype.listen` so the oracle observes the ACTUAL listener
 * the fleet endpoint created — never a synthetic server and never a
 * production-only test hook.
 */
const capturedListeners: Server[] = []
const netServerPrototype = Server.prototype as unknown as { listen: (...args: unknown[]) => unknown }
const originalListen = netServerPrototype.listen
netServerPrototype.listen = function (this: Server, ...args: unknown[]): unknown {
	capturedListeners.push(this)
	return originalListen.apply(this, args)
}

/** Small bounded cycle count: enough to expose retained-resource accumulation. */
const CYCLES = 3

interface CycleReport {
	index: number
	started: boolean
	reachableBeforeDispose: string
	bindPath?: string
	publishedPath?: string
	layout: "direct" | "bridge"
	transport?: Record<string, unknown>
	before: {
		listening: boolean | null
		handlePresent: boolean
		fd: number | null
		descriptorState: string | null
		activeHandles: string[] | null
	}
	after: {
		externalSentinelPreserved: boolean
		externalSentinelPath?: string
		movedPathnameConnect: string
		listening: boolean | null
		handlePresent: boolean
		handleFd: number | null
		descriptorState: string | null
		closeEventObserved: boolean
		acceptedClientClosed: boolean
		disposalDiagnostics: string[]
		activeHandles: string[] | null
	}
	reuse?: Record<string, unknown>
}

interface Report {
	runtime: Record<string, unknown>
	cycles: CycleReport[]
	steps: { readonly step: string; readonly [key: string]: unknown }[]
	uncaught: string[]
	unhandled: string[]
}

const report: Report = {
	runtime: {
		execPath: process.execPath,
		platform: process.platform,
		arch: process.arch,
		node: process.versions.node,
		bun: (process.versions as Record<string, string | undefined>).bun ?? null,
		electron: (process.versions as Record<string, string | undefined>).electron ?? null,
	},
	cycles: [],
	steps: [],
	uncaught: [],
	unhandled: [],
}

/**
 * The production diagnostics ACTUALLY emitted, captured by patching the
 * incumbent `Logger` the production module imports, so the observed text is
 * the production's own and never a locally invented string.
 */
const diagnostics: string[] = []
const loggerTarget = Logger as unknown as {
	warn: (message: string, ...args: unknown[]) => void
	log: (message: string, ...args: unknown[]) => void
	error: (message: string, ...args: unknown[]) => void
}
for (const level of ["warn", "log", "error"] as const) {
	const original = loggerTarget[level].bind(Logger)
	loggerTarget[level] = (message: string, ...args: unknown[]): void => {
		diagnostics.push(`${level}: ${String(message)}`)
		original(message, ...args)
	}
}

function flush(): void {
	try {
		writeFileSync(reportPath as string, JSON.stringify(report), "utf8")
	} catch {
		// The report is evidence; a failed write must not mask the probe.
	}
}

function record(step: string, data: Record<string, unknown> = {}): void {
	report.steps.push({ step, ...data })
	flush()
}

process.on("uncaughtException", (error) => {
	report.uncaught.push(String((error as Error)?.stack ?? error))
	flush()
	process.exit(3)
})
process.on("unhandledRejection", (reason) => {
	report.unhandled.push(String((reason as Error)?.stack ?? reason))
})

function makeAuthority(): ControlSeamAuthority {
	return {
		readActiveSessionId: () => "sess-t1",
		readActiveTaskId: () => "task-t1",
		readIsRunning: () => true,
		readQueuedPromptCount: () => 0,
		readRuntimeSnapshot: () => ({ status: "running", runId: "run-t1" }),
		readPublishedTaskState: () => undefined,
		readCurrentEpoch: () => 3,
		readCurrentTurnPhase: () => "streaming",
		readModelProfiles: () => [],
		readModelIdentity: () => ({ effectiveModelId: "model-t1" }),
		readWorkspaceRoot: async () => "/tmp/lri01c1c4-t1-workspace",
		startAct: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		sendFeedback: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		cancelRun: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
	}
}

/** A real connect attempt against a disposable AF_UNIX pathname. */
function tryConnect(socketPath: string, timeoutMs = 700): Promise<string> {
	return new Promise((resolve) => {
		const socket = createConnection(socketPath)
		const timer = setTimeout(() => {
			socket.destroy()
			resolve("TIMEOUT")
		}, timeoutMs)
		socket.once("connect", () => {
			clearTimeout(timer)
			socket.destroy()
			resolve("CONNECTED")
		})
		socket.once("error", (error) => {
			clearTimeout(timer)
			resolve(`ERR:${(error as NodeJS.ErrnoException).code ?? "unknown"}`)
		})
	})
}

/** The native state of a numeric descriptor: open or errno. */
function descriptorState(fd: number): string {
	try {
		fstatSync(fd)
		return "OPEN"
	} catch (error) {
		return `ERR:${(error as NodeJS.ErrnoException).code ?? "unknown"}`
	}
}

interface RuntimeHandleView {
	readonly present: boolean
	readonly fd: number | undefined
}

function runtimeHandleOf(server: Server | undefined): RuntimeHandleView {
	const handle = (server as unknown as { _handle?: { fd?: unknown } } | undefined)?._handle
	return {
		present: handle !== undefined && handle !== null,
		fd: typeof handle?.fd === "number" ? handle.fd : undefined,
	}
}

/** The names of the process's live handles, when the runtime exposes them. */
/** Connect to a fresh socket, send one line and read the echo back. */
function echoOnce(socketPath: string, payload: string, timeoutMs = 1_500): Promise<string> {
	return new Promise((resolve) => {
		const socket = createConnection(socketPath)
		let buffer = ""
		const timer = setTimeout(() => {
			socket.destroy()
			resolve("TIMEOUT")
		}, timeoutMs)
		socket.once("connect", () => {
			socket.write(payload)
		})
		socket.on("data", (chunk) => {
			buffer += chunk.toString("utf8")
			if (buffer.includes("\n")) {
				clearTimeout(timer)
				socket.destroy()
				resolve(`ECHO:${buffer.trim()}`)
			}
		})
		socket.once("error", (error) => {
			clearTimeout(timer)
			resolve(`ERR:${(error as NodeJS.ErrnoException).code ?? "unknown"}`)
		})
	})
}

interface LiveClient {
	readonly closed: () => boolean
	readonly destroy: () => void
}

/** Hold a REAL accepted connection open across the disposal. */
function holdClient(socketPath: string, timeoutMs = 1_500): Promise<LiveClient> {
	return new Promise((resolve, reject) => {
		const socket = createConnection(socketPath)
		let closed = false
		const timer = setTimeout(() => {
			socket.destroy()
			reject(new Error("the accepted client connection did not establish in time"))
		}, timeoutMs)
		socket.once("connect", () => {
			clearTimeout(timer)
			socket.on("error", () => {
				closed = true
			})
			socket.once("close", () => {
				closed = true
			})
			resolve({
				closed: () => closed,
				destroy: () => socket.destroy(),
			})
		})
		socket.once("error", (error) => {
			clearTimeout(timer)
			reject(error)
		})
	})
}

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms))
}

/** One deterministic descriptor-reuse probe in the still-running child. */
function reuseProbe(fdBefore: number | undefined, tag: string): Record<string, unknown> {
	if (fdBefore === undefined) {
		return { attempts: 0, reused: false, reusedFd: null, note: "no descriptor was reachable before disposal" }
	}
	let reusedFd: number | undefined
	let attempts = 0
	const extraFds: number[] = []
	const sentinelPath = join(root as string, `fd-reuse-sentinel-${tag}.bin`)
	for (let index = 0; index < 512; index++) {
		attempts++
		const fd = openSync(sentinelPath, "w+", 0o600)
		if (fd === fdBefore) {
			reusedFd = fd
			break
		}
		extraFds.push(fd)
		if (extraFds.length > 16) {
			const spare = extraFds.shift()
			if (spare !== undefined) {
				try {
					closeSync(spare)
				} catch {
					// A spare descriptor that is already closed is fine.
				}
			}
		}
	}
	const payload = `replacement-sentinel-payload-c1c5-${tag}`
	if (reusedFd !== undefined) {
		const bytes = Buffer.from(payload, "utf8")
		writeSync(reusedFd, bytes, 0, bytes.length, 0)
	}
	for (const spare of extraFds) {
		try {
			closeSync(spare)
		} catch {
			// Already closed.
		}
	}
	return {
		attempts,
		reused: reusedFd !== undefined,
		reusedFd: reusedFd ?? null,
		sentinelPath,
		payload,
	}
}

async function runCycle(index: number): Promise<void> {
	const tag = `cycle${index}`
	const bridge = LAYOUT === "bridge"
	// ACT-CLINEMM-LRI-01-C1-C7: with the BRIDGE layout the DISCOVERY ROOT is a
	// mutable subtree of the fixture root (so the report survives the root's
	// deterministic substitution) and the configured transport root is reached
	// THROUGH an intermediate symlink bridge inside it.
	const discoveryRoot = bridge ? join(root as string, "discovery") : (root as string)
	if (bridge) {
		try {
			mkdirSync(discoveryRoot, { mode: 0o700 })
		} catch {
			// Already created by an earlier cycle's deterministic restore.
		}
		chmodSync(discoveryRoot, 0o700)
	}
	// The TRANSPORT namespace is ALWAYS a separate private tree (never nested
	// inside the discovery root, which the production refuses).
	let physicalTransportRoot: string
	if (bridge) {
		// The STABLE external physical tree: the canonical target of the bridge.
		// The name is kept SHORT so the CANONICAL transport spellings derived
		// from it — the ones the production actually binds, not the shorter raw
		// configured spelling — stay inside the incumbent 100-byte AF_UNIX
		// path budget.
		const physicalTree = join(externalRoot as string, `bp${index}`)
		mkdirSync(physicalTree, { recursive: true, mode: 0o700 })
		chmodSync(physicalTree, 0o700)
		physicalTransportRoot = join(physicalTree, "b")
		mkdirSync(physicalTransportRoot, { mode: 0o700 })
		chmodSync(physicalTransportRoot, 0o700)
		const bridgeLink = join(discoveryRoot, "bridge")
		try {
			unlinkSync(bridgeLink)
		} catch {
			// No previous bridge in this discovery root.
		}
		// The INTERMEDIATE SYMLINK BRIDGE: the configured transport spelling
		// traverses the mutable discovery namespace.
		symlinkSync(physicalTree, bridgeLink)
	} else {
		physicalTransportRoot = join(externalRoot as string, `transport-${tag}`)
		mkdirSync(physicalTransportRoot, { mode: 0o700 })
		chmodSync(physicalTransportRoot, 0o700)
	}
	const configuredTransportRoot = bridge ? join(discoveryRoot, "bridge", "b") : (physicalTransportRoot as string)
	const env: NodeJS.ProcessEnv = {
		...process.env,
		CLINEMM_CONTROL_SEAM_FLEET_TRANSPORT_ROOT: configuredTransportRoot,
	}
	const externalDir = join(externalRoot as string, tag)
	mkdirSync(externalDir, { recursive: true, mode: 0o700 })
	chmodSync(externalDir, 0o700)
	let externalSentinel = join(externalDir, "s.sock")
	writeFileSync(externalSentinel, "external-socket-pathname-sentinel-c1c6\n", { mode: 0o600 })
	let externalBytes = readFileSync(externalSentinel)

	capturedListeners.length = 0
	const handle = await startControlSeamFleetEndpoint({
		authority: makeAuthority(),
		extensionVersion: "9.9.9-c1c6-t1",
		platform: process.platform,
		root: discoveryRoot,
		env,
		forceActivation: { enabled: true, source: "dogfood-default", root: discoveryRoot },
	})
	if (!handle) {
		report.cycles.push({
			index,
			started: false,
			reachableBeforeDispose: "NOT_STARTED",
			layout: LAYOUT,
			before: { listening: null, handlePresent: false, fd: null, descriptorState: null, activeHandles: null },
			after: {
				externalSentinelPreserved: existsSync(externalSentinel),
				externalSentinelPath: externalSentinel,
				movedPathnameConnect: "NOT_MEASURED",
				listening: null,
				handlePresent: false,
				handleFd: null,
				descriptorState: null,
				closeEventObserved: false,
				acceptedClientClosed: false,
				disposalDiagnostics: [],
				activeHandles: null,
			},
		})
		flush()
		return
	}

	// The ACTUAL runtime listener this production endpoint created.
	const netServer = capturedListeners[capturedListeners.length - 1]
	const derivedDir = resolveControlSeamFleetInstanceDir(discoveryRoot, handle.instanceId)
	const aliasObservation = (() => {
		try {
			const entry = lstatSync(handle.socketPath)
			return { isSymbolicLink: entry.isSymbolicLink(), readlink: readlinkSync(handle.socketPath) }
		} catch {
			return { isSymbolicLink: false, readlink: null }
		}
	})()

	// A REACHABLE public route is established before anything is substituted.
	const reachableBeforeDispose = await tryConnect(handle.socketPath)
	// A REAL accepted connection is held open across the disposal.
	const client = await holdClient(handle.socketPath)

	let closeEventObserved = false
	netServer?.once("close", () => {
		closeEventObserved = true
	})
	const handleBefore = runtimeHandleOf(netServer)
	const fdBefore = handleBefore.fd
	const before = {
		listening: netServer?.listening ?? null,
		handlePresent: handleBefore.present,
		fd: fdBefore ?? null,
		descriptorState: fdBefore !== undefined ? descriptorState(fdBefore) : null,
		activeHandles: activeHandleSummary(),
	}

	// DETERMINISTIC SUBSTITUTION of the DISCOVERY tree (as in O2).
	let movedDir: string
	if (bridge) {
		// The DISCOVERY ROOT ITSELF is replaced: the bridge inside it is
		// re-pointed at a FOREIGN tree which carries a same-named sentinel at
		// the REDIRECTED derived bind pathname. The stable physical transport
		// tree is untouched; only the mutable discovery namespace changes.
		const parkedRoot = join(externalRoot as string, `parked-discovery-${tag}`)
		renameSync(discoveryRoot, parkedRoot)
		mkdirSync(discoveryRoot, { mode: 0o700 })
		chmodSync(discoveryRoot, 0o700)
		const foreignTree = join(externalRoot as string, `foreign-tree-${tag}`)
		mkdirSync(foreignTree, { recursive: true, mode: 0o700 })
		chmodSync(foreignTree, 0o700)
		symlinkSync(foreignTree, join(discoveryRoot, "bridge"))
		const foreignBase = join(foreignTree, "b")
		mkdirSync(foreignBase, { mode: 0o700 })
		chmodSync(foreignBase, 0o700)
		const foreignInstanceDir = join(foreignBase, controlSeamFleetIncarnationDirName(handle.instanceId))
		mkdirSync(foreignInstanceDir, { mode: 0o700 })
		chmodSync(foreignInstanceDir, 0o700)
		externalSentinel = join(foreignInstanceDir, CONTROL_SEAM_FLEET_BIND_FILE_NAME)
		writeFileSync(externalSentinel, "foreign-bridge-redirect-sentinel-c1c7\n", { mode: 0o600 })
		externalBytes = readFileSync(externalSentinel)
		movedDir = parkedRoot
	} else {
		// The derived incarnation directory is moved inside the fixture and the
		// derived path becomes a symlink to the external tree, which carries a
		// regular file at the published socket name.
		movedDir = join(root as string, `moved-incarnation-${tag}`)
		renameSync(derivedDir, movedDir)
		symlinkSync(externalDir, derivedDir)
	}

	diagnostics.length = 0
	await handle.dispose()
	const disposalDiagnostics = [...diagnostics]

	// Let the event loop observe whatever the disposal left behind.
	await delay(80)
	const acceptedClientClosed = client.closed()
	client.destroy()

	const afterHandle = runtimeHandleOf(netServer)
	// ACT-CLINEMM-LRI-01-C1-C7: the ADMITTED CANONICAL transport identity is the
	// only identity the runtime may bind and the only namespace its owned
	// lifecycle may address. It is derived here from the stable physical tree,
	// never from the configured spelling.
	const admittedCanonicalTransportRoot = realpathSync(physicalTransportRoot)
	report.cycles.push({
		index,
		started: true,
		reachableBeforeDispose,
		bindPath: handle.bindPath,
		publishedPath: handle.socketPath,
		layout: LAYOUT,
		transport: {
			bindPathBytes: Buffer.byteLength(handle.bindPath, "utf8"),
			publishedPathBytes: Buffer.byteLength(handle.socketPath, "utf8"),
			bindDiffersFromPublished: handle.bindPath !== handle.socketPath,
			publishedIsAlias: aliasObservation.isSymbolicLink,
			publishedAliasTargetMatchesBind: aliasObservation.readlink === handle.bindPath,
			configuredTransportRoot,
			admittedCanonicalTransportRoot,
			bindInsideTransportRoot: handle.bindPath.startsWith(`${admittedCanonicalTransportRoot}/`),
			bindPathTraversesDiscoveryRoot: handle.bindPath.startsWith(`${discoveryRoot}/`),
			publishedAliasTargetIsCanonical: aliasObservation.readlink?.startsWith(`${admittedCanonicalTransportRoot}/`) ?? false,
			bindPathCleanedAfterDispose: !existsSync(handle.bindPath),
		},
		before,
		after: {
			externalSentinelPreserved: existsSync(externalSentinel) && readFileSync(externalSentinel).equals(externalBytes),
			externalSentinelPath: externalSentinel,
			movedPathnameConnect: await tryConnect(join(movedDir, "s.sock")),
			listening: netServer?.listening ?? null,
			handlePresent: afterHandle.present,
			handleFd: afterHandle.fd ?? null,
			descriptorState: fdBefore !== undefined ? descriptorState(fdBefore) : null,
			closeEventObserved,
			acceptedClientClosed,
			disposalDiagnostics,
			activeHandles: activeHandleSummary(),
		},
	})
	flush()
	await finishCycle(index, fdBefore, movedDir, tag)
}

/**
 * Cycle 0 only: deterministic descriptor REUSE in the SAME still-running
 * child, then event-loop work and an independent NEW listener with its own
 * normal shutdown.
 */
async function finishCycle(index: number, fdBefore: number | undefined, movedDir: string, tag: string): Promise<void> {
	if (index !== 0) {
		return
	}
	const reuse = reuseProbe(fdBefore, tag)
	const cycle = report.cycles[report.cycles.length - 1]
	if (cycle !== undefined) {
		cycle.reuse = reuse
		flush()
	}
	const reusedFd = typeof reuse.reusedFd === "number" ? reuse.reusedFd : undefined
	await delay(60)
	const independentPath = join(movedDir, "independent.sock")
	let independentError: string | null = null
	const independent = createServer((socket) => {
		socket.on("error", () => {})
		socket.on("data", (chunk) => {
			socket.write(chunk.toString("utf8"))
		})
	})
	independent.on("error", (error) => {
		independentError = (error as NodeJS.ErrnoException).code ?? String(error)
	})
	let independentListening = false
	try {
		await new Promise<void>((resolve) => independent.listen(independentPath, () => resolve()))
		independentListening = true
	} catch (error) {
		independentError = (error as NodeJS.ErrnoException).code ?? String(error)
	}
	const echo = independentListening ? await echoOnce(independentPath, "independent-ping\n") : "NOT_LISTENING"
	await new Promise<void>((resolve) => independent.close(() => resolve()))

	const sentinelPath = typeof reuse.sentinelPath === "string" ? reuse.sentinelPath : undefined
	const expected = typeof reuse.payload === "string" ? reuse.payload : ""
	const replacementFileContent = sentinelPath !== undefined ? readFileSync(sentinelPath, "utf8") : null
	const replacementDescriptorState = reusedFd !== undefined ? descriptorState(reusedFd) : null
	let rereadThroughFd = ""
	if (reusedFd !== undefined) {
		try {
			const raw = Buffer.alloc(expected.length)
			readSync(reusedFd, raw, 0, raw.length, 0)
			rereadThroughFd = raw.toString("utf8")
		} catch (error) {
			rereadThroughFd = `ERR:${(error as NodeJS.ErrnoException).code ?? "unknown"}`
		}
	}
	record("replacement-and-independent", {
		replacementExpected: expected,
		replacementFileContent,
		replacementDescriptorState,
		rereadThroughFd,
		independentListening,
		independentError,
		echo,
		activeHandles: activeHandleSummary(),
		uncaught: report.uncaught,
		unhandled: report.unhandled,
	})

	if (reusedFd !== undefined) {
		try {
			closeSync(reusedFd)
		} catch {
			// A descriptor the runtime closed underneath us is itself a finding.
		}
	}
	record("reuse-final-descriptor-state", {
		retiredDescriptorState: fdBefore !== undefined ? descriptorState(fdBefore) : null,
	})
}

/**
 * A CONTROLLED NEGATIVE: the production's OWN diagnostics for an unreachable
 * handle and for a failing close are captured verbatim. These are
 * test-controlled truthfulness fixtures for the LEGACY single-namespace
 * abnormal branch — the fleet path no longer takes it — and are NOT native
 * lifecycle witnesses.
 */
function controlledNegatives(): void {
	const server = new ControlSeamServer({
		authority: makeAuthority(),
		extensionVersion: "9.9.9-c1c6-t1",
		platform: process.platform,
		dirPath: join(root as string, "negative-dir"),
		socketPath: join(root as string, "negative-dir", "n.sock"),
		tokenPath: join(root as string, "negative-dir", "token"),
		forceEnabled: true,
		forceMutationEnabled: false,
		env: {},
		instanceId: "t1-negative",
	})
	const settle = (
		server as unknown as { settleListenerWithoutPathnameUnlink(s: unknown): void }
	).settleListenerWithoutPathnameUnlink.bind(server)

	// (1) No `_handle` at all (never listened): no descriptor is reachable.
	diagnostics.length = 0
	settle({ unref: () => {} })
	const noDescriptorDiagnostics = [...diagnostics]

	// (2) A `_handle` whose numeric descriptor is NOT open: the close fails.
	// A genuinely CLOSED, in-range descriptor number is used: a negative
	// number is rejected by the runtime's own argument validation
	// (ERR_OUT_OF_RANGE) before any close is attempted, so it cannot exercise
	// a failing close at all.
	diagnostics.length = 0
	mkdirSync(join(root as string, "negative-dir"), { recursive: true, mode: 0o700 })
	const closedFd = openSync(join(root as string, "negative-dir", "closed-fd-probe.bin"), "w+", 0o600)
	closeSync(closedFd)
	let closeFailure: string | null = null
	try {
		closeSync(closedFd)
	} catch (error) {
		closeFailure = String((error as NodeJS.ErrnoException).code ?? error)
	}
	settle({ _handle: { fd: closedFd }, unref: () => {} })
	const closeFailureDiagnostics = [...diagnostics]

	record("controlled-negative", {
		noDescriptorDiagnostics,
		closeFailure,
		closeFailureDiagnostics,
		note: "test-controlled truthfulness evidence for the legacy abnormal branch; not a real native-lifecycle witness",
	})
}

async function main(): Promise<void> {
	for (let index = 0; index < CYCLES; index++) {
		await runCycle(index)
	}
}

// NOTE: no `process.exit(0)`. The child must exit NATURALLY after its owned
// resources settle, so the runtime performs its own handle teardown. A forced
// exit is never used as evidence that resource ownership was released.
void main()
	.then(() => {
		controlledNegatives()
		record("natural-exit", {
			pid: process.pid,
			note: "the child now exits naturally; no forced process exit is used as settlement evidence",
		})
		flush()
	})
	.catch((error) => {
		report.uncaught.push(String((error as Error)?.stack ?? error))
		flush()
		process.exit(4)
	})

function activeHandleSummary(): string[] | null {
	const getter = (process as unknown as { _getActiveHandles?: () => unknown[] })._getActiveHandles
	if (typeof getter !== "function") {
		return null
	}
	try {
		return getter.call(process).map((entry) => {
			const name = (entry as { constructor?: { name?: string } })?.constructor?.name
			return name ?? "unknown"
		})
	} catch {
		return null
	}
}
