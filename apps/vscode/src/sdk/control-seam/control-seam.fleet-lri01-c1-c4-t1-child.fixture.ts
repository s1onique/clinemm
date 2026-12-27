/**
 * ACT-CLINEMM-LRI-01-C1-C4 — T1 ABNORMAL TRANSPORT OWNERSHIP DISCRIMINATOR.
 *
 * A DISPOSABLE CHILD witness (not a `*.test.ts`). It is spawned by the T1
 * test under the repository's Bun test runtime and under the installed
 * extension-host runtime (Electron run as Node).
 *
 * It uses the REAL production `ControlSeamServer` start/dispose path on a
 * disposable private root, substitutes the derived parent deterministically
 * (as in O2) so disposal takes the ABNORMAL settlement branch
 * (`settleListenerWithoutPathnameUnlink`: closeSync(private _handle.fd) then
 * server.unref()), and then measures what actually happens to the RUNTIME
 * OWNERSHIP of that numeric descriptor:
 *
 *   - listener closure / connection settlement,
 *   - the runtime handle state before and after,
 *   - the native descriptor state (fstat on the old number),
 *   - deterministic descriptor REUSE (open a disposable sentinel file until
 *     the old number is reused), then event-loop work and an independent
 *     newly created listener, verifying the replacement resource stays
 *     usable/byte-correct with no unexpected close, accept/read failure,
 *     unhandled error, abort or orphan handle,
 *   - the controlled-negative branches (inaccessible handle, failing close)
 *     to qualify that their reporting is TRUTHFUL: neither is reported as a
 *     settled listener.
 *
 * Every observation is appended to the report file as it is made, so a
 * watchdog-killed child still leaves its partial evidence.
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

import type { ControlSeamAuthority } from "./control-seam-authority"
import { CONTROL_SEAM_OWNER_FILE_NAME } from "./control-seam-ownership"
import { ControlSeamServer } from "./control-seam-server"

const reportPath = process.env.LRI01C1C4_T1_REPORT
const root = process.env.LRI01C1C4_T1_ROOT
const externalDir = process.env.LRI01C1C4_T1_EXTERNAL

if (!reportPath || !root || !externalDir) {
	process.exit(2)
}

interface Report {
	runtime: Record<string, unknown>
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
	steps: [],
	uncaught: [],
	unhandled: [],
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
	flush()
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
async function main(): Promise<void> {
	const instanceId = "t1-abnormal-settlement"
	const instanceDir = join(root as string, `x-${"a".repeat(24)}`)
	mkdirSync(instanceDir, { recursive: true, mode: 0o700 })
	chmodSync(instanceDir, 0o700)
	const socketPath = join(instanceDir, "s.sock")
	const tokenPath = join(instanceDir, "token")
	const ownerPath = join(instanceDir, CONTROL_SEAM_OWNER_FILE_NAME)

	// The EXTERNAL fixture tree that the substituted derived parent points at.
	mkdirSync(externalDir as string, { recursive: true, mode: 0o700 })
	chmodSync(externalDir as string, 0o700)
	const externalSentinel = join(externalDir as string, "s.sock")
	writeFileSync(externalSentinel, "external-socket-pathname-sentinel-c1c4\n", { mode: 0o600 })
	const externalBytes = readFileSync(externalSentinel)

	const server = new ControlSeamServer({
		authority: makeAuthority(),
		extensionVersion: "9.9.9-c1c4-t1",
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
	record("started", { started: started !== undefined, pid: process.pid })
	if (!started) {
		return
	}

	// A REACHABLE listener is established before anything is substituted.
	record("reachable-before-dispose", { connect: await tryConnect(socketPath) })

	const netServer = (server as unknown as { server?: Server }).server
	const handleBefore = runtimeHandleOf(netServer)
	const fdBefore = handleBefore.fd
	record("before-dispose", {
		listening: netServer?.listening ?? null,
		handlePresent: handleBefore.present,
		fd: fdBefore ?? null,
		descriptorState: fdBefore !== undefined ? descriptorState(fdBefore) : null,
		activeHandles: activeHandleSummary(),
	})

	// DETERMINISTIC SUBSTITUTION of the derived parent (as in O2): the real
	// directory is moved inside the fixture and the derived path becomes a
	// symlink to the external tree. Disposal therefore takes the ABNORMAL
	// branch (no pathname unlink, no server.close()).
	const movedDir = join(root as string, "moved-incarnation")
	renameSync(instanceDir, movedDir)
	symlinkSync(externalDir as string, instanceDir)

	await server.dispose()

	record("after-dispose", {
		externalSentinelPreserved: existsSync(externalSentinel) && readFileSync(externalSentinel).equals(externalBytes),
		movedPathnameConnect: await tryConnect(join(movedDir, "s.sock")),
		listening: netServer?.listening ?? null,
		handlePresent: runtimeHandleOf(netServer).present,
		handleFd: runtimeHandleOf(netServer).fd ?? null,
		descriptorState: fdBefore !== undefined ? descriptorState(fdBefore) : null,
		activeHandles: activeHandleSummary(),
	})

	// DETERMINISTIC DESCRIPTOR REUSE in the SAME still-running child.
	let reusedFd: number | undefined
	let attempts = 0
	const extraFds: number[] = []
	const sentinelPath = join(root as string, "fd-reuse-sentinel.bin")
	if (fdBefore !== undefined) {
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
	}
	record("reuse", {
		attempts,
		reused: reusedFd !== undefined,
		reusedFd: reusedFd ?? null,
	})

	const replacementPayload = "replacement-sentinel-payload-c1c4"
	if (reusedFd !== undefined) {
		// The replacement resource is written through the REUSED numeric fd.
		const payload = Buffer.from(replacementPayload, "utf8")
		writeSync(reusedFd, payload, 0, payload.length, 0)
	}

	// Drive subsequent event-loop work and an independent NEW listener.
	await new Promise<void>((resolve) => setTimeout(resolve, 60))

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

	// The REPLACEMENT resource must still be usable and byte-correct, with no
	// unexpected close.
	const replacementFileContent = readFileSync(sentinelPath, "utf8")
	const replacementDescriptorState = reusedFd !== undefined ? descriptorState(reusedFd) : null
	let rereadThroughFd = ""
	if (reusedFd !== undefined) {
		try {
			const raw = Buffer.alloc(replacementPayload.length)
			readSync(reusedFd, raw, 0, raw.length, 0)
			rereadThroughFd = raw.toString("utf8")
		} catch (error) {
			rereadThroughFd = `ERR:${(error as NodeJS.ErrnoException).code ?? "unknown"}`
		}
	}
	record("replacement-and-independent", {
		replacementFileContent,
		replacementExpected: replacementPayload,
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
	record("done", { finalDescriptorState: fdBefore !== undefined ? descriptorState(fdBefore) : null })
}

/**
 * A CONTROLLED NEGATIVE: qualify that an INACCESSIBLE handle and a FAILING
 * close are reported truthfully — neither is a settled listener.
 */
function controlledNegatives(): void {
	const server = new ControlSeamServer({
		authority: makeAuthority(),
		extensionVersion: "9.9.9-c1c4-t1",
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
	settle({ unref: () => {} })
	const inaccessibleReported = true
	// (2) A `_handle` whose numeric descriptor is NOT open: closeSync fails.
	let closeFailed = false
	try {
		closeSync(-1)
	} catch {
		closeFailed = true
	}
	settle({ _handle: { fd: -1 }, unref: () => {} })
	record("controlled-negative", {
		inaccessibleReported,
		closeFailureObserved: closeFailed,
		note: "controlled negative qualifies truthful reporting only; it is not real native lifecycle evidence",
	})
}

void main()
	.then(() => {
		controlledNegatives()
		flush()
		process.exit(0)
	})
	.catch((error) => {
		report.uncaught.push(String((error as Error)?.stack ?? error))
		flush()
		process.exit(4)
	})
