/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-PRODUCTION-CLOSURE-01-AMENDMENT-01 (W2) —
 * focused negative controls for the two authority boundaries the production
 * ledger actually straddles:
 *
 *   1. FILESYSTEM AUTHORITY (`host-verification.ts`): a model proposal may only
 *      observe inside the authorized workspace. Lexical `path.resolve` is NOT
 *      containment: an in-workspace symlink escapes it, and "no roots declared"
 *      must not silently mean "any path on the host".
 *   2. WRITER AUTHORITY (`snapshot-store.ts`): exclusive-create. An unreadable,
 *      incomplete or malformed lock owner is UNKNOWN, not dead, and no contender
 *      may unlink it. W4.B narrowed the contract further: NO foreign lock is
 *      reclaimed automatically — not even one whose recorded pid is
 *      demonstrably dead on this host.
 *
 * These exercise the production entry points (`defaultVerificationDeps`,
 * `pathWithinRoots`, `SidecarTWLSnapshotStore.claim`) directly — no second
 * security framework and no re-implementation.
 */

import { spawn } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { defaultVerificationDeps, pathWithinRoots } from "../task-work-ledger/host-verification"
import { SidecarTWLSnapshotStore, TWLSnapshotError, twlLockPath } from "../task-work-ledger/snapshot-store"

let sandbox: string
let workspace: string
let outside: string

beforeEach(() => {
	sandbox = mkdtempSync(join(tmpdir(), "twl-authority-"))
	workspace = join(sandbox, "ws")
	outside = join(sandbox, "outside")
	mkdirSync(workspace, { recursive: true })
	mkdirSync(outside, { recursive: true })
})

afterEach(() => {
	rmSync(sandbox, { recursive: true, force: true })
})

describe("W2 filesystem authority — the actual verification entry point", () => {
	it("missing workspace authority does not grant unrestricted observation", () => {
		writeFileSync(join(outside, "secret.txt"), "secret")

		expect(pathWithinRoots(join(outside, "secret.txt"), [])).toBe(false)
		const deps = defaultVerificationDeps()
		expect(deps.exists(join(outside, "secret.txt"))).toBe(false)
		expect(deps.readText(join(outside, "secret.txt"))).toBeNull()
	})

	it("preserves legitimate authorized reads inside the workspace", () => {
		writeFileSync(join(workspace, "artifact.txt"), "delivered")
		const deps = defaultVerificationDeps([workspace])
		expect(deps.exists(join(workspace, "artifact.txt"))).toBe(true)
		expect(deps.readText(join(workspace, "artifact.txt"))).toBe("delivered")
		expect(deps.exists(workspace)).toBe(true)
	})

	it("sibling-prefix is not containment", () => {
		const sibling = `${workspace}-secret`
		mkdirSync(sibling, { recursive: true })
		writeFileSync(join(sibling, "secret.txt"), "secret")
		const deps = defaultVerificationDeps([workspace])
		expect(pathWithinRoots(join(sibling, "secret.txt"), [workspace])).toBe(false)
		expect(deps.exists(join(sibling, "secret.txt"))).toBe(false)
	})

	it("an in-workspace symbolic link cannot escape the authorized root", () => {
		writeFileSync(join(outside, "secret.txt"), "secret")
		const link = join(workspace, "escape")
		symlinkSync(outside, link, "dir")

		const deps = defaultVerificationDeps([workspace])
		expect(deps.exists(join(link, "secret.txt"))).toBe(false)
		expect(deps.readText(join(link, "secret.txt"))).toBeNull()
	})

	it("a symlink whose target is inside the workspace stays readable", () => {
		writeFileSync(join(workspace, "artifact.txt"), "delivered")
		const link = join(workspace, "alias.txt")
		symlinkSync(join(workspace, "artifact.txt"), link)

		const deps = defaultVerificationDeps([workspace])
		expect(deps.readText(link)).toBe("delivered")
	})

	it("traversal outside the root is refused", () => {
		writeFileSync(join(outside, "secret.txt"), "secret")
		const deps = defaultVerificationDeps([workspace])
		expect(deps.exists(join(workspace, "..", "outside", "secret.txt"))).toBe(false)
	})
})

