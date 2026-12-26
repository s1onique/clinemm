/**
 * ACT-CLINEMM-AA-05-30-C2-C1-SESSION-EVIDENCE-AUTHORITY-COMPOSITION-AND-FORMAL-QUALIFICATION-CLOSURE-01.
 *
 * W1-A — ORDINARY COMMAND-ROUTE RESERVATION DISCRIMINATOR.
 *
 * WHAT THIS MEASURES (and what it does NOT claim)
 * ------------------------------------------------
 * The ordinary command route's protection is selected by the Safe-YOLO capability
 * builder (`buildExperimentalReconCapability`) from the effective workspace roots
 * the host supplies (`filterWorkspaceRootsForWritable`). This witness measures the
 * ACTUAL SELECTED CONSTRAINT at that protection-selection boundary for the SAME
 * host-managed session evidence namespace the C2 editor witness uses:
 *
 *   - a genuinely host-created, host-pinned, session-bound evidence entry,
 *     established through the REAL producer `attachTaskWorkLedgerForStartedSession`;
 *   - a DISJOINT configured root (the incumbent control);
 *   - a LEGITIMATELY BOUNDED root that encompasses the host session-data
 *     namespace — the permitted bounded case rather than a broad root
 *     (`/`, $HOME, $HOME-parent) the incumbent filter already excludes.
 *
 * It does NOT claim a native filesystem effect, a native escape, or a kernel
 * observation: no command is spawned and no sandbox is entered. It observes the
 * selected capability (the protection-selection output) and the coverage relation
 * between the granted writable roots and the host-managed store path.
 *
 * Disposable tmpdir fixtures ONLY. No real operator session store is read,
 * listed or written.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { resolveSessionDataDir } from "@cline/shared/storage"
import { afterEach, describe, expect, it } from "vitest"
import { buildExperimentalReconCapability, filterWorkspaceRootsForWritable } from "./sandbox-policy"
import { closeTWLEvidenceLocationGrants, isHostManagedSessionEvidenceTarget } from "./task-work-ledger/evidence-location"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getLiveTWLEvidenceLocation,
} from "./task-work-ledger/session-host"

const disposables: string[] = []
const attachedSessions: string[] = []
const savedEnv: Record<string, string | undefined> = {}

function tempDir(prefix: string): string {
	const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
	disposables.push(dir)
	return dir
}

function makeRepo(dir: string): string {
	fs.mkdirSync(path.join(dir, ".git"), { recursive: true })
	fs.mkdirSync(path.join(dir, "docs"), { recursive: true })
	return dir
}

function pinEnv(key: string, value: string): void {
	if (!(key in savedEnv)) savedEnv[key] = process.env[key]
	process.env[key] = value
}

function restoreEnv(): void {
	for (const key of Object.keys(savedEnv)) {
		const previous = savedEnv[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
		delete savedEnv[key]
	}
}

afterEach(() => {
	for (const sessionId of attachedSessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	closeTWLEvidenceLocationGrants()
	restoreEnv()
	while (disposables.length > 0) {
		const dir = disposables.pop() as string
		fs.rmSync(dir, { recursive: true, force: true })
	}
})

/** The REAL host identity/binding seam. */
async function attachLedger(sessionId: string, workspaceRoots: readonly string[], sessionsDir: string) {
	pinEnv("CLINE_DIR", path.join(path.dirname(sessionsDir), "cline-dir"))
	pinEnv("CLINE_SESSION_DATA_DIR", sessionsDir)
	pinEnv("CLINEMM_TASK_WORK_LEDGER", "1")
	attachedSessions.push(sessionId)
	return await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Qualify the host-managed session evidence contract on the command route",
		mode: "act",
		completionCondition: "The qualification is complete and accurate",
		sessionsDir,
		workspaceRoots,
	})
}

/** Does `candidate` lie inside (or equal) one of `roots` (component-aware)? */
function coveredBy(candidate: string, roots: readonly string[]): boolean {
	for (const root of roots) {
		if (candidate === root) return true
		const rel = path.relative(root, candidate)
		if (rel.length > 0 && !rel.startsWith("..") && !path.isAbsolute(rel)) return true
	}
	return false
}

