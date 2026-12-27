/**
 * ACT-CLINEMM-LRI-01-C1-C5 — T1 ABNORMAL TRANSPORT HANDLE-LIFETIME ORACLE.
 *
 * A DISPOSABLE CHILD witness (not a `*.test.ts`). It is spawned by the T1
 * oracle under the repository's Bun test runtime and under the locally
 * available extension-host runtime (Electron run as Node).
 *
 * It drives the REAL production `ControlSeamServer` start/dispose path on a
 * disposable private root, substitutes the derived parent deterministically
 * (as in O2) so disposal takes the ABNORMAL settlement branch
 * (`settleListenerWithoutPathnameUnlink`), and then measures whether the
 * runtime's TRANSPORT OWNERSHIP was actually settled:
 *
 *   - the runtime listener state after a PUBLIC disposal (`listening`),
 *   - the runtime handle and its descriptor reference after disposal,
 *   - the native descriptor state (fstat on the retired number),
 *   - the runtime's own `close` event for that listener,
 *   - a live ACCEPTED client connection settling across the disposal,
 *   - deterministic descriptor REUSE (open a disposable sentinel until the
 *     retired number is reused), then event-loop work, an independent new
 *     listener and its normal shutdown,
 *   - the disposal DIAGNOSTICS actually emitted while the abnormal branch ran,
 *   - repeated start/dispose cycles, to distinguish retained resource
 *     accumulation from settled lifetime,
 *   - the controlled-negative branches (unreachable handle, failing close),
 *     recorded as the production's OWN diagnostics rather than as asserted
 *     local booleans.
 *
 * The child NEVER calls `process.exit()` on the success path: it exits
 * NATURALLY so the runtime performs its own handle teardown. A forced exit
 * would hide a runtime that still owns a live handle.
 *
 * REAL_PROC / REAL_TRANSPORT / REAL_PRODUCTION_SEAM — a real disposable child,
 * a real AF_UNIX listener and the real production disposal path.
 * SYNTHETIC_REAL — disposable private roots, synthetic sentinels and
 * test-controlled negatives.
 */

import {
	chmodSync,
	closeSync,
	existsSync,
	fstatSync,
	mkdirSync,
	openSync,
	readFileSync,
	readSync,
	renameSync,
	symlinkSync,
	writeFileSync,
	writeSync,
} from "node:fs"
import { createConnection, createServer, type Server } from "node:net"
import { join } from "node:path"

import { Logger } from "@shared/services/Logger"

import type { ControlSeamAuthority } from "./control-seam-authority"
import { CONTROL_SEAM_OWNER_FILE_NAME } from "./control-seam-ownership"
import { ControlSeamServer } from "./control-seam-server"

const reportPath = process.env.LRI01C1C4_T1_REPORT
const root = process.env.LRI01C1C4_T1_ROOT
const externalRoot = process.env.LRI01C1C4_T1_EXTERNAL

if (!reportPath || !root || !externalRoot) {
	process.exit(2)
}

/** Small bounded cycle count: enough to expose retained-resource accumulation. */
const CYCLES = 3

interface CycleReport {
	index: number
	started: boolean
	reachableBeforeDispose: string
	before: {
		listening: boolean | null
		handlePresent: boolean
		fd: number | null
		descriptorState: string | null
		activeHandles: string[] | null
	}
	after: {
		externalSentinelPreserved: boolean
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
	const instanceId = `t1-abnormal-settlement-${tag}`
	const instanceDir = join(root as string, `x-${String(index).repeat(24).slice(0, 24)}`)
	mkdirSync(instanceDir, { recursive: true, mode: 0o700 })
	chmodSync(instanceDir, 0o700)
	const socketPath = join(instanceDir, "s.sock")
	const tokenPath = join(instanceDir, "token")
	const ownerPath = join(instanceDir, CONTROL_SEAM_OWNER_FILE_NAME)
	const externalDir = join(externalRoot as string, tag)
	mkdirSync(externalDir, { recursive: true, mode: 0o700 })
	chmodSync(externalDir, 0o700)
	const externalSentinel = join(externalDir, "s.sock")
	writeFileSync(externalSentinel, "external-socket-pathname-sentinel-c1c5\n", { mode: 0o600 })
	const externalBytes = readFileSync(externalSentinel)

	const server = new ControlSeamServer({
		authority: makeAuthority(),
		extensionVersion: "9.9.9-c1c5-t1",
		platform: process.platform,
		dirPath: instanceDir,
		socketPath,
		tokenPath,
		ownerPath,
		forceEnabled: true,
		forceMutationEnabled: false,
		env: {},
		instanceId,
	})
	const started = await server.start()
	if (!started) {
		report.cycles.push({
			index,
			started: false,
			reachableBeforeDispose: "NOT_STARTED",
			before: { listening: null, handlePresent: false, fd: null, descriptorState: null, activeHandles: null },
			after: {
				externalSentinelPreserved: existsSync(externalSentinel),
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

	// A REACHABLE listener is established before anything is substituted.
	const reachableBeforeDispose = await tryConnect(socketPath)

	// A REAL accepted connection is held open across the disposal.
	const client = await holdClient(socketPath)

	const netServer = (server as unknown as { server?: Server }).server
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

	// DETERMINISTIC SUBSTITUTION of the derived parent (as in O2): the real
	// directory is moved inside the fixture and the derived path becomes a
	// symlink to the external tree. Disposal therefore takes the ABNORMAL
	// branch (no pathname unlink, no server.close()).
	const movedDir = join(root as string, `moved-incarnation-${tag}`)
	renameSync(instanceDir, movedDir)
	symlinkSync(externalDir, instanceDir)

	diagnostics.length = 0
	await server.dispose()
	const disposalDiagnostics = [...diagnostics]

	// Let the event loop observe whatever the disposal left behind.
	await delay(80)
	const acceptedClientClosed = client.closed()
	client.destroy()

	const afterHandle = runtimeHandleOf(netServer)
	const cycle: CycleReport = {
		index,
		started: true,
		reachableBeforeDispose,
		before,
		after: {
			externalSentinelPreserved: existsSync(externalSentinel) && readFileSync(externalSentinel).equals(externalBytes),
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
	}
	if (index === 0) {
		// Deterministic descriptor REUSE in the SAME still-running child, then
		// event-loop work and an independent NEW listener with its own normal
		// shutdown.
		const reuse = reuseProbe(fdBefore, tag)
		cycle.reuse = reuse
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

		// The replacement resource finishes its own lifecycle normally.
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

	report.cycles.push(cycle)
	flush()
}

/**
 * A CONTROLLED NEGATIVE: the production's OWN diagnostics for an unreachable
 * handle and for a failing close are captured verbatim, so the oracle can
 * qualify truthful reporting from observed output instead of from an asserted
 * local boolean. These are test-controlled truthfulness fixtures, NOT native
 * lifecycle witnesses.
 */
function controlledNegatives(): void {
	const server = new ControlSeamServer({
		authority: makeAuthority(),
		extensionVersion: "9.9.9-c1c5-t1",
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
	diagnostics.length = 0
	let closeFailure: string | null = null
	try {
		closeSync(-1)
	} catch (error) {
		closeFailure = String((error as NodeJS.ErrnoException).code ?? error)
	}
	settle({ _handle: { fd: -1 }, unref: () => {} })
	const closeFailureDiagnostics = [...diagnostics]

	record("controlled-negative", {
		noDescriptorDiagnostics,
		closeFailure,
		closeFailureDiagnostics,
		note: "test-controlled truthfulness evidence; not a real native-lifecycle witness",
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
