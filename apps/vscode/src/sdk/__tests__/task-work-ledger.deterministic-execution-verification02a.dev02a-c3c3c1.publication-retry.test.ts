/**
 * ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W2) — DIRECTORY-FAILURE CLASSIFICATION
 * AND UNCERTAIN-PUBLICATION RETRY (F38/F39).
 *
 * THE INVARIANTS
 * --------------
 * F38: NO POSIX permission failure and no unexpected I/O error may be reported as
 *      a SUCCESSFUL durable publication, and a platform cannot be excused as
 *      "lacking directory handles" merely because an errno arrived. The
 *      predecessor suppressed EISDIR/EPERM/EACCES/EBADF from the directory OPEN
 *      and returned as if the directory had been synchronized — and its stage hook
 *      threw BEFORE the operation, so the internal suppression branch was never
 *      even reached. These witnesses drive the REAL branch with real filesystem
 *      conditions.
 * F39: a retry after an UNCERTAIN publication (target renamed, directory
 *      synchronization failed) must re-establish the durability barrier or fail
 *      again. The predecessor's unchanged-set fast path returned the recorded
 *      intent without running the barrier at all, acknowledging a retry whose
 *      durability had never been proven.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the exported publication and directory-
 * synchronization functions on real directories, with a real permission boundary
 * (`chmod`) at the actual open(2) boundary and real observed synchronization
 * outcomes. No physical power-loss qualification is claimed.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"

import {
	readProductExecutableObligationSetIntentState,
	recordProductExecutableObligationSetIntent,
	setIntentDirectorySynchronizationPlatformContract,
	synchronizeDirectoryDurably,
	type TWLProductExecutableObligationSetIntentEntry,
	type TWLProductExecutableObligationSetIntentPublicationStage,
} from "../task-work-ledger/product-executable-obligation-selection"

const SESSION = "dev02a-c3c3c1-publication"
const O1 = "c3c3c1-publication-obligation-one"
const O2 = "c3c3c1-publication-obligation-two"

const roots: string[] = []
const permissionProtected: string[] = []

afterEach(() => {
	while (permissionProtected.length > 0) {
		const dir = permissionProtected.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// already restored or already gone
		}
	}
	while (roots.length > 0) {
		const dir = roots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// already writable or already gone
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
})

function sessionsDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `dev02a-c3c3c1-${prefix}-`))
	roots.push(dir)
	return dir
}

function entry(itemId: string): TWLProductExecutableObligationSetIntentEntry {
	return Object.freeze({
		itemId,
		oracleDigest: `oracle-digest:${itemId}`,
		contractDigest: `contract-digest:${itemId}`,
	})
}

function publish(
	dir: string,
	entries: readonly TWLProductExecutableObligationSetIntentEntry[],
	onStage?: (stage: TWLProductExecutableObligationSetIntentPublicationStage) => void,
): readonly string[] {
	const recorded = recordProductExecutableObligationSetIntent(
		dir,
		SESSION,
		{ sessionId: SESSION, obligations: entries },
		onStage,
	)
	return recorded.obligations.map((obligation) => obligation.itemId)
}

function authoritative(dir: string): string[] | "absent" | string {
	const state = readProductExecutableObligationSetIntentState(dir, SESSION)
	if (state.kind === "absent") return "absent"
	if (state.kind === "invalid") return `invalid: ${state.detail}`
	return state.intent.obligations.map((obligation) => obligation.itemId)
}

/** Protect the directory against the READ half of the permission pair only. */
function makeDirectoryUnreadable(dir: string): void {
	permissionProtected.push(dir)
	fs.chmodSync(dir, 0o300)
}

function restoreDirectory(dir: string): void {
	fs.chmodSync(dir, 0o755)
}

const ALL_STAGES: readonly TWLProductExecutableObligationSetIntentPublicationStage[] = [
	"temporary_file_creation",
	"payload_write",
	"file_synchronization",
	"publication_rename",
	"directory_synchronization",
]