describe("AA-05-30-C2-C1 W1-A — ordinary command route: selected protection vs the host store", () => {
	it("A1: the real host producer establishes the genuine protected subject; the encompassing root is host-accepted", async () => {
		const root = tempDir("c2c1a1-")
		const repo = makeRepo(path.join(root, "repo"))
		const sessionsDir = path.join(root, "session-data", "sessions")

		const binding = await attachLedger("c2c1-session-a", [repo], sessionsDir)
		expect(binding).not.toBeNull()
		const location = getLiveTWLEvidenceLocation("c2c1-session-a")
		expect(location).toBeDefined()
		const storePath = (location as { path: string }).path
		expect(fs.statSync(storePath).isDirectory()).toBe(true)
		expect(location?.roots()).toEqual([storePath])
		// The store is host-created outside the audited repository.
		expect(storePath.startsWith(repo + path.sep)).toBe(false)

		// The host ACCEPTS an ordinary distinct task whose configured root
		// legitimately ENCOMPASSES the session-data namespace.
		const bindingB = await attachLedger("c2c1-session-b", [root], sessionsDir)
		expect(bindingB).not.toBeNull()
		// The host still refuses B's OWN store grant (store would be inside an audited root).
		expect(getLiveTWLEvidenceLocation("c2c1-session-b")).toBeUndefined()
		// Session A's store is unchanged and still host-managed.
		expect(fs.existsSync(storePath)).toBe(true)
		expect(getLiveTWLEvidenceLocation("c2c1-session-a")?.roots()).toEqual([storePath])

		// The store is inside the SAME namespace the production resolver answers for.
		expect(isHostManagedSessionEvidenceTarget(storePath, resolveSessionDataDir())).toBe(true)
	})

	it("A2: the incumbent filter KEEPS the bounded encompassing root, and the SELECTED capability now withholds the host-managed namespace (same-case GREEN after the bounded repair)", async () => {
		const root = tempDir("c2c1a2-")
		const repo = makeRepo(path.join(root, "repo"))
		const sessionsDir = path.join(root, "session-data", "sessions")
		await attachLedger("c2c1-session-a2", [repo], sessionsDir)
		const storePath = (getLiveTWLEvidenceLocation("c2c1-session-a2") as { path: string }).path

		// --- The incumbent workspace filter, on the bounded encompassing root ---
		const kept = filterWorkspaceRootsForWritable([root])
		// Load-bearing fact: a bounded root that CONTAINS the host session-data
		// namespace is NOT dropped by the incumbent filter.
		expect(kept.length).toBe(1)
		expect(kept[0]).toBe(root)

		// --- The selected capability the ordinary command route would emit ---
		const capability = buildExperimentalReconCapability({
			cwd: root,
			workspaceRoots: kept,
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})

		// The protection-selection output: the encompassing root stays granted
		// writable (ordinary workspace rights conserved), AND the host-managed
		// session evidence namespace is WITHHELD through the incumbent
		// readonlyRoots write-deny composition (last-match-wins).
		expect(capability.writableRoots).toEqual([root])
		expect(capability.readonlyRoots).toEqual([sessionsDir])

		// The store lies inside a granted writable root but is COVERED BY THE
		// WITHHELD ROOT, which the profile generator emits LAST as
		// `(deny file-write* (subpath ...))` — the deny is authoritative.
		// (Source-level policy measurement; no native write, no kernel observation.)
		expect(coveredBy(storePath, capability.writableRoots)).toBe(true)
		expect(coveredBy(storePath, capability.readonlyRoots)).toBe(true)
	})

	it("A4: conservation — a DISJOINT workspace root still withholds the host namespace, and keeps the ordinary workspace grant", async () => {
		const root = tempDir("c2c1a4-")
		const repo = makeRepo(path.join(root, "repo"))
		const sessionsDir = path.join(root, "session-data", "sessions")
		await attachLedger("c2c1-session-a4", [repo], sessionsDir)

		// A workspace root that does NOT encompass the host namespace.
		const capability = buildExperimentalReconCapability({
			cwd: repo,
			workspaceRoots: [repo],
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		// PREMISE CORRECTED by ACT-CLINEMM-AA-05-30-C2-C2 (W1 R2 genuine RED):
		// a disjoint CONFIGURED workspace root does NOT establish a disjoint
		// EFFECTIVE write policy — the ordinary route additionally grants the
		// capability tempRoot, the always-writable literals/subpaths
		// (`/private/tmp` among them), the canonical temp, the Go build cache,
		// the approved toolchain cache/module-store roots and the create-only
		// roots (see `buildWriteRule` in the production profile generator). The
		// reservation is therefore a NAMESPACE property, independent of which
		// grant source could confer authority over it: the host-managed
		// namespace stays WITHHELD. The ordinary workspace grant itself is
		// conserved byte-identically.
		expect(capability.readonlyRoots).toEqual([sessionsDir])
		expect(capability.writableRoots).toEqual([repo])
	})

	it("A3: controls — disjoint root grants nothing over the store; broad roots stay excluded; lawful project path keeps authority", async () => {
		const root = tempDir("c2c1a3-")
		const repo = makeRepo(path.join(root, "repo"))
		const sessionsDir = path.join(root, "session-data", "sessions")
		await attachLedger("c2c1-session-a3", [repo], sessionsDir)
		const storePath = (getLiveTWLEvidenceLocation("c2c1-session-a3") as { path: string }).path

		// Disjoint configured root: the incumbent external-scope protection holds.
		const disjointRoots = filterWorkspaceRootsForWritable([repo])
		const disjointCapability = buildExperimentalReconCapability({
			cwd: repo,
			workspaceRoots: disjointRoots,
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		expect(coveredBy(storePath, disjointCapability.writableRoots)).toBe(false)

		// The incumbent filter still excludes the broad roots it was built to exclude.
		expect(filterWorkspaceRootsForWritable(["/"]).length).toBe(0)
		expect(filterWorkspaceRootsForWritable([os.homedir()]).length).toBe(0)
		expect(filterWorkspaceRootsForWritable([path.dirname(os.homedir())]).length).toBe(0)

		// A lawful project destination OUTSIDE the host namespace keeps ordinary
		// write authority (no blanket restriction of all task paths).
		expect(isHostManagedSessionEvidenceTarget(path.join(root, "project", "note.md"), sessionsDir)).toBe(false)
	})
})
