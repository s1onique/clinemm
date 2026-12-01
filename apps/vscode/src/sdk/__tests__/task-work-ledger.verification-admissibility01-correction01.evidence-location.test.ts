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
import { openTWLEvidenceLocation } from "../task-work-ledger/evidence-location"
import { pathWithinRoots, resolveRealPath } from "../task-work-ledger/host-verification"
import { twlSnapshotPath } from "../task-work-ledger/snapshot-store"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-evidence-${label}-`))
	const canonical = fs.realpathSync(dir)
	tempRoots.push(canonical)
	return canonical
}

afterEach(() => {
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