describe("D01-D04 — directory-failure discrimination at the actual boundary (F38)", () => {
	test("D01: a supported host genuinely synchronizes the directory on the success path", () => {
		const dir = sessionsDir("d01")
		const outcome = synchronizeDirectoryDurably(dir)
		console.log(`[D01] supported-host outcome=${JSON.stringify(outcome)}`)
		expect(outcome.kind).toBe("synchronized")
		const reached: TWLProductExecutableObligationSetIntentPublicationStage[] = []
		publish(dir, [entry(O1)], (stage) => reached.push(stage))
		expect(reached).toEqual([...ALL_STAGES])
		expect(authoritative(dir)).toEqual([O1])
	})

	test("D02: a REAL permission failure is reported, never suppressed as an unsupported platform", () => {
		const dir = sessionsDir("d02")
		// Establish the complete contract while the directory is fully usable.
		publish(dir, [entry(O1), entry(O2)])
		expect(authoritative(dir)).toEqual([O1, O2])
		const contract = setIntentDirectorySynchronizationPlatformContract()
		console.log(`[D02] platform contract=${JSON.stringify(contract)}`)
		// This host GENUINELY supports directory handles, so an errno may never be
		// read as "the platform cannot do this".
		expect(contract.directoryHandleSupported).toBe(true)
		makeDirectoryUnreadable(dir)
		let outcome: ReturnType<typeof synchronizeDirectoryDurably>
		try {
			outcome = synchronizeDirectoryDurably(dir)
			console.log(`[D02] unreadable-directory outcome=${JSON.stringify(outcome)}`)
			expect(outcome.kind).toBe("open_failed")
			// The unreadable directory reaches the INTERNAL suppression branch with a
			// genuine permission code, and the outcome is a failure — not a success.
			expect(outcome.kind === "open_failed" ? outcome.detail : "").toContain("EACCES")
			// A publication that cannot synchronize the RENAME must not be acknowledged.
			let thrown: unknown
			try {
				publish(dir, [entry(O1), entry(O2)])
			} catch (error) {
				thrown = error
			}
			console.log(
				`[D02] publication under the permission failure=${thrown instanceof Error ? thrown.message : "ACKNOWLEDGED"}`,
			)
			expect(thrown).toBeInstanceOf(Error)
			expect((thrown as Error).message).toContain("durability could not be established")
		} finally {
			restoreDirectory(dir)
		}
		// The authoritative record is never WEAKER for a failed synchronization.
		expect(authoritative(dir)).toEqual([O1, O2])
	})

	test("D03: an unexpected I/O failure at the directory boundary is reported, never suppressed", () => {
		const missing = path.join(sessionsDir("d03"), "does-not-exist")
		const outcome = synchronizeDirectoryDurably(missing)
		console.log(`[D03] missing-directory outcome=${JSON.stringify(outcome)}`)
		expect(outcome.kind).toBe("open_failed")
		expect(outcome.kind === "open_failed" ? outcome.detail : "").toContain("ENOENT")
		expect(missing).not.toContain("synchronized")
	})

	test("D04: the unsupported-platform case is a DECLARED contract, not an errno inference", () => {
		const contract = setIntentDirectorySynchronizationPlatformContract()
		console.log(`[D04] platform=${contract.platform} directoryHandleSupported=${contract.directoryHandleSupported}`)
		expect(contract.platform).toBe(process.platform)
		expect(contract.directoryHandleSupported).toBe(process.platform !== "win32")
	})
})

