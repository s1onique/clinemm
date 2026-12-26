/**
 * ACT-CLINEMM-AA-05-30-C2-C2-RESERVATION-EXACTNESS-AND-DIRECT-CORRESPONDENCE-CLOSURE-01.
 *
 * W1 — GENUINE RED WITNESSES for the two candidate production defects.
 *
 * R1 — component-aware geometry. `reservedHostSessionEvidenceRoots`
 * (apps/vscode/src/sdk/sandbox-policy.ts) classifies containment with
 * `relative(...).startsWith("..")`, a PREFIX test on a path string rather than a
 * test on the first PATH COMPONENT. An ordinary directory whose name merely
 * BEGINS with two dots (`..sessions`, `..proj`) is therefore misclassified as
 * EXTERNAL, so the host-managed session evidence namespace is SILENTLY NOT
 * RESERVED even though a granted writable root covers it.
 *
 * R2 — complete effective grant composition. The reservation consults ONLY
 * `input.workspaceRoots`. The Seatbelt write policy the ordinary route actually
 * emits (buildWriteRule) additionally grants: the capability tempRoot, the
 * always-writable literals, canonical `/tmp` (realpath -> `/private/tmp`), the
 * Go build cache, the approved toolchain cache / module-store roots, and the
 * create-only roots. A DISJOINT workspace therefore does NOT establish a
 * disjoint effective write policy.
 *
 * WHAT THIS MEASURES and what it does NOT claim
 * ---------------------------------------------
 *  - the protected subject is established by the REAL host producer
 *    (`attachTaskWorkLedgerForStartedSession`) with a disposable fixture
 *    session-data namespace (`CLINE_SESSION_DATA_DIR`);
 *  - the ordinary task root/grant is obtained from the REAL selection path
 *    (`filterWorkspaceRootsForWritable` -> `buildExperimentalReconCapability`);
 *  - the effective write policy is observed by rendering the REAL profile
 *    (`generateSeatbeltProfile`) — no fabricated capability, no hand-made policy;
 *  - NO command is spawned and NO sandbox is entered. This is a SOURCE-LEVEL
 *    SELECTED-POLICY measurement, not a native write and not an OS observation.
 *
 * Disposable tmpdir fixtures ONLY. No real operator session store is read,
 * listed or written.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { buildExperimentalReconCapability, filterWorkspaceRootsForWritable } from "./sandbox-policy"
import { closeTWLEvidenceLocationGrants } from "./task-work-ledger/evidence-location"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getLiveTWLEvidenceLocation,
} from "./task-work-ledger/session-host"
// The REAL profile producer (the effective Seatbelt write policy).
import { generateSeatbeltProfile } from "../../../../sdk/packages/core/src/runtime/sandbox/macos/seatbelt-profile"

const disposables: string[] = []
const attachedSessions: string[] = []
const savedEnv: Record<string, string | undefined> = {}

function tempDir(prefix: string): string {
	const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
	disposables.push(dir)
	return dir
}

/** A fixture dir under the canonical `/tmp` grant (`/private/tmp` on darwin). */
function tempDirUnderSystemTmp(prefix: string): string {
	const canonicalTmp = fs.realpathSync("/tmp")
	const dir = fs.realpathSync(fs.mkdtempSync(path.join(canonicalTmp, prefix)))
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
		objective: "Qualify exact reservation of the host-managed session evidence namespace",
		mode: "act",
		completionCondition: "The qualification is complete and accurate",
		sessionsDir,
		workspaceRoots,
	})
}

/**
 * COMPONENT-AWARE containment — the independently correct relation.
 * Mirrors the incumbent `isStrictlyInside` (evidence-location.ts): the FIRST
 * path component must be exactly `..` for a path to escape. A component that
 * merely BEGINS with dots is an ordinary descendant.
 */
function isStrictDescendantOf(root: string, candidate: string): boolean {
	const rel = path.relative(root, candidate)
	if (rel.length === 0) return false
	if (path.isAbsolute(rel)) return false
	return rel.split(path.sep)[0] !== ".."
}

function covers(candidate: string, root: string): boolean {
	return candidate === root || isStrictDescendantOf(root, candidate)
}

/** Extract the `(subpath "...")` / `(literal "...")` entries of the write allow rule. */
function writeAllowSubpaths(profile: string): string[] {
	const start = profile.indexOf("(allow file-write*")
	if (start < 0) return []
	// The allow block ends at the first line that closes it.
	let depth = 0
	let end = start
	for (let i = start; i < profile.length; i++) {
		if (profile[i] === "(") depth += 1
		else if (profile[i] === ")") {
			depth -= 1
			if (depth === 0) {
				end = i + 1
				break
			}
		}
	}
	const block = profile.slice(start, end)
	const out: string[] = []
	const re = /\((?:subpath|literal) "((?:[^"\\]|\\.)*)"\)/g
	for (let m = re.exec(block); m !== null; m = re.exec(block)) out.push(m[1].replace(/\\(.)/g, "$1"))
	return out
}

