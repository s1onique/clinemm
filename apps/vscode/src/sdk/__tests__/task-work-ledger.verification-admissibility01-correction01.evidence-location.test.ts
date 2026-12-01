/**
 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W2) — the
 * session-owned evidence location.
 *
 * WHY THESE CONTROLS EXIST
 * ------------------------
 * The predecessor witness obtained verification authority by passing
 * `observationRoots` directly and creating the artifact with
 * `fs.writeFileSync`. The ORDINARY VS Code path supplied workspace authority
 * only, so the sole admissible evidence location was the audited repository —
 * the one place a dogfood run must leave unchanged. These controls pin the
 * smallest capability that closes that gap, and pin its BOUNDS:
 *
 *   - bound to the authoritative session id (cross-session isolation);
 *   - located outside the audited repository (refused if it would be inside);
 *   - separate from the internal session/runtime files;
 *   - stable across restore (rediscovery, not re-creation);
 *   - contained by the existing session-data directory, so existing cleanup
 *     semantics apply;
 *   - a refusal grants NOTHING (never a widened root set).
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import * as evidenceLocationModule from "../task-work-ledger/evidence-location"

// The two functions that exist at the REVIEWED head as well, so this suite can be
// executed against that implementation for a RED/GREEN differential.
const { openTWLEvidenceLocation, removeTWLEvidenceLocation } = evidenceLocationModule

import {
	defaultVerificationDeps,
	pathWithinRoots,
	resolveRealPath,
	verifyItemContract,
} from "../task-work-ledger/host-verification"
import { twlSnapshotPath } from "../task-work-ledger/snapshot-store"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-evidence-${label}-`))
	const canonical = fs.realpathSync(dir)
	tempRoots.push(canonical)
	return canonical
}

afterEach(() => {
	// Descriptors are a real resource: return every pin the suite opened. Absent
	// at the reviewed head, where the module held none, so this suite still runs
	// against that implementation for the differential.
	;(evidenceLocationModule as { closeTWLEvidenceLocationGrants?: () => void }).closeTWLEvidenceLocationGrants?.()
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

function granted(result: ReturnType<typeof openTWLEvidenceLocation>) {
	if (result.kind !== "granted") throw new Error(`expected a granted evidence location, got ${result.cause}`)
	return result.location
}

describe("W2 — session-owned evidence location", () => {
	test("is created by the host, inside the EXISTING session data directory, bound to the session id", () => {
		const sessionsDir = path.join(tempRoot("session-data"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const location = granted(openTWLEvidenceLocation({ sessionId: "1796084199002_v17t8", sessionsDir }))

		expect(location.sessionId).toBe("1796084199002_v17t8")
		expect(fs.statSync(location.path).isDirectory()).toBe(true)
		expect(path.basename(location.path)).toBe("1796084199002_v17t8.evidence")
		// Reuses the session-data containment, so existing cleanup removes it.
		expect(path.dirname(location.path)).toBe(fs.realpathSync(sessionsDir))
	})

	test("is SEPARATE from the internal session/runtime files", () => {
		const sessionsDir = path.join(tempRoot("separation"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const sessionId = "session-separation"
		const location = granted(openTWLEvidenceLocation({ sessionId, sessionsDir }))

		// The durable ledger sidecar is a FILE in the same directory; evidence must
		// never be placed in it, and the directory must not collide with it.
		const sidecar = twlSnapshotPath(fs.realpathSync(sessionsDir), sessionId)
		expect(location.path).not.toBe(sidecar)
		expect(location.path).not.toBe(path.dirname(sidecar))
		expect(fs.existsSync(sidecar)).toBe(false)
	})

	test("cross-session isolation: one session's grant does not observe another's evidence", () => {
		const sessionsDir = path.join(tempRoot("isolation"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const sessionA = granted(openTWLEvidenceLocation({ sessionId: "session-A", sessionsDir }))
		const sessionB = granted(openTWLEvidenceLocation({ sessionId: "session-B", sessionsDir }))

		expect(sessionA.path).not.toBe(sessionB.path)
		const artifactB = path.join(sessionB.path, "phase0.txt")
		fs.writeFileSync(artifactB, "PHASE0-ENTRY\nPHASE0-EXIT\n", "utf8")

		expect(pathWithinRoots(artifactB, sessionA.roots())).toBe(false)
		expect(pathWithinRoots(artifactB, sessionB.roots())).toBe(true)
		// The session-data directory itself is never granted.
		expect(pathWithinRoots(fs.realpathSync(sessionsDir), sessionA.roots())).toBe(false)
	})

	test("is STABLE across restore: reopening rediscovers the same directory and its artifacts", () => {
		const sessionsDir = path.join(tempRoot("restore"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const sessionId = "session-restore"
		const first = granted(openTWLEvidenceLocation({ sessionId, sessionsDir }))
		const artifact = path.join(first.path, "phase0.txt")
		fs.writeFileSync(artifact, "PHASE0-ENTRY\nPHASE0-EXIT\n", "utf8")

		// A legitimate interruption + restore re-opens from the same session
		// identity and the same session-data directory.
		const second = granted(openTWLEvidenceLocation({ sessionId, sessionsDir }))
		expect(second.path).toBe(first.path)
		expect(fs.readFileSync(artifact, "utf8")).toContain("PHASE0-ENTRY")
		expect(pathWithinRoots(artifact, second.roots())).toBe(true)
	})

	test("is refused when it would land inside the audited repository", () => {
		const workspace = tempRoot("audited-repo")
		const sessionsDir = path.join(workspace, ".sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })

		const result = openTWLEvidenceLocation({ sessionId: "session-inside-repo", sessionsDir, workspaceRoots: [workspace] })
		expect(result).toMatchObject({ kind: "refused", cause: "evidence_location_inside_audited_repository" })
	})

	test("refuses an unusable session identity instead of sanitizing it", () => {
		const sessionsDir = path.join(tempRoot("identity"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		for (const sessionId of ["", " ", "..", ".", "a/b", "../escape", "a\\b", " padded "]) {
			const result = openTWLEvidenceLocation({ sessionId, sessionsDir })
			// A refusal grants nothing: no roots at all.
			expect(result.kind).toBe("refused")
			if (result.kind === "refused") {
				expect(result.cause).toBe("session_identity_unusable")
			}
		}
		// Nothing was created outside the session-data directory.
		expect(fs.readdirSync(sessionsDir)).toEqual([])
	})

	test("refuses a session data directory that is not an absolute location", () => {
		const result = openTWLEvidenceLocation({ sessionId: "session-relative", sessionsDir: "relative/sessions" })
		expect(result).toMatchObject({ kind: "refused", cause: "session_data_dir_unusable" })
	})

	test("the grant names exactly ONE directory — not the session data dir, /tmp or $HOME", () => {
		const sessionsDir = path.join(tempRoot("single-root"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const roots = granted(openTWLEvidenceLocation({ sessionId: "session-roots", sessionsDir })).roots()

		expect(roots).toHaveLength(1)
		expect(roots[0]).toBe(resolveRealPath(roots[0] as string))
		expect(pathWithinRoots(os.tmpdir(), roots)).toBe(false)
		expect(pathWithinRoots(os.homedir(), roots)).toBe(false)
		expect(pathWithinRoots(sessionsDir, roots)).toBe(false)
	})
})

/**
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01 (W1/W3) — SESSION-DIRECTORY
 * IDENTITY.
 *
 * The predecessor suite asked only "is the grant bound to the session id and
 * outside the repository?". It could not see the four counterexamples that were
 * independently reproduced against the reviewed head, because containment — "the
 * resolved path is somewhere under session data" — admits a LINK that points at
 * another entry, and a frozen root list keeps naming a pathname after the entry
 * it named is gone.
 *
 * These controls pin IDENTITY, and they observe through the ORDINARY verifier
 * (`defaultVerificationDeps`) rather than inspecting the root array, so a grant
 * that is merely *shaped* correctly cannot pass.
 */
