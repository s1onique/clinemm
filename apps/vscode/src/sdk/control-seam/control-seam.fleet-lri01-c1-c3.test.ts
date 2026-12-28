/**
 * ACT-CLINEMM-LRI-01-C1-C3-COMPLETE-DISPOSAL-BOUNDARY-AND-EXECUTABLE-CLOSURE-01
 *
 * O2 — the COMPLETE DISPOSAL OWNERSHIP BOUNDARY of the fleet discovery
 * namespace.
 *
 * The C1-C2 O1 repair fenced the DESCRIPTOR WITHDRAWAL. It did not fence the
 * rest of the disposal: the incumbent `ControlSeamServer.dispose()` closes the
 * listener (the transport unlinks the pathname it was bound to) and calls
 * `releaseOwnedArtifacts`, which re-reads `owner.json` through the
 * CALLER-RESOLVED paths. Both destruction effects therefore address whatever
 * the substituted traversal reaches.
 *
 * REAL_FS              — real symlinks, real mode bits, real derived
 *                        incarnation directory names, disposable private roots.
 * REAL_PRODUCTION_SEAM — the real fleet endpoint, the real `ControlSeamServer`
 *                        disposal and the real registry functions.
 * REAL_TRANSPORT       — a real AF_UNIX listener bound by the incumbent
 *                        server on a disposable private path.
 * SYNTHETIC_REAL       — the owner records, tokens and socket-path sentinels
 *                        are hand-written fixtures. No real fleet root, no real
 *                        credential and no user configuration is touched.
 */