/** Extract the `(deny file-write* (subpath "..."))` entries (the authoritative denies). */
function writeDenySubpaths(profile: string): string[] {
	const out: string[] = []
	const re = /\(deny file-write\* \(subpath "((?:[^"\\]|\\.)*)"\)\)/g
	for (let m = re.exec(profile); m !== null; m = re.exec(profile)) out.push(m[1].replace(/\\(.)/g, "$1"))
	return out
}

describe("AA-05-30-C2-C2 W1 — R1 component-aware reservation geometry", () => {
	it("R1-D1 RED: a granted root that CONTAINS the namespace through an ordinary '..'-prefixed component must reserve the namespace", async () => {
		const root = tempDir("c2c2r1a-")
		const repo = makeRepo(path.join(root, "repo"))
		// The host session-data namespace: an ordinary directory whose NAME begins
		// with two dots inside the granted root. `..sessions` is NOT `..`.
		const sessionsDir = path.join(root, "..sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })

		const binding = await attachLedger("c2c2r1-session-a", [repo], sessionsDir)
		expect(binding).not.toBeNull()
		const location = getLiveTWLEvidenceLocation("c2c2r1-session-a")
		expect(location).toBeDefined()
		const storePath = (location as { path: string }).path
		expect(fs.statSync(storePath).isDirectory()).toBe(true)

		// The component-aware relation says the store IS inside the granted root.
		expect(covers(storePath, root)).toBe(true)
		expect(isStrictDescendantOf(root, sessionsDir)).toBe(true)

		// The REAL ordinary selection path, on the host-accepted root.
		const kept = filterWorkspaceRootsForWritable([root])
		expect(kept).toEqual([root])
		const capability = buildExperimentalReconCapability({
			cwd: root,
			workspaceRoots: kept,
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})

		// Ordinary workspace rights are conserved.
		expect(capability.writableRoots).toEqual([root])

		// REQUIRED: the host-managed namespace must be withheld (write-denied).
		// RED: the prefix test classifies `..sessions` as EXTERNAL, so nothing
		// is withheld and the granted writable root confers authority over it.
		expect(capability.readonlyRoots).toEqual([fs.realpathSync(sessionsDir)])
		expect(covers(storePath, root)).toBe(true)
	})

	it("R1-D2 RED: a granted root that IS INSIDE the namespace through an ordinary '..'-prefixed component must reserve the namespace", async () => {
		const base = tempDir("c2c2r1b-")
		const repo = makeRepo(path.join(base, "repo"))
		const sessionsDir = path.join(base, "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		// A granted root that is INSIDE the namespace, whose name begins with dots.
		const insideRoot = path.join(sessionsDir, "..proj")
		fs.mkdirSync(insideRoot, { recursive: true })

		const binding = await attachLedger("c2c2r1-session-b", [repo], sessionsDir)
		expect(binding).not.toBeNull()
		const storePath = (getLiveTWLEvidenceLocation("c2c2r1-session-b") as { path: string }).path
		void storePath

		// Component-aware: the granted root is a strict descendant of the namespace.
		expect(isStrictDescendantOf(sessionsDir, insideRoot)).toBe(true)

		const kept = filterWorkspaceRootsForWritable([insideRoot])
		expect(kept).toEqual([insideRoot])
		const capability = buildExperimentalReconCapability({
			cwd: insideRoot,
			workspaceRoots: kept,
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		expect(capability.writableRoots).toEqual([insideRoot])

		// REQUIRED: the whole namespace is withheld (both directions).
		expect(capability.readonlyRoots).toEqual([fs.realpathSync(sessionsDir)])
	})

	it("R1-C1 control: equality is reserved, disjoint emits nothing, a lawful sibling keeps authority", async () => {
		const base = tempDir("c2c2r1c-")
		const repo = makeRepo(path.join(base, "repo"))
		const sessionsDir = path.join(base, "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })

		await attachLedger("c2c2r1-session-c", [repo], sessionsDir)

		// Equality: a granted root that IS the namespace is already withheld.
		const eqCapability = buildExperimentalReconCapability({
			cwd: sessionsDir,
			workspaceRoots: filterWorkspaceRootsForWritable([sessionsDir]),
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		expect(eqCapability.readonlyRoots).toEqual([fs.realpathSync(sessionsDir)])

		// Disjoint workspace (C2-C2 corrected premise): a disjoint workspace root
		// does NOT establish a disjoint EFFECTIVE write policy, so the host
		// namespace is STILL withheld — the reservation is a NAMESPACE property,
		// independent of which grant source could confer authority over it. The
		// ordinary workspace grant itself is conserved unchanged.
		const disjointCapability = buildExperimentalReconCapability({
			cwd: repo,
			workspaceRoots: filterWorkspaceRootsForWritable([repo]),
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		expect(disjointCapability.readonlyRoots).toEqual([fs.realpathSync(sessionsDir)])
		expect(disjointCapability.writableRoots).toEqual([repo])

		// A lawful sibling project destination keeps ordinary write authority.
		const sibling = path.join(base, "project")
		fs.mkdirSync(sibling, { recursive: true })
		expect(isStrictDescendantOf(sessionsDir, sibling)).toBe(false)
		expect(isStrictDescendantOf(sibling, sessionsDir)).toBe(false)
	})
})

describe("AA-05-30-C2-C2 W1 — R2 complete effective writable-authority composition", () => {
	it("R2-D1 RED: a DISJOINT workspace root does not make an always-writable grant disjoint from the namespace", async () => {
		// The workspace root the host grants: a bounded project root, DISJOINT
		// from the host namespace.
		const repoBase = tempDir("c2c2r2ws-")
		const repo = makeRepo(path.join(repoBase, "repo"))

		// The host session-data namespace: under the canonical `/tmp` grant the
		// profile generator ALWAYS emits (`realpathSync("/tmp")`).
		const nsBase = tempDirUnderSystemTmp("c2c2r2ns-")
		const sessionsDir = path.join(nsBase, "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })

		const binding = await attachLedger("c2c2r2-session-a", [repo], sessionsDir)
		expect(binding).not.toBeNull()
		const storePath = (getLiveTWLEvidenceLocation("c2c2r2-session-a") as { path: string }).path
		expect(fs.statSync(storePath).isDirectory()).toBe(true)

		// The configured workspace root is genuinely DISJOINT from the namespace.
		expect(isStrictDescendantOf(repo, sessionsDir)).toBe(false)
		expect(isStrictDescendantOf(sessionsDir, repo)).toBe(false)
		expect(storePath === repo || isStrictDescendantOf(repo, storePath)).toBe(false)

		// The REAL selection path on the disjoint root.
		const capability = buildExperimentalReconCapability({
			cwd: repo,
			workspaceRoots: filterWorkspaceRootsForWritable([repo]),
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		// The reservation is a NAMESPACE property (corrected premise): the host
		// namespace is withheld even when the configured workspace root is
		// disjoint, because the EFFECTIVE write policy is not disjoint.
		expect(capability.readonlyRoots).toEqual([fs.realpathSync(sessionsDir)])

		// The REAL effective write policy the ordinary route would emit.
		const profile = generateSeatbeltProfile(capability, { denyReadSubpaths: capability.denyReadSubpaths })
		const allows = writeAllowSubpaths(profile)
		const denies = writeDenySubpaths(profile)

		// An effective ALLOW grant covers the protected namespace...
		const coveringAllows = allows.filter((p) => covers(storePath, p))
		expect(coveringAllows.length).toBeGreaterThan(0)

		// ...and NO authoritative deny withholds it.
		const coveringDenies = denies.filter((p) => covers(storePath, p) || covers(p, storePath))
		// RED: the effective policy grants write authority over the host-managed
		// namespace with no covering deny.
		expect(coveringDenies.length).toBeGreaterThan(0)
	})

	it("R2-C1 control: ordinary lawful destinations and the disjoint effective-policy control are conserved", async () => {
		// A namespace OUTSIDE every always-writable grant, with a disjoint workspace
		// root: the workspace-only reservation emits nothing (conservation), and
		// ordinary lawful destinations stay writable.
		const base = tempDir("c2c2r2c-")
		const repo = makeRepo(path.join(base, "repo"))
		const sessionsDir = path.join(base, "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		await attachLedger("c2c2r2-session-c", [repo], sessionsDir)
		void getLiveTWLEvidenceLocation("c2c2r2-session-c")

		const capability = buildExperimentalReconCapability({
			cwd: repo,
			workspaceRoots: filterWorkspaceRootsForWritable([repo]),
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		const profile = generateSeatbeltProfile(capability, { denyReadSubpaths: capability.denyReadSubpaths })
		const allows = writeAllowSubpaths(profile)

		// Ordinary project destination inside the granted root stays writable.
		const projectDir = path.join(repo, "docs")
		expect(allows.some((p) => covers(projectDir, p))).toBe(true)
	})
})