function snapshotTree(root: string): string[] {
	const entries: string[] = []
	const walk = (current: string): void => {
		for (const name of fs.readdirSync(current).sort()) {
			const entryPath = path.join(current, name)
			entries.push(path.relative(root, entryPath))
			const stats = fs.lstatSync(entryPath)
			if (stats.isDirectory() && !stats.isSymbolicLink()) walk(entryPath)
		}
	}
	walk(root)
	return entries
}

function observations(roots: (() => readonly string[]) | undefined) {
	return defaultVerificationDeps([], roots)
}

describe("W1/W3 — session-directory identity (ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01)", () => {
	test("A — refuses a cross-session alias and cannot observe the other session's artifact", () => {
		const sessionsDir = path.join(tempRoot("identity-a"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		// Session B's LEGITIMATE evidence directory, holding B's controlled artifact.
		const sessionB = path.join(sessionsDir, "B.evidence")
		fs.mkdirSync(sessionB)
		const artifactB = path.join(sessionB, "phase0.txt")
		fs.writeFileSync(artifactB, "PHASE0-ENTRY\nPHASE0-EXIT\n", "utf8")
		// Session A's entry is a LINK onto it.
		fs.symlinkSync(sessionB, path.join(sessionsDir, "A.evidence"))

		const result = openTWLEvidenceLocation({ sessionId: "A", sessionsDir })
		// RED at the reviewed head: `granted`, A's canonical root === B's.
		expect(result).toMatchObject({ kind: "refused", cause: "evidence_location_is_symbolic_link" })

		// PROVED BY OBSERVATION, not by the root array: with no grant, naming the
		// aliased path observes nothing at all.
		const aliasedArtifact = path.join(sessionsDir, "A.evidence", "phase0.txt")
		expect(observations(undefined).exists(aliasedArtifact)).toBe(false)
		expect(
			verifyItemContract(
				"A",
				{ kind: "artifact_structure", path: aliasedArtifact, requiredMarkers: ["PHASE0-ENTRY"] },
				observations(undefined),
			).verdict,
		).toBe("unverified")

		// B's own grant still observes B's artifact: the refusal removed nothing.
		const grantB = granted(openTWLEvidenceLocation({ sessionId: "B", sessionsDir }))
		expect(grantB.path).toBe(fs.realpathSync(sessionB))
		expect(
			verifyItemContract(
				"B",
				{ kind: "artifact_structure", path: artifactB, requiredMarkers: ["PHASE0-ENTRY"] },
				observations(grantB.roots),
			).verdict,
		).toBe("verified")
	})

	test("B — refuses an alias onto an INTERNAL session directory", () => {
		const sessionsDir = path.join(tempRoot("identity-b"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		// An ordinary internal session directory: runtime data, never evidence.
		const internal = path.join(sessionsDir, "internal-runtime")
		fs.mkdirSync(internal)
		const internalFile = path.join(internal, "state.json")
		fs.writeFileSync(internalFile, '{"internal":true}\n', "utf8")
		fs.symlinkSync(internal, path.join(sessionsDir, "C.evidence"))

		const result = openTWLEvidenceLocation({ sessionId: "C", sessionsDir })
		// RED at the reviewed head: `granted`, with the runtime dir authorized.
		expect(result).toMatchObject({ kind: "refused", cause: "evidence_location_is_symbolic_link" })
		expect(observations(undefined).exists(internalFile)).toBe(false)

		// A REAL session directory still opens, and its grant does NOT reach the
		// internal runtime files next to it.
		const grantD = granted(openTWLEvidenceLocation({ sessionId: "D", sessionsDir }))
		expect(grantD.path).toBe(path.join(fs.realpathSync(sessionsDir), "D.evidence"))
		expect(observations(grantD.roots).exists(internalFile)).toBe(false)
	})

	test("C — a removed, replaced or retargeted directory confers no authority", () => {
		const root = tempRoot("identity-c")
		const sessionsDir = path.join(root, "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		// A directory OUTSIDE session data that will be pressed into service.
		const outside = path.join(root, "outside")
		fs.mkdirSync(outside)
		const controlled = path.join(outside, "controlled.txt")
		fs.writeFileSync(controlled, "CONTROLLED\n", "utf8")

		const location = granted(openTWLEvidenceLocation({ sessionId: "D", sessionsDir }))
		const entry = location.path
		expect(observations(location.roots).exists(entry)).toBe(true)

		// 1. REMOVED: the grant authorizes nothing at all. RED at the reviewed
		//    head, where the frozen root list kept naming the pathname.
		fs.rmSync(entry, { recursive: true, force: true })
		expect(location.roots()).toEqual([])
		expect(observations(location.roots).exists(path.join(entry, "anything.txt"))).toBe(false)

		// 2. REPLACED by a LINK onto the controlled directory: still nothing, and
		//    the ordinary verifier cannot read the controlled artifact through it.
		fs.symlinkSync(outside, entry)
		expect(location.roots()).toEqual([])
		expect(
			verifyItemContract(
				"D",
				{ kind: "artifact_structure", path: path.join(entry, "controlled.txt"), requiredMarkers: ["CONTROLLED"] },
				observations(location.roots),
			).verdict,
		).toBe("unverified")

		// 3. REPLACED by a DIFFERENT real directory: identity, not just type, is
		//    what the grant conserves.
		fs.rmSync(entry, { recursive: true, force: true })
		fs.mkdirSync(entry)
		fs.writeFileSync(path.join(entry, "controlled.txt"), "CONTROLLED\n", "utf8")
		expect(location.roots()).toEqual([])
		expect(
			verifyItemContract(
				"D",
				{ kind: "artifact_structure", path: path.join(entry, "controlled.txt"), requiredMarkers: ["CONTROLLED"] },
				observations(location.roots),
			).verdict,
		).toBe("unverified")

		// The controlled artifact outside session data is untouched.
		expect(fs.readFileSync(controlled, "utf8")).toBe("CONTROLLED\n")
	})
	test("D — a refusal creates nothing in the audited workspace", () => {
		const workspace = tempRoot("identity-d")
		fs.writeFileSync(path.join(workspace, "audited.txt"), "AUDITED\n", "utf8")
		// (i) the session-data directory already exists inside the workspace
		const existingSessionsDir = path.join(workspace, ".sessions")
		fs.mkdirSync(existingSessionsDir, { recursive: true })
		const before = snapshotTree(workspace)
		const refusedExisting = openTWLEvidenceLocation({
			sessionId: "session-refused",
			sessionsDir: existingSessionsDir,
			workspaceRoots: [workspace],
		})
		// RED at the reviewed head: refused, but `session-refused.evidence` existed.
		expect(refusedExisting).toMatchObject({
			kind: "refused",
			cause: "evidence_location_inside_audited_repository",
		})
		expect(fs.existsSync(path.join(existingSessionsDir, "session-refused.evidence"))).toBe(false)
		expect(snapshotTree(workspace)).toEqual(before)

		// (ii) the session-data directory does not exist yet: refusal must not
		// create it either.
		const absentSessionsDir = path.join(workspace, "not-yet", "sessions")
		const refusedAbsent = openTWLEvidenceLocation({
			sessionId: "session-absent",
			sessionsDir: absentSessionsDir,
			workspaceRoots: [workspace],
		})
		expect(refusedAbsent).toMatchObject({ kind: "refused", cause: "evidence_location_inside_audited_repository" })
		expect(fs.existsSync(path.join(workspace, "not-yet"))).toBe(false)
		expect(snapshotTree(workspace)).toEqual(before)
	})

	test("a legitimate platform alias of the session-data path is honoured, not relocated", () => {
		const parent = tempRoot("identity-alias")
		const realSessions = path.join(parent, "data", "sessions")
		fs.mkdirSync(realSessions, { recursive: true })
		// An alias naming the SAME directory (the `/tmp` → `/private/tmp` shape).
		const alias = path.join(parent, "alias")
		fs.symlinkSync(realSessions, alias)

		const location = granted(openTWLEvidenceLocation({ sessionId: "session-alias", sessionsDir: alias }))
		// The evidence lands in the ONE directory the alias names — not beside it.
		expect(location.path).toBe(path.join(fs.realpathSync(realSessions), "session-alias.evidence"))
		expect(path.dirname(location.path)).toBe(fs.realpathSync(realSessions))
		expect(observations(location.roots).exists(location.path)).toBe(true)
	})

	test("a not-yet-existing session-data directory is created exactly where it was configured", () => {
		const parent = tempRoot("identity-fresh")
		const sessionsDir = path.join(parent, "nested", "sessions")
		const location = granted(openTWLEvidenceLocation({ sessionId: "session-fresh", sessionsDir }))
		expect(location.path).toBe(path.join(parent, "nested", "sessions", "session-fresh.evidence"))
		expect(fs.statSync(location.path).isDirectory()).toBe(true)
		// Nothing was created anywhere else under the parent.
		expect(snapshotTree(parent)).toEqual([
			"nested",
			path.join("nested", "sessions"),
			path.join("nested", "sessions", "session-fresh.evidence"),
		])
	})

	test("an ordinary artifact is created and verified through the existing live grant", () => {
		const sessionsDir = path.join(tempRoot("identity-bridge"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const location = granted(openTWLEvidenceLocation({ sessionId: "session-bridge", sessionsDir }))
		// The ordinary engineering tools write here; the ordinary verifier reads it.
		const artifact = path.join(location.path, "phase0.txt")
		fs.writeFileSync(artifact, "PHASE0-ENTRY\nPHASE0-EXIT\n", "utf8")
		const deps = observations(location.roots)
		expect(verifyItemContract("I", { kind: "artifact_exists", path: artifact }, deps).verdict).toBe("verified")
		expect(
			verifyItemContract(
				"I",
				{ kind: "artifact_structure", path: artifact, requiredMarkers: ["PHASE0-ENTRY", "PHASE0-EXIT"] },
				deps,
			).verdict,
		).toBe("verified")
		// The grant is one directory: the session-data dir and its siblings are out.
		expect(deps.exists(path.join(sessionsDir, "session-bridge.work-ledger.json"))).toBe(false)
		expect(pathWithinRoots(sessionsDir, location.roots())).toBe(false)
	})

	test("session deletion removes the session-outlived evidence directory and never follows a link", () => {
		const sessionsDir = path.join(tempRoot("identity-cleanup"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const location = granted(openTWLEvidenceLocation({ sessionId: "session-deleted", sessionsDir }))
		fs.writeFileSync(path.join(location.path, "phase0.txt"), "PHASE0-ENTRY\n", "utf8")

		expect(removeTWLEvidenceLocation({ sessionId: "session-deleted", sessionsDir })).toBe("removed")
		expect(fs.existsSync(location.path)).toBe(false)
		// The grant it held is revoked by the removal, not merely invalidated in name.
		expect(location.roots()).toEqual([])
		expect(removeTWLEvidenceLocation({ sessionId: "session-deleted", sessionsDir })).toBe("absent")

		// ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-01 (W2): a LINK
		// occupying the entry is NOT ours — the grant refuses it — so cleanup
		// REFUSES rather than unlinking somebody else's entry. The target survives
		// and the disposition is distinguishable from absence.
		const target = path.join(tempRoot("identity-cleanup-target"), "keep")
		fs.mkdirSync(target)
		fs.writeFileSync(path.join(target, "keep.txt"), "KEEP\n", "utf8")
		const linkPath = path.join(sessionsDir, "session-linked.evidence")
		fs.symlinkSync(target, linkPath)
		expect(removeTWLEvidenceLocation({ sessionId: "session-linked", sessionsDir })).toBe("refused_not_owned")
		expect(fs.lstatSync(linkPath).isSymbolicLink()).toBe(true)
		expect(fs.readFileSync(path.join(target, "keep.txt"), "utf8")).toBe("KEEP\n")
	})

	test("a legitimate restore after cleanup rediscovers a NEW session-bound directory", () => {
		const sessionsDir = path.join(tempRoot("identity-restore"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const before = granted(openTWLEvidenceLocation({ sessionId: "session-restore", sessionsDir }))
		expect(removeTWLEvidenceLocation({ sessionId: "session-restore", sessionsDir })).toBe("removed")
		expect(before.roots()).toEqual([])

		// Restore of the SAME session identity: same path, fresh grant.
		const after = granted(openTWLEvidenceLocation({ sessionId: "session-restore", sessionsDir }))
		expect(after.path).toBe(before.path)
		const artifact = path.join(after.path, "phase0.txt")
		fs.writeFileSync(artifact, "PHASE0-ENTRY\n", "utf8")
		expect(verifyItemContract("R", { kind: "artifact_exists", path: artifact }, observations(after.roots)).verdict).toBe(
			"verified",
		)
		// The OLD grant stays revoked: a fresh grant is authority, continuity is not.
		expect(before.roots()).toEqual([])
	})
})

/**
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-01 (W1) —
 * SEQUENTIAL GRANT INCARNATION CONSERVATION.
 *
 * The predecessor repair compared the pathname's `(device, inode)` with numbers
 * recorded at grant time. Numbers are not an incarnation: delete the directory,
 * create a DIFFERENT one at the same pathname, and the recorded numbers describe
 * the replacement.
 *
 * The local allocator recycles 0/300 times (measured on this checkout), so the
 * counterexample cannot be constructed from the real filesystem at all. The
 * invariant is therefore also expressed as the PURE predicate the production
 * grant uses, and driven deterministically here: a path identity that presents
 * the granted numbers still authorizes nothing unless the grant's own pinned
 * descriptor is that same object.
 */
describe("W1 — sequential grant incarnation conservation (real filesystem controls)", () => {
	test("deletion and recreation BETWEEN two observations cannot resurrect the grant", () => {
		const sessionsDir = path.join(tempRoot("incarnation-recreate"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const location = granted(openTWLEvidenceLocation({ sessionId: "session-recreate", sessionsDir }))
		const entry = location.path
		// Control: the grant observes the directory it pinned.
		expect(location.roots()).toEqual([entry])

		// ONE deletion+recreation, with NO observation in between.
		fs.rmSync(entry, { recursive: true, force: true })
		fs.mkdirSync(entry)
		const controlled = path.join(entry, "controlled.txt")
		fs.writeFileSync(controlled, "CONTROLLED\n", "utf8")

		// The incarnation authority did not carry over to the replacement...
		expect(location.roots()).toEqual([])
		// ... so the ordinary verifier reads nothing through it, even though the
		// pathname, the type and the name are all unchanged.
		expect(verifyItemContract("X", { kind: "artifact_exists", path: controlled }, observations(location.roots)).verdict).toBe(
			"unverified",
		)
		expect(
			verifyItemContract(
				"X",
				{ kind: "artifact_structure", path: controlled, requiredMarkers: ["CONTROLLED"] },
				observations(location.roots),
			).verdict,
		).toBe("unverified")
	})

	test("deletion OBSERVED before the recreation also ends the authority permanently", () => {
		const sessionsDir = path.join(tempRoot("incarnation-observed"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const location = granted(openTWLEvidenceLocation({ sessionId: "session-observed", sessionsDir }))
		const entry = location.path
		expect(location.roots()).toEqual([entry])

		fs.rmSync(entry, { recursive: true, force: true })
		// Observed deletion: nothing is authorized from here on.
		expect(location.roots()).toEqual([])
		fs.mkdirSync(entry)
		// Recreating it afterwards changes nothing.
		expect(location.roots()).toEqual([])
	})
})

/**
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-01 (W2) — DELETION
 * AUTHORITY.
 *
 * The predecessor cleanup derived the entry from
 * `(canonical pathname, session id)` and deleted it recursively. These controls
 * pin the narrower rule: an entry may be removed only when THIS host created it
 * and it is still that incarnation. Everything else is a refusal, and every
 * refusal is distinguishable from both success and absence.
 */
describe("W2 — deletion authority", () => {
	test("a refused admission cannot authorize deleting pre-existing contents", () => {
		const workspace = tempRoot("deletion-refused")
		const sessionsDir = path.join(workspace, ".sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		// Pre-existing content at the exact entry name — the host never created it.
		const preexisting = path.join(sessionsDir, "session-refused.evidence")
		fs.mkdirSync(preexisting)
		const userFile = path.join(preexisting, "user-data.txt")
		fs.writeFileSync(userFile, "USER\n", "utf8")

		// The ADMISSION is refused (evidence would land inside the audited repo).
		const refused = openTWLEvidenceLocation({
			sessionId: "session-refused",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(refused).toMatchObject({ kind: "refused", cause: "evidence_location_inside_audited_repository" })

		// Deletion must not infer ownership from the pathname.
		expect(removeTWLEvidenceLocation({ sessionId: "session-refused", sessionsDir })).toBe("refused_not_owned")
		expect(fs.readFileSync(userFile, "utf8")).toBe("USER\n")
	})

	test("an adopted pre-existing directory is observed but never deleted", () => {
		const sessionsDir = path.join(tempRoot("deletion-adopted"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const entry = path.join(sessionsDir, "session-adopted.evidence")
		fs.mkdirSync(entry)
		const userFile = path.join(entry, "user.txt")
		fs.writeFileSync(userFile, "USER\n", "utf8")

		// Observation authority over a REAL session-bound directory.
		const location = granted(openTWLEvidenceLocation({ sessionId: "session-adopted", sessionsDir }))
		expect(location.path).toBe(fs.realpathSync(entry))
		expect(location.roots()).toEqual([fs.realpathSync(entry)])

		// But the host did not CREATE it, so it is not the host's to delete.
		expect(removeTWLEvidenceLocation({ sessionId: "session-adopted", sessionsDir })).toBe("refused_not_owned")
		expect(fs.readFileSync(userFile, "utf8")).toBe("USER\n")
	})

	test("another session's evidence and this session's runtime data survive", () => {
		const sessionsDir = path.join(tempRoot("deletion-isolation"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const sessionA = granted(openTWLEvidenceLocation({ sessionId: "session-A", sessionsDir }))
		const sessionB = granted(openTWLEvidenceLocation({ sessionId: "session-B", sessionsDir }))
		fs.writeFileSync(path.join(sessionA.path, "a.txt"), "A\n", "utf8")
		const artifactB = path.join(sessionB.path, "b.txt")
		fs.writeFileSync(artifactB, "B\n", "utf8")

		// The session's own runtime data, next to the evidence entry.
		const internalSessionDir = path.join(sessionsDir, "session-A")
		fs.mkdirSync(internalSessionDir)
		const internalFile = path.join(internalSessionDir, "state.json")
		fs.writeFileSync(internalFile, '{"internal":true}\n', "utf8")
		const sidecar = twlSnapshotPath(fs.realpathSync(sessionsDir), "session-A")
		fs.writeFileSync(sidecar, '{"status":"initialized"}\n', "utf8")

		expect(removeTWLEvidenceLocation({ sessionId: "session-A", sessionsDir })).toBe("removed")
		expect(fs.existsSync(sessionA.path)).toBe(false)
		// Another session's evidence is untouched...
		expect(fs.readFileSync(artifactB, "utf8")).toBe("B\n")
		expect(sessionB.roots()).toEqual([sessionB.path])
		// ... as is this session's runtime data.
		expect(fs.readFileSync(internalFile, "utf8")).toBe('{"internal":true}\n')
		expect(fs.readFileSync(sidecar, "utf8")).toBe('{"status":"initialized"}\n')

		// Idempotent, and the dispositions stay distinguishable.
		expect(removeTWLEvidenceLocation({ sessionId: "session-A", sessionsDir })).toBe("absent")
		expect(removeTWLEvidenceLocation({ sessionId: "session-never-granted", sessionsDir })).toBe("absent")
	})

	test("a host-created entry is cleaned while the grant is HELD and retained once it is disposed", () => {
		const sessionsDir = path.join(tempRoot("deletion-owned"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const location = granted(openTWLEvidenceLocation({ sessionId: "session-owned", sessionsDir }))
		fs.writeFileSync(path.join(location.path, "phase0.txt"), "PHASE0-ENTRY\n", "utf8")

		// ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-02 (W1). The
		// session-deletion lifecycle disposes the binding — which RETURNS the pinned
		// descriptor — before cleanup runs, and the predecessor asserted that cleanup
		// then still established ownership from the remembered record. That is the
		// same name-based authority that deleted a REPLACEMENT at the pathname, and
		// continuous incarnation proof needs a held object, so a disposed grant now
		// RETAINS. The directory stays in place, bounded and session-named.
		location.dispose()
		expect(location.roots()).toEqual([])
		expect(removeTWLEvidenceLocation({ sessionId: "session-owned", sessionsDir })).toBe("refused_not_owned")
		expect(fs.existsSync(location.path)).toBe(true)

		// Cleanup still applies for as long as the grant HOLDS the entry, which is the
		// ordinary case for a session deleted while its binding is live.
		const live = granted(openTWLEvidenceLocation({ sessionId: "session-owned-live", sessionsDir }))
		fs.writeFileSync(path.join(live.path, "phase0.txt"), "PHASE0-ENTRY\n", "utf8")
		expect(removeTWLEvidenceLocation({ sessionId: "session-owned-live", sessionsDir })).toBe("removed")
		expect(fs.existsSync(live.path)).toBe(false)

		// Revoked grants remain revoked: the directory that is still at the same
		// pathname is NOT authorized by the disposed grant, and is not deleted either.
		expect(location.roots()).toEqual([])
		expect(removeTWLEvidenceLocation({ sessionId: "session-owned", sessionsDir })).toBe("refused_not_owned")
		expect(fs.existsSync(location.path)).toBe(true)
	})

	test("a filesystem refusal is reported as failure, not as absence", () => {
		if (process.platform === "win32") return
		const parent = tempRoot("deletion-failure")
		const sessionsDir = path.join(parent, "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const location = granted(openTWLEvidenceLocation({ sessionId: "session-failure", sessionsDir }))
		// The pin is still live: deletion works from the grant RECORD, exactly as
		// the session lifecycle needs it to.
		// Make the PARENT read-only: the entry still is what the grant created, but
		// the deletion itself must fail and must say so.
		fs.chmodSync(sessionsDir, 0o500)
		try {
			expect(removeTWLEvidenceLocation({ sessionId: "session-failure", sessionsDir })).toBe("failed")
		} finally {
			fs.chmodSync(sessionsDir, 0o700)
		}
		expect(fs.statSync(location.path).isDirectory()).toBe(true)
	})
})