import {
	chmodSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	renameSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs"
import { connect } from "node:net"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import type { ControlSeamAuthority } from "./control-seam-authority"
import { type ControlSeamFleetEndpointHandle, startControlSeamFleetEndpoint } from "./control-seam-fleet-endpoint"
import {
	controlSeamFleetIncarnationDirName,
	ensureControlSeamFleetRoot,
	resolveControlSeamFleetEnrollmentPath,
	resolveControlSeamFleetInstanceDir,
	resolveControlSeamFleetSocketPath,
	resolveControlSeamFleetTokenPath,
} from "./control-seam-fleet-paths"
import { CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION, withdrawControlSeamFleetDescriptor } from "./control-seam-fleet-registry"
import { CONTROL_SEAM_OWNER_FILE_NAME } from "./control-seam-ownership"
import { ControlSeamServer } from "./control-seam-server"

const disposables: string[] = []
const handles: ControlSeamFleetEndpointHandle[] = []

afterEach(async () => {
	for (const handle of handles.splice(0)) {
		await handle.dispose()
	}
	for (const path of disposables.splice(0)) {
		try {
			rmSync(path, { recursive: true, force: true })
		} catch {
			// A leftover disposable fixture is inert.
		}
	}
})

/** A disposable, private, owned fleet root (0700, this uid) under /tmp. */
function makeRoot(tag: string): string {
	const root = mkdtempSync(join("/tmp", `lri01c1c3-${tag}-`))
	disposables.push(root)
	ensureControlSeamFleetRoot(root)
	return root
}

/** A disposable private fixture tree (the "external" / foreign tree). */
function makeExternal(tag: string): string {
	const dir = mkdtempSync(join("/tmp", `lri01c1c3-${tag}-ext-`))
	disposables.push(dir)
	chmodSync(dir, 0o700)
	return dir
}

function enroll(root: string): void {
	writeFileSync(resolveControlSeamFleetEnrollmentPath(root), `${JSON.stringify({ v: 1, enrolled: true })}\n`, {
		mode: 0o600,
	})
}

function makeAuthority(sessionId: string | undefined): ControlSeamAuthority {
	return {
		readActiveSessionId: () => sessionId,
		readActiveTaskId: () => (sessionId ? `task-${sessionId}` : undefined),
		readIsRunning: () => Boolean(sessionId),
		readQueuedPromptCount: () => 0,
		readRuntimeSnapshot: () => (sessionId ? { status: "running", runId: `run-${sessionId}` } : undefined),
		readPublishedTaskState: () => undefined,
		readCurrentEpoch: () => 3,
		readCurrentTurnPhase: () => (sessionId ? "streaming" : undefined),
		readModelProfiles: () => [],
		readModelIdentity: () => (sessionId ? { effectiveModelId: `model-${sessionId}` } : {}),
		readWorkspaceRoot: async () => "/tmp/lri01c1c3-workspace",
		startAct: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		sendFeedback: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		cancelRun: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
	}
}

/** A synthetic owner record naming `instanceId` (no credential of any kind). */
function ownerRecordFor(instanceId: string): string {
	return `${JSON.stringify({
		v: 1,
		instanceId,
		pid: process.pid,
		startedAt: Date.now(),
		tokenFingerprint: "0".repeat(16),
	})}\n`
}

function descriptorFor(instanceId: string): string {
	return `${JSON.stringify({
		v: CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
		instanceId,
		pid: process.pid,
		startedAt: Date.now(),
		extensionVersion: "9.9.9-c1c3",
		platform: process.platform,
		protocolVersion: 2,
		domains: ["run"],
	})}\n`
}

/**
 * Populate an external fixture directory with the synthetic artifacts a
 * substituted traversal would reach: a matching owner record, a token sentinel,
 * a socket-path sentinel and a descriptor sentinel.
 */
function plantExternalArtifacts(dir: string, instanceId: string): Record<string, Buffer> {
	const files: Record<string, string> = {
		[CONTROL_SEAM_OWNER_FILE_NAME]: ownerRecordFor(instanceId),
		token: "synthetic-token-sentinel\n",
		"s.sock": "synthetic-socket-pathname-sentinel\n",
		"descriptor.json": descriptorFor(instanceId),
	}
	const before: Record<string, Buffer> = {}
	for (const [name, body] of Object.entries(files)) {
		const path = join(dir, name)
		writeFileSync(path, body, { mode: 0o600 })
		before[name] = readFileSync(path)
	}
	return before
}

/** Whether every planted artifact still exists, byte-identical. */
function externalArtifactsPreserved(dir: string, before: Record<string, Buffer>): boolean {
	for (const [name, bytes] of Object.entries(before)) {
		const path = join(dir, name)
		if (!existsSync(path)) {
			return false
		}
		if (!readFileSync(path).equals(bytes)) {
			return false
		}
	}
	return true
}

/** A real connect attempt against a disposable AF_UNIX pathname. */
function tryConnect(socketPath: string, timeoutMs = 700): Promise<string> {
	return new Promise((resolve) => {
		const socket = connect(socketPath)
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

describe("ACT-CLINEMM-LRI-01-C1-C3 (O2) the disposal boundary is the WHOLE disposal, not only the descriptor", () => {
	it("the component refusal: releaseOwnedArtifacts refuses a SYMLINKED incarnation directory and leaves the external artifacts byte-identical", () => {
		const root = makeRoot("o2-comp")
		const instanceId = "o2-component-instance"
		const external = makeExternal("o2-comp")
		const before = plantExternalArtifacts(external, instanceId)

		// The derived incarnation directory is a SYMLINK to the external tree.
		const derivedDir = resolveControlSeamFleetInstanceDir(root, instanceId)
		symlinkSync(external, derivedDir)

		// The real registry withdrawal already refuses.
		expect(withdrawControlSeamFleetDescriptor(root, instanceId)).toBe(false)

		// The real incumbent server disposal effect must be fenced by the SAME
		// ownership boundary: a false withdrawal must not lead to an unverified
		// deletion of external files.
		const ownerPath = join(derivedDir, CONTROL_SEAM_OWNER_FILE_NAME)
		const socketPath = resolveControlSeamFleetSocketPath(root, instanceId)
		const tokenPath = resolveControlSeamFleetTokenPath(root, instanceId)
		const server = new ControlSeamServer({
			authority: makeAuthority("sess-o2"),
			extensionVersion: "9.9.9-c1c3",
			platform: process.platform,
			dirPath: derivedDir,
			socketPath,
			tokenPath,
			ownerPath,
			forceEnabled: true,
			forceMutationEnabled: false,
			env: {},
		})
		const releasable = server as unknown as {
			releaseOwnedArtifacts(instanceId: string, ownerPath: string, socketPath: string, tokenPath: string): void
		}
		releasable.releaseOwnedArtifacts(instanceId, ownerPath, socketPath, tokenPath)

		expect(externalArtifactsPreserved(external, before)).toBe(true)
	})

	it("real fleet dispose under a substituted INCARNATION DIRECTORY preserves external bytes and settles the listener", async () => {
		const root = makeRoot("o2-dir")
		enroll(root)
		const handle = await startControlSeamFleetEndpoint({
			authority: makeAuthority("sess-o2-dir"),
			extensionVersion: "9.9.9-c1c3",
			platform: process.platform,
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		expect(handle).toBeDefined()
		if (!handle) {
			return
		}
		// The endpoint is REALLY listening before the substitution.
		expect(await tryConnect(handle.socketPath)).toBe("CONNECTED")

		const instanceId = handle.instanceId
		const derivedDir = resolveControlSeamFleetInstanceDir(root, instanceId)
		const external = makeExternal("o2-dir")
		const before = plantExternalArtifacts(external, instanceId)

		// Deterministic substitution: move the REAL incarnation directory inside
		// the fixture, then point the derived path at the external tree.
		const movedDir = join(root, "moved-incarnation")
		renameSync(derivedDir, movedDir)
		symlinkSync(external, derivedDir)

		await handle.dispose()

		// (a) every external fixture byte is unchanged.
		expect(externalArtifactsPreserved(external, before)).toBe(true)
		// (b) the OWNED listener is settled: the moved socket pathname no longer
		//     accepts a connection.
		expect(await tryConnect(join(movedDir, "s.sock"))).not.toBe("CONNECTED")
	})

	it("real fleet dispose under a substituted FLEET ROOT preserves external bytes and settles the listener", async () => {
		const root = makeRoot("o2-root")
		enroll(root)
		const handle = await startControlSeamFleetEndpoint({
			authority: makeAuthority("sess-o2-root"),
			extensionVersion: "9.9.9-c1c3",
			platform: process.platform,
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		expect(handle).toBeDefined()
		if (!handle) {
			return
		}
		expect(await tryConnect(handle.socketPath)).toBe("CONNECTED")
		const instanceId = handle.instanceId

		// The REAL root is moved inside the fixture and the root path becomes a
		// symlink to an external private tree that carries the derived
		// incarnation entry with matching synthetic artifacts.
		const externalRoot = makeExternal("o2-root")
		const externalIncarnation = join(externalRoot, controlSeamFleetIncarnationDirName(instanceId))
		mkdirSync(externalIncarnation, { mode: 0o700 })
		chmodSync(externalIncarnation, 0o700)
		const before = plantExternalArtifacts(externalIncarnation, instanceId)

		const movedBase = mkdtempSync(join("/tmp", "lri01c1c3-o2-root-moved-"))
		disposables.push(movedBase)
		const movedRoot = join(movedBase, "root")
		renameSync(root, movedRoot)
		symlinkSync(externalRoot, root)

		await handle.dispose()

		expect(externalArtifactsPreserved(externalIncarnation, before)).toBe(true)
		expect(await tryConnect(join(movedRoot, controlSeamFleetIncarnationDirName(instanceId), "s.sock"))).not.toBe("CONNECTED")
	})
})

describe("ACT-CLINEMM-LRI-01-C1-C3 (O2) the transport's own unlink is a destruction effect", () => {
	it("a pathname AF_UNIX listener closed by the transport unlinks THROUGH a substituted parent directory", async () => {
		const base = mkdtempSync(join("/tmp", "lri01c1c3-transport-"))
		disposables.push(base)
		chmodSync(base, 0o700)
		const root = join(base, "root")
		mkdirSync(root, { mode: 0o700 })
		chmodSync(root, 0o700)
		const instanceDir = join(root, "x-abc")
		mkdirSync(instanceDir, { mode: 0o700 })
		chmodSync(instanceDir, 0o700)
		const socketPath = join(instanceDir, "s.sock")

		const server = new ControlSeamServer({
			authority: makeAuthority("sess-o2-transport"),
			extensionVersion: "9.9.9-c1c3",
			platform: process.platform,
			dirPath: instanceDir,
			socketPath,
			tokenPath: join(instanceDir, "token"),
			ownerPath: join(instanceDir, CONTROL_SEAM_OWNER_FILE_NAME),
			forceEnabled: true,
			forceMutationEnabled: false,
			env: {},
		})
		const listener = await server.start()
		expect(listener).toBeDefined()
		expect(await tryConnect(socketPath)).toBe("CONNECTED")

		// Substitute the containing directory with a symlink to an external tree
		// that carries a regular file at the socket pathname.
		const external = join(base, "external")
		mkdirSync(external, { mode: 0o700 })
		chmodSync(external, 0o700)
		const sentinel = join(external, "s.sock")
		writeFileSync(sentinel, "external-socket-pathname-sentinel\n", { mode: 0o600 })
		const sentinelBytes = readFileSync(sentinel)
		renameSync(instanceDir, join(base, "moved"))
		symlinkSync(external, instanceDir)

		await server.dispose()

		// The transport unlink resolved THROUGH the substituted parent: the
		// external sentinel must survive a fenced disposal.
		expect(existsSync(sentinel)).toBe(true)
		expect(readFileSync(sentinel).equals(sentinelBytes)).toBe(true)
	})
})

describe("ACT-CLINEMM-LRI-01-C1-C3 (O2) refusal is truthful, and absence is not refusal", () => {
	it("an UNSAFE MODE on the incarnation directory refuses every pathname cleanup and settles the listener", async () => {
		const root = makeRoot("o2-mode")
		enroll(root)
		const handle = await startControlSeamFleetEndpoint({
			authority: makeAuthority("sess-o2-mode"),
			extensionVersion: "9.9.9-c1c3",
			platform: process.platform,
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		expect(handle).toBeDefined()
		if (!handle) {
			return
		}
		expect(await tryConnect(handle.socketPath)).toBe("CONNECTED")
		const derivedDir = resolveControlSeamFleetInstanceDir(root, handle.instanceId)

		// The boundary is no longer PRIVATE: it must not be addressed.
		chmodSync(derivedDir, 0o755)

		await handle.dispose()

		// Refusal is TRUTHFUL: nothing was deleted, and nothing was silently
		// reported as cleaned up — the artifacts are still there for the owner
		// to inspect.
		//
		// ACT-CLINEMM-LRI-01-C1-C6: the published entry is now a validated
		// ALIAS to the private transport socket, so it is inspected with
		// `lstat` (the entry itself, never through the link): the refusal left
		// the published entry in place and inert, exactly as before this seam
		// left the published socket in place.
		expect(lstatSync(handle.socketPath).isSymbolicLink()).toBe(true)
		expect(existsSync(resolveControlSeamFleetTokenPath(root, handle.instanceId))).toBe(true)
		expect(existsSync(join(derivedDir, CONTROL_SEAM_OWNER_FILE_NAME))).toBe(true)
		// The listener is still settled rather than left accepting.
		expect(await tryConnect(handle.socketPath)).not.toBe("CONNECTED")
	})

	it("a genuinely ABSENT boundary is not a refusal, and an UNREADABLE one is never mistaken for absent", async () => {
		const root = makeRoot("o2-absent")
		enroll(root)
		const absentHandle = await startControlSeamFleetEndpoint({
			authority: makeAuthority("sess-o2-absent"),
			extensionVersion: "9.9.9-c1c3",
			platform: process.platform,
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		expect(absentHandle).toBeDefined()
		if (!absentHandle) {
			return
		}
		// Genuine absence: the whole incarnation directory is gone.
		rmSync(resolveControlSeamFleetInstanceDir(root, absentHandle.instanceId), { recursive: true, force: true })
		// Disposal must complete cleanly — an absence is not a refusal and must
		// not surface as an error.
		await expect(absentHandle.dispose()).resolves.toBeUndefined()

		// Unreadable: the containing directory cannot be inspected, which is an
		// INABILITY TO VERIFY, never an absence.
		const base = mkdtempSync(join("/tmp", "lri01c1c3-o2-eacces-"))
		disposables.push(base)
		chmodSync(base, 0o700)
		const locked = join(base, "locked")
		const inner = join(locked, "x-abc")
		mkdirSync(inner, { recursive: true, mode: 0o700 })
		chmodSync(inner, 0o700)
		const ownerPath = join(inner, CONTROL_SEAM_OWNER_FILE_NAME)
		writeFileSync(ownerPath, ownerRecordFor("o2-eacces"), { mode: 0o600 })
		const socketPath = join(inner, "s.sock")
		writeFileSync(socketPath, "own-socket-sentinel\n", { mode: 0o600 })
		const tokenPath = join(inner, "token")
		writeFileSync(tokenPath, "own-token-sentinel\n", { mode: 0o600 })
		chmodSync(locked, 0o000)
		try {
			const server = new ControlSeamServer({
				authority: makeAuthority("sess-o2-eacces"),
				extensionVersion: "9.9.9-c1c3",
				platform: process.platform,
				dirPath: inner,
				socketPath,
				tokenPath,
				ownerPath,
				forceEnabled: true,
				forceMutationEnabled: false,
				env: {},
			})
			const releasable = server as unknown as {
				releaseOwnedArtifacts(instanceId: string, ownerPath: string, socketPath: string, tokenPath: string): void
			}
			releasable.releaseOwnedArtifacts("o2-eacces", ownerPath, socketPath, tokenPath)
			chmodSync(locked, 0o700)
			// An unreadable boundary is NOT an absence: nothing was removed.
			expect(existsSync(ownerPath)).toBe(true)
			expect(existsSync(socketPath)).toBe(true)
			expect(existsSync(tokenPath)).toBe(true)
		} finally {
			try {
				chmodSync(locked, 0o700)
			} catch {
				// Best effort: a mode that was never changed is already fine.
			}
		}
	})
})