describe("W2 writer ownership — exclusive create and UNKNOWN owners", () => {
	const store = () => new SidecarTWLSnapshotStore(workspace)

	it("an unreadable/incomplete lock payload is UNKNOWN and is never unlinked", () => {
		const lockPath = twlLockPath(workspace, "session-u")
		// The exclusive-create / payload race: the file exists but its owner has
		// not (yet) written a readable payload.
		writeFileSync(lockPath, "")

		expect(() => store().claim("session-u")).toThrow(TWLSnapshotError)
		expect(existsSync(lockPath)).toBe(true)
	})

	it("a malformed lock payload is UNKNOWN and is never unlinked", () => {
		const lockPath = twlLockPath(workspace, "session-m")
		writeFileSync(lockPath, "not-json")

		expect(() => store().claim("session-m")).toThrow(TWLSnapshotError)
		expect(existsSync(lockPath)).toBe(true)
	})

	it("a live owner on this host is not unlinked", () => {
		const lockPath = twlLockPath(workspace, "session-live")
		writeFileSync(lockPath, `${JSON.stringify({ writerId: "other", pid: process.pid, at: Date.now() })}\n`)

		expect(() => store().claim("session-live")).toThrow(TWLSnapshotError)
		expect(existsSync(lockPath)).toBe(true)
	})

	it("refuses a lock whose recorded owner is demonstrably dead on this host (W4.B narrowed contract)", async () => {
		const deadPid = await deadProcessPid()
		const lockPath = twlLockPath(workspace, "session-dead")
		const payload = `${JSON.stringify({ writerId: "dead-writer", pid: deadPid, at: Date.now() })}\n`
		writeFileSync(lockPath, payload)

		// A recorded pid is NOT ownership evidence: it can be dead, recycled, or
		// another host's. Automatic reclamation let two contenders unlink each
		// other's locks and both write, so the narrowed contract refuses ALL
		// foreign locks — including this demonstrably-dead on-host pid.
		expect(() => store().claim("session-dead")).toThrow(TWLSnapshotError)
		expect(existsSync(lockPath)).toBe(true)
		// The foreign lock is conserved byte-for-byte: no contender rewrote it.
		expect(readFileSync(lockPath, "utf8")).toBe(payload)
	})

	it("a second PROCESS cannot acquire a lock held by a live owner", async () => {
		const lockPath = twlLockPath(workspace, "session-xproc")
		const holder = startLiveLockHolder(lockPath)
		try {
			await holder.ready
			expect(existsSync(lockPath)).toBe(true)
			expect(() => store().claim("session-xproc")).toThrow(TWLSnapshotError)
			expect(existsSync(lockPath)).toBe(true)
		} finally {
			holder.child.kill()
		}
	})
})

/** A pid that is guaranteed not to be alive: a child that has already exited. */
function deadProcessPid(): Promise<number> {
	return new Promise<number>((resolve, reject) => {
		const child = spawn(process.execPath, ["-e", "process.stdout.write(String(process.pid))"])
		let out = ""
		child.stdout.on("data", (chunk: Buffer) => {
			out += chunk.toString("utf8")
		})
		child.on("error", reject)
		child.on("close", () => resolve(Number(out)))
	})
}

function startLiveLockHolder(lockPath: string): { child: ReturnType<typeof spawn>; ready: Promise<void> } {
	const script = [
		"const fs = require('node:fs')",
		"const lock = process.argv[1]",
		"fs.writeFileSync(lock, JSON.stringify({ writerId: 'child', pid: process.pid, at: Date.now() }) + '\\n')",
		"process.stdout.write('held\\n')",
		"setInterval(() => {}, 1000)",
	].join("\n")
	const child = spawn(process.execPath, ["-e", script, lockPath], { stdio: ["ignore", "pipe", "ignore"] })
	const ready = new Promise<void>((resolve) => {
		child.stdout?.on("data", (chunk: Buffer) => {
			if (chunk.toString("utf8").includes("held")) resolve()
		})
	})
	return { child, ready }
}
