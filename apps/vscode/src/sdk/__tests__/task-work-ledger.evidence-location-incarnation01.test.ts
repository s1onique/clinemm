/**
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-01 (W1) —
 * SEQUENTIAL GRANT INCARNATION CONSERVATION.
 *
 * THE COUNTEREXAMPLE
 * ------------------
 * The reviewed head compared the pathname's `(device, inode)` with the NUMBERS it
 * recorded at grant time. Acquire a grant, remove its directory, create a
 * DIFFERENT directory at the same pathname, and — if the allocator gives the new
 * directory the old identity — the recorded numbers describe the REPLACEMENT, so
 * the old grant authorizes a directory it never granted.
 *
 * WHY THE REAL FILESYSTEM CANNOT SHOW IT
 * --------------------------------------
 * This checkout's allocator recycles 0/300 times (measured; a same-size
 * delete/recreate keeps returning a fresh inode), so the counterexample is not
 * constructible from the real filesystem. Relying on "the allocator did not
 * recycle today" is not an invariant, and a test that waits for it is not a
 * discriminator.
 *
 * THE CORRECTED DISCRIMINATOR
 * ---------------------------
 * Numbers are not an incarnation; a HELD OBJECT is. The grant pins the entry with
 * an OPEN DIRECTORY DESCRIPTOR, and while that descriptor is open the pinned inode
 * stays allocated — so a replacement cannot obtain the same identity.
 * `evidenceEntryIsSameIncarnation` is the pure rule the production grant uses.
 *
 * The first test is a DIFFERENTIAL: the head rule and the corrected rule are
 * applied to the SAME fabricated recycled identity, and they disagree. That is the
 * deterministic identity-provider discriminator the ACT requires.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import type { TWLEvidenceObservedIdentity } from "../task-work-ledger/evidence-location"
import {
	closeTWLEvidenceLocationGrants,
	evidenceEntryIsSameIncarnation,
	openTWLEvidenceLocation,
} from "../task-work-ledger/evidence-location"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-incarnation-${label}-`))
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

/**
 * THE REVIEWED-HEAD RULE, reproduced as a pure function of the same inputs the
 * corrected rule receives.
 *
 * This is not production code: it exists so the two rules can be applied to the
 * same fabricated observation in one executable statement. If the head rule ever
 * stopped authorizing a recycled identity, this differential would fail.
 */
function reviewedHeadRuleAuthorizes(
	recorded: TWLEvidenceObservedIdentity,
	observedFromPath: TWLEvidenceObservedIdentity | null,
): boolean {
	if (observedFromPath === null) return false
	return recorded.device === observedFromPath.device && recorded.inode === observedFromPath.inode
}

describe("W1 — incarnation conservation is not identity arithmetic", () => {
	test("DIFFERENTIAL: a recycled identity satisfies the reviewed-head rule and is refused by the corrected rule", () => {
		// Fabricated: grant A pinned {7,42}; its directory was removed; a DIFFERENT
		// directory was created at the same pathname and the allocator handed it the
		// same {device, inode}.
		const recorded = { device: 7, inode: 42 }
		const recycled = { device: 7, inode: 42 }
		// The head rule has nothing else to look at, so it authorizes the replacement.
		expect(reviewedHeadRuleAuthorizes(recorded, recycled)).toBe(true)
		// The corrected rule refuses: no pinned descriptor is that object any more.
		expect(evidenceEntryIsSameIncarnation(recorded, recycled, null)).toBe(false)
		// And when a descriptor IS held, it must still BE that object.
		expect(evidenceEntryIsSameIncarnation(recorded, recycled, { device: 7, inode: 99 })).toBe(false)
	})

	test("only the pinned object's own identity authorizes anything", () => {
		const grantedIdentity = { device: 7, inode: 42 }
		const pinned = { device: 7, inode: 42 }
		// The one authorizing shape: the pathname still denotes the pinned object.
		expect(evidenceEntryIsSameIncarnation(grantedIdentity, { device: 7, inode: 42 }, pinned)).toBe(true)
		// The pathname has moved on from the pinned object.
		expect(evidenceEntryIsSameIncarnation(grantedIdentity, { device: 7, inode: 99 }, pinned)).toBe(false)
		// A different device with the same inode number is a different object.
		expect(evidenceEntryIsSameIncarnation(grantedIdentity, { device: 8, inode: 42 }, { device: 8, inode: 42 })).toBe(false)
		// The entry is gone.
		expect(evidenceEntryIsSameIncarnation(grantedIdentity, null, pinned)).toBe(false)
		// A descriptor that is no longer the granted object authorizes nothing, even
		// when the pathname happens to agree with it.
		expect(evidenceEntryIsSameIncarnation(grantedIdentity, { device: 9, inode: 9 }, { device: 9, inode: 9 })).toBe(false)
	})

	test("the grant PINS the entry, and disposal returns the descriptor and revokes authority", () => {
		const sessionsDir = path.join(tempRoot("dispose"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const location = granted(openTWLEvidenceLocation({ sessionId: "session-dispose", sessionsDir }))
		const entry = location.path
		expect(location.roots()).toEqual([entry])

		location.dispose()
		// The directory still exists; the AUTHORITY does not.
		expect(fs.statSync(entry).isDirectory()).toBe(true)
		expect(location.roots()).toEqual([])
		// Idempotent.
		location.dispose()
		expect(location.roots()).toEqual([])

		// A legitimate restore opens a NEW grant over the same entry, and the
		// disposed grant stays revoked.
		const again = granted(openTWLEvidenceLocation({ sessionId: "session-dispose", sessionsDir }))
		expect(again.path).toBe(entry)
		expect(again.roots()).toEqual([entry])
		expect(location.roots()).toEqual([])
	})

	test("a grant always carries a LIVE pin, so an unreadable entry authorizes nothing", () => {
		const sessionsDir = path.join(tempRoot("pin"), "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const location = granted(openTWLEvidenceLocation({ sessionId: "session-pin", sessionsDir }))
		expect(location.roots()).toEqual([location.path])
		// The entry is removed underneath the grant: the pin survives (the OS keeps
		// the object allocated) but the pathname no longer denotes it.
		fs.rmSync(location.path, { recursive: true, force: true })
		expect(location.roots()).toEqual([])
	})
})
