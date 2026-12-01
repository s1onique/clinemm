/**
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-02 (W1/W3) —
 * DELETION AUTHORITY SURVIVING DISPOSAL AND OWNERSHIP LAUNDERING.
 *
 * THE TWO COUNTEREXAMPLES
 * -----------------------
 * CORRECTION-01 established that a grant PINS the entry with an open directory
 * descriptor and that removal requires a grant the host CREATED. Both repairs are
 * real, and both stop short of the invariant they were meant to conserve:
 *
 *   D1 — DELETION AFTER DISPOSAL. Ownership is remembered after the descriptor is
 *        returned (`dispose()`), but the incarnation check is guarded by
 *        `record.pin !== null`. So once the grant is disposed the check is
 *        SKIPPED ENTIRELY: remove the granted directory, put an unrelated
 *        directory at the same pathname, and the retained ownership flag deletes
 *        a directory this host never created.
 *
 *   D2 — OWNERSHIP LAUNDERING THROUGH RE-GRANT. `owned` is inherited from the
 *        previous record for the same session id (`previous?.owned === true`).
 *        The previous PIN is closed by the re-grant, and the new pin is taken over
 *        whatever directory is at the pathname NOW. So replacing the directory's
 *        contents and reopening the session identity yields a live pin, a matching
 *        identity and inherited ownership — three claims that all describe the
 *        REPLACEMENT — and removal deletes it.
 *
 * Both are destructive-authority counterexamples: an observation grant is turned
 * into authority to delete an unrelated directory.
 *
 * WHAT IS REQUIRED
 * ----------------
 * Recursive deletion requires BOTH host-established ownership AND continuous proof
 * of the SAME DIRECTORY INCARNATION. Observation authority never implies deletion
 * authority, and a disposed descriptor authorizes nothing. Where that proof is not
 * available the directory is RETAINED (fail closed), which is authorised.
 *
 * These controls are executed against the REVIEWED head unchanged to capture RED.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import {
	closeTWLEvidenceLocationGrants,
	openTWLEvidenceLocation,
	removeTWLEvidenceLocation,
} from "../task-work-ledger/evidence-location"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-disposal-authority-${label}-`))
	const canonical = fs.realpathSync(dir)
	tempRoots.push(canonical)
	return canonical
}

afterEach(() => {
	closeTWLEvidenceLocationGrants()
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

function granted(result: ReturnType<typeof openTWLEvidenceLocation>) {
	if (result.kind !== "granted") throw new Error(`expected a granted evidence location, got ${result.cause}`)
	return result.location
}

/** Replace the directory at `entry` with an unrelated directory carrying a sentinel. */
function replaceWithUnrelatedDirectory(entry: string, sentinelName = "unrelated.txt"): string {
	fs.rmSync(entry, { recursive: true, force: true })
	fs.mkdirSync(entry)
	const sentinel = path.join(entry, sentinelName)
	fs.writeFileSync(sentinel, "unrelated content placed by a different party\n", "utf8")
	return sentinel
}