describe("R01-R03 — retry after an UNCERTAIN publication (F39)", () => {
	test("R01: a retry of the identical set RE-ESTABLISHES the barrier instead of short-circuiting", () => {
		const dir = sessionsDir("r01")
		// Establish O1 (its own barrier succeeds).
		expect(publish(dir, [entry(O1)])).toEqual([O1])
		// An authorized EXTENSION whose target is renamed but whose directory
		// synchronization FAILS: the publication is explicitly refused.
		let uncertain: unknown
		try {
			publish(dir, [entry(O1), entry(O2)], (stage) => {
				if (stage === "directory_synchronization") throw new Error("fixture: rename durability unproven")
			})
		} catch (error) {
			uncertain = error
		}
		console.log(`[R01] uncertain publication=${uncertain instanceof Error ? uncertain.message : "ACKNOWLEDGED"}`)
		expect(uncertain).toBeInstanceOf(Error)
		expect((uncertain as Error).message).toContain("durability could not be established")
		// The published record is the NEW COMPLETE set: uncertainty is never weaker.
		expect(authoritative(dir)).toEqual([O1, O2])
		// THE RETRY: the exact same O1+O2 authorization. The barrier must actually RUN.
		const retryStages: TWLProductExecutableObligationSetIntentPublicationStage[] = []
		const retried = publish(dir, [entry(O1), entry(O2)], (stage) => retryStages.push(stage))
		console.log(`[R01] retry stages=${JSON.stringify(retryStages)} intent=${JSON.stringify(retried)}`)
		// OBSERVED SYNCHRONIZATION CALLS, not merely the returned intent: the
		// predecessor's unchanged-set fast path reached NO stage at all.
		expect(retryStages).toEqual([...ALL_STAGES])
		expect(retryStages).toContain("directory_synchronization")
		expect(retried).toEqual([O1, O2])
		expect(authoritative(dir)).toEqual([O1, O2])
	})

	test("R02: a REPEATED synchronization failure never acknowledges the authorization", () => {
		const dir = sessionsDir("r02")
		expect(publish(dir, [entry(O1)])).toEqual([O1])
		const attempt = () => {
			let thrown: unknown
			try {
				publish(dir, [entry(O1), entry(O2)], (stage) => {
					if (stage === "directory_synchronization") throw new Error("fixture: rename durability unproven")
				})
			} catch (error) {
				thrown = error
			}
			return thrown
		}
		const first = attempt()
		const second = attempt()
		console.log(
			`[R02] repeated failures=${JSON.stringify([first instanceof Error ? first.message : "ACKNOWLEDGED", second instanceof Error ? second.message : "ACKNOWLEDGED"])} intent=${JSON.stringify(authoritative(dir))}`,
		)
		expect(first).toBeInstanceOf(Error)
		expect(second).toBeInstanceOf(Error)
		expect((second as Error).message).toContain("durability could not be established")
		// Monotonic: the unacknowledged extension is still REQUIRED, never dropped.
		expect(authoritative(dir)).toEqual([O1, O2])
		// ... and a contraction back to O1 is refused.
		let contraction: unknown
		try {
			publish(dir, [entry(O1)])
		} catch (error) {
			contraction = error
		}
		expect(contraction).toBeInstanceOf(Error)
		expect((contraction as Error).message).toContain("WEAKER or DIFFERENT")
		expect(authoritative(dir)).toEqual([O1, O2])
	})

	test("R03: an unchanged set stays idempotent and its stored bytes are deterministic", () => {
		const dir = sessionsDir("r03")
		expect(publish(dir, [entry(O1), entry(O2)])).toEqual([O1, O2])
		const intentFile = path.join(dir, `${SESSION}.executable-obligation-set.json`)
		const firstBytes = fs.readFileSync(intentFile, "utf8")
		const stages: TWLProductExecutableObligationSetIntentPublicationStage[] = []
		expect(publish(dir, [entry(O1), entry(O2)], (stage) => stages.push(stage))).toEqual([O1, O2])
		// An idempotent re-recording still runs the whole durable sequence ...
		expect(stages).toEqual([...ALL_STAGES])
		// ... and the published bytes are byte-identical (deterministic canonical form).
		expect(fs.readFileSync(intentFile, "utf8")).toBe(firstBytes)
	})
})