describe("W1/D1 — a disposed descriptor does not authorize deletion", () => {
	test("removal refuses a replacement directory at the granted pathname and conserves its sentinel", () => {
		const sessionsDir = path.join(tempRoot("d1"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const location = granted(openTWLEvidenceLocation({ sessionId: "session-d1", sessionsDir }))
		const entry = location.path
		const grantedInode = fs.lstatSync(entry).ino

		// 2. Dispose the grant. The host created this directory, and it remembers
		// that — but it no longer holds the object.
		location.dispose()
		expect(location.roots()).toEqual([])

		// 3-4. Remove the granted directory and put an unrelated one at the same
		// pathname.
		const sentinel = replaceWithUnrelatedDirectory(entry)
		// The replacement is a DIFFERENT filesystem object. Inode recycling is not
		// required for the counterexample: the defect does not need it, because a
		// disposed grant skips the incarnation check altogether.
		expect(fs.lstatSync(entry).ino).not.toBe(grantedInode)
		expect(fs.existsSync(sentinel)).toBe(true)

		// 5-6. The real production removal function must refuse, and the unrelated
		// directory must survive intact.
		const disposition = removeTWLEvidenceLocation({ sessionId: "session-d1", sessionsDir })
		expect(disposition).toBe("refused_not_owned")
		expect(fs.existsSync(sentinel)).toBe(true)
		expect(fs.existsSync(entry)).toBe(true)
	})

	test("a replacement after disposal is not deleted even when it carries nested contents", () => {
		const sessionsDir = path.join(tempRoot("d1-nested"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const location = granted(openTWLEvidenceLocation({ sessionId: "session-d1-nested", sessionsDir }))
		const entry = location.path
		const ownEvidence = path.join(entry, "evidence", "keep.txt")
		fs.mkdirSync(path.dirname(ownEvidence), { recursive: true })
		fs.writeFileSync(ownEvidence, "host evidence\n", "utf8")
		location.dispose()

		fs.rmSync(entry, { recursive: true, force: true })
		fs.mkdirSync(path.join(entry, "nested"), { recursive: true })
		const replacementSentinel = path.join(entry, "nested", "unrelated.txt")
		fs.writeFileSync(replacementSentinel, "unrelated\n", "utf8")

		expect(removeTWLEvidenceLocation({ sessionId: "session-d1-nested", sessionsDir })).toBe("refused_not_owned")
		expect(fs.existsSync(replacementSentinel)).toBe(true)
		expect(fs.existsSync(ownEvidence)).toBe(false)
	})
})

describe("W1/D2 — ownership is not inherited across a replaced incarnation", () => {
	test("re-granting the same session id over unrelated contents does not confer deletion authority", () => {
		const sessionsDir = path.join(tempRoot("d2"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const first = granted(openTWLEvidenceLocation({ sessionId: "session-d2", sessionsDir }))
		const entry = first.path
		const grantedInode = fs.lstatSync(entry).ino

		// 2. Replace the directory with unrelated contents while the grant is live —
		// exactly what a running session's evidence directory looks like after any
		// other party removed and recreated it.
		const sentinel = replaceWithUnrelatedDirectory(entry)
		expect(fs.lstatSync(entry).ino).not.toBe(grantedInode)

		// 3. Reopen the SAME session identity. This gives a live pin over the
		// replacement and inherits the previous record's ownership flag.
		const reopened = granted(openTWLEvidenceLocation({ sessionId: "session-d2", sessionsDir }))
		expect(reopened.path).toBe(entry)
		expect(reopened.roots()).toEqual([entry])

		// 4-5. Removal must refuse: the host owns no incarnation that is currently
		// at this pathname.
		const disposition = removeTWLEvidenceLocation({ sessionId: "session-d2", sessionsDir })
		expect(disposition).toBe("refused_not_owned")
		expect(fs.existsSync(sentinel)).toBe(true)
	})

	test("a different canonical sessions directory confers no deletion authority over another entry", () => {
		const sessionsA = path.join(tempRoot("d2-control-a"), "sessions")
		const sessionsB = path.join(tempRoot("d2-control-b"), "sessions")
		fs.mkdirSync(sessionsA, { recursive: true })
		fs.mkdirSync(sessionsB, { recursive: true })

		const location = granted(openTWLEvidenceLocation({ sessionId: "session-shared", sessionsDir: sessionsA }))
		expect(location.path).toBe(path.join(sessionsA, "session-shared.evidence"))

		// An unrelated directory wearing the same session-bound NAME in ANOTHER
		// canonical sessions directory.
		const unrelated = path.join(sessionsB, "session-shared.evidence")
		fs.mkdirSync(unrelated)
		const sentinel = path.join(unrelated, "other-party.txt")
		fs.writeFileSync(sentinel, "a different sessions directory is a different entry\n", "utf8")

		expect(removeTWLEvidenceLocation({ sessionId: "session-shared", sessionsDir: sessionsB })).toBe("refused_not_owned")
		expect(fs.existsSync(sentinel)).toBe(true)
		// The host's own entry, in its own sessions directory, is untouched by that
		// refusal and remains removable under its live grant.
		expect(fs.existsSync(location.path)).toBe(true)
		expect(removeTWLEvidenceLocation({ sessionId: "session-shared", sessionsDir: sessionsA })).toBe("removed")
	})
})

describe("W3 — descriptor teardown revokes EVERY outstanding grant", () => {
	test("process teardown does not leave later grants pinned", () => {
		const sessionsDir = path.join(tempRoot("teardown"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const grants = ["teardown-a", "teardown-b", "teardown-c", "teardown-d"].map((sessionId) =>
			granted(openTWLEvidenceLocation({ sessionId, sessionsDir })),
		)
		for (const grant of grants) expect(grant.roots()).toEqual([grant.path])

		closeTWLEvidenceLocationGrants()

		// Every descriptor is returned, so no grant authorizes anything afterwards.
		for (const grant of grants) expect(grant.roots()).toEqual([])
	})

	test("a grant evicted from the bounded record set authorizes neither observation nor deletion", () => {
		const sessionsDir = path.join(tempRoot("eviction"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const victim = granted(openTWLEvidenceLocation({ sessionId: "evicted-0", sessionsDir }))
		// The bounded record set is 256 entries; open enough further sessions to
		// force the first one out of it.
		for (let index = 0; index < 300; index++) {
			granted(openTWLEvidenceLocation({ sessionId: `evicted-${index + 1}`, sessionsDir }))
		}
		// Eviction is a fail-closed disposition: the evicted grant can no longer be
		// the basis of a recursive deletion, so the directory is RETAINED.
		expect(removeTWLEvidenceLocation({ sessionId: "evicted-0", sessionsDir })).toBe("refused_not_owned")
		expect(fs.existsSync(victim.path)).toBe(true)
		// Eviction also returns the descriptor, so the evicted grant observes nothing.
		expect(victim.roots()).toEqual([])
	})

	test("a re-grant revokes the superseded grant instead of adding a second authority", () => {
		const sessionsDir = path.join(tempRoot("replacement"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const first = granted(openTWLEvidenceLocation({ sessionId: "replacement", sessionsDir }))
		const second = granted(openTWLEvidenceLocation({ sessionId: "replacement", sessionsDir }))
		expect(second.path).toBe(first.path)
		expect(second.roots()).toEqual([second.path])
		// The superseded grant's descriptor was returned by the replacement, so it
		// authorizes nothing — grant replacement never ADDS authority.
		expect(first.roots()).toEqual([])

		expect(removeTWLEvidenceLocation({ sessionId: "replacement", sessionsDir })).toBe("removed")
		expect(first.roots()).toEqual([])
		expect(second.roots()).toEqual([])
	})
})

describe("W3 — absence is not inferred from an unknown filesystem failure", () => {
	test("a non-ENOENT failure to inspect the entry is not reported as absence", () => {
		const root = tempRoot("errors")
		const sessionsDir = path.join(root, "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		granted(openTWLEvidenceLocation({ sessionId: "session-errors", sessionsDir }))
		const entry = path.join(sessionsDir, "session-errors.evidence")
		expect(fs.existsSync(entry)).toBe(true)

		// A privileges model that ignores permissions makes the probe meaningless.
		if (typeof process.getuid === "function" && process.getuid() === 0) return

		fs.chmodSync(sessionsDir, 0o000)
		let disposition: ReturnType<typeof removeTWLEvidenceLocation>
		try {
			disposition = removeTWLEvidenceLocation({ sessionId: "session-errors", sessionsDir })
		} finally {
			fs.chmodSync(sessionsDir, 0o755)
		}
		// "absent" asserts the entry is gone. The entry is NOT gone; the inspection
		// failed. A disposition that claims absence from an unreadable entry is the
		// fail-open shape this discriminates.
		expect(disposition).not.toBe("absent")
		expect(fs.existsSync(entry)).toBe(true)
	})
})
