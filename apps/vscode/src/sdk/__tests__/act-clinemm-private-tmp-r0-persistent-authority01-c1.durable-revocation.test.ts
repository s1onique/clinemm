/**
 * ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1
 *
 * Durable revocation + truthful acknowledgement witnesses at the ACTUAL
 * production seams. No dedicated testbed: every row drives the real
 * `ClineFileStorage` and the real
 * `resolveActiveTemporaryExternalCanonicalRootsFromBackingFile` over isolated
 * on-disk fixtures the test itself creates and removes. No user settings file
 * is touched, no credentials are read, no destructive command is executed.
 *
 * Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT.
 */

import { execFileSync, spawn } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { ClineFileStorage } from "@shared/storage/ClineFileStorage"
import {
	PRIVATE_TMP_FIXED_CANONICAL_ROOT,
	PRIVATE_TMP_PERSISTENT_FLAG_KEY,
	resolveActiveTemporaryExternalCanonicalRootsFromBackingFile,
} from "@shared/storage/temporaryExternalPathAuthorities"
import { describe, expect, it } from "vitest"

const FLAG = PRIVATE_TMP_PERSISTENT_FLAG_KEY
const TIMED = "clinemmTemporaryExternalPathAuthorities"

function withFixture<T>(fn: (dir: string, backing: string) => T | Promise<T>): Promise<T> {
	const dir = mkdtempSync(join(tmpdir(), "cline-c1-"))
	const backing = join(dir, "globalState.json")
	return Promise.resolve(fn(dir, backing)).finally(() => {
		try {
			rmSync(dir, { recursive: true, force: true })
		} catch {
			/* fixture cleanup only */
		}
	})
}

function durable(backing: string): Record<string, unknown> {
	if (!existsSync(backing)) return {}
	return JSON.parse(readFileSync(backing, "utf-8")) as Record<string, unknown>
}

function roots(backing: string, now?: number): string[] {
	return resolveActiveTemporaryExternalCanonicalRootsFromBackingFile({
		backingFilePath: backing,
		platform: "darwin",
		now,
	})
}

describe("E01/E02 — R1 non-resurrection under real shared-storage writers (P0-01)", () => {
	it("E01: a stale writer's unrelated timed-list update cannot resurrect a revoked persistent grant", async () => {
		await withFixture(async (_dir, backing) => {
			// Established durable enable.
			await new ClineFileStorage(backing, "Seed").setBatch({ [FLAG]: true })
			expect(durable(backing)[FLAG]).toBe(true)
			expect(roots(backing)).toEqual([PRIVATE_TMP_FIXED_CANONICAL_ROOT])

			// Two INDEPENDENTLY CONSTRUCTED actual production storage instances
			// over the SAME backing file. A opens while the flag is still true
			// and therefore retains a cache carrying `true`.
			const A = new ClineFileStorage(backing, "WriterA")
			const B = new ClineFileStorage(backing, "WriterB")

			// B performs the ACTUAL durable revocation through the production writer.
			await B.setBatch({ [FLAG]: false })
			expect(durable(backing)[FLAG]).toBe(false)
			expect(roots(backing)).toEqual([])

			// A now publishes an explicitly UNRELATED timed-list change while its
			// cache still carries the revoked `true`.
			await A.setBatch({ [TIMED]: [] })

			// CONTRACT: the acknowledged revocation survives the unrelated write,
			// and the real resolver still denies the fixed root.
			expect(durable(backing)[FLAG]).toBe(false)
			expect(roots(backing)).not.toContain(PRIVATE_TMP_FIXED_CANONICAL_ROOT)
			expect(roots(backing)).toEqual([])
		})
	})

	it("E02: an unrelated global update preserves an enabled grant AND every other committed unrelated key", async () => {
		await withFixture(async (_dir, backing) => {
			await new ClineFileStorage(backing, "Seed").setBatch({
				[FLAG]: true,
				someUnrelatedSetting: "committed-before",
			})
			const A = new ClineFileStorage(backing, "WriterA")
			// Another writer commits an unrelated key AFTER A cached its document.
			await new ClineFileStorage(backing, "WriterC").setBatch({ anotherUnrelatedSetting: 42 })

			await A.setBatch({ someUnrelatedSetting: "committed-after" })

			const doc = durable(backing)
			// The grant is preserved (no accidental reset).
			expect(doc[FLAG]).toBe(true)
			expect(roots(backing)).toContain(PRIVATE_TMP_FIXED_CANONICAL_ROOT)
			// A's intended patch landed …
			expect(doc.someUnrelatedSetting).toBe("committed-after")
			// … and the other writer's key was NOT clobbered by A's stale cache.
			expect(doc.anotherUnrelatedSetting).toBe(42)
		})
	})
})

/**
 * E03 — deterministic TWO-PROCESS overlapping read-modify-write with explicit
 * barriers (no sleeps as synchronisation).
 *
 * Two real child processes each CONSTRUCT an actual `ClineFileStorage` over the
 * same backing file while the durable flag is still `true`, then WAIT at an
 * explicit barrier file. The parent commits the durable revocation, then
 * releases BOTH children at once. Each child publishes its own unrelated key.
 *
 * Discriminates BOTH defects at once:
 *   - resurrection: neither child may restore the revoked `true`;
 *   - lost update: BOTH unrelated keys must survive (a whole-document overwrite
 *     would drop one of them).
 */
const STORAGE_MODULE = join(__dirname, "../../shared/storage/ClineFileStorage.ts")

function childWriterScript(): string {
	return `
import { existsSync, writeFileSync, readFileSync } from "node:fs"
import { ClineFileStorage } from ${JSON.stringify(STORAGE_MODULE)}

const [backing, key, valueJson, readyFile, goFile, doneFile] = process.argv.slice(2)
const sleepBuffer = new Int32Array(new SharedArrayBuffer(4))
const sleep = (ms: number) => { try { Atomics.wait(sleepBuffer, 0, 0, ms) } catch {} }

// The instance is CONSTRUCTED now (while the durable flag is still true), so
// its cache carries the value that the parent is about to revoke.
const store = new ClineFileStorage(backing, "ChildWriter")
writeFileSync(readyFile, "ready")

const deadline = Date.now() + 20000
while (!existsSync(goFile) && Date.now() < deadline) sleep(5)

await store.setBatch({ [key]: JSON.parse(valueJson) })
const doc = JSON.parse(readFileSync(backing, "utf-8"))
writeFileSync(doneFile, JSON.stringify(doc))
`
}

describe("E03 — two-process overlapping RMW with explicit barriers", () => {
	it("no lost update and no resurrection across two concurrent real processes", async () => {
		await withFixture(async (dir, backing) => {
			await new ClineFileStorage(backing, "Seed").setBatch({ [FLAG]: true })

			const scriptPath = join(dir, "child-writer.ts")
			writeFileSync(scriptPath, childWriterScript(), "utf-8")

			const readyA = join(dir, "ready-a")
			const readyB = join(dir, "ready-b")
			const goAll = join(dir, "go-all")
			const doneA = join(dir, "done-a")
			const doneB = join(dir, "done-b")

			const bun = process.execPath
			const start = (key: string, value: string, ready: string, done: string) =>
				spawn(bun, ["run", scriptPath, backing, key, value, ready, goAll, done], { stdio: "ignore" })

			const pA = start("concurrentKeyA", '"a"', readyA, doneA)
			const pB = start("concurrentKeyB", '"b"', readyB, doneB)

			const waitFor = async (file: string) => {
				const deadline = Date.now() + 20000
				while (!existsSync(file) && Date.now() < deadline) {
					await new Promise<void>((r) => setImmediate(r))
				}
			}
			await waitFor(readyA)
			await waitFor(readyB)
			expect(existsSync(readyA) && existsSync(readyB)).toBe(true)

			// Both children are now PAST construction and blocked at the barrier,
			// each holding a cache that still carries the old `true`.
			expect(durable(backing)[FLAG]).toBe(true)

			// Parent commits the durable revocation while both are blocked.
			await new ClineFileStorage(backing, "Parent").setBatch({ [FLAG]: false })
			expect(durable(backing)[FLAG]).toBe(false)

			// Release BOTH children at once — genuine overlapping RMW.
			writeFileSync(goAll, "go")

			await Promise.all([
				new Promise<void>((r) => pA.on("exit", () => r())),
				new Promise<void>((r) => pB.on("exit", () => r())),
			])
			await waitFor(doneA)
			await waitFor(doneB)

			const doc = durable(backing)
			// No resurrection of the revoked grant.
			expect(doc[FLAG]).toBe(false)
			expect(roots(backing)).toEqual([])
			// No lost update: BOTH concurrent patches survived.
			expect(doc.concurrentKeyA).toBe("a")
			expect(doc.concurrentKeyB).toBe("b")
		})
	}, 60000)
})

/**
 * E05 — R2: a REAL publication failure must be an observable rejection and must
 * leave the durable bytes untouched.
 *
 * FAULT INJECTION SEAM (corrected): the destination file is made IMMUTABLE with
 * `chflags uchg`, so the real `renameSync(tmp, target)` of the production
 * atomic publication fails with EPERM while the document stays READABLE. This
 * is a publication-ONLY failure: the authoritative read succeeds, the lock is
 * acquired, and only the publication step cannot land. (An earlier fixture
 * replaced the destination with a directory; that fails in the READ, before the
 * publication seam, so it could not discriminate the publication behaviour.)
 */
function makeImmutable(target: string): void {
	execFileSync("chflags", ["uchg", target])
}

function makeMutable(target: string): void {
	try {
		execFileSync("chflags", ["nouchg", target])
	} catch {
		/* best-effort restore of the isolated fixture */
	}
}

describe("E05 — R2 truthful acknowledgement on publication failure (P0-02)", () => {
	it("E05 false->true enable: publication failure rejects and the original bytes survive", async () => {
		await withFixture(async (dir, backing) => {
			writeFileSync(backing, JSON.stringify({ [FLAG]: false }, null, 2), "utf-8")
			const goodBytes = readFileSync(backing, "utf-8")
			const store = new ClineFileStorage(backing, "R2Store")
			makeImmutable(backing)
			try {
				// The authoritative read still succeeds — the document is readable.
				expect(store.readAuthoritativeDocument().ok).toBe(true)

				let rejected: unknown
				let resolved = false
				try {
					await store.setBatch({ [FLAG]: true })
					resolved = true
				} catch (error) {
					rejected = error
				}

				// CONTRACT: no false acknowledgement.
				expect(resolved).toBe(false)
				expect(String(rejected)).toContain("failed to publish durable state")
				// CONTRACT: the durable bytes are unchanged.
				expect(JSON.parse(readFileSync(backing, "utf-8"))[FLAG]).toBe(false)
				expect(goodBytes.length).toBeGreaterThan(0)
				// CONTRACT: the cache does not present the failed intent as truth.
				expect(store.get(FLAG)).not.toBe(true)
			} finally {
				makeMutable(backing)
			}
			void dir
		})
	})

	it("E05 true->false disable: failure is observable and the grant is NOT claimed revoked", async () => {
		await withFixture(async (dir, backing) => {
			writeFileSync(backing, JSON.stringify({ [FLAG]: true }, null, 2), "utf-8")
			const store = new ClineFileStorage(backing, "R2Store")
			makeImmutable(backing)
			try {
				let resolved = false
				try {
					await store.setBatch({ [FLAG]: false })
					resolved = true
				} catch {
					/* observable rejection */
				}
				expect(resolved).toBe(false)
				// The durable grant is honestly STILL present.
				expect(JSON.parse(readFileSync(backing, "utf-8"))[FLAG]).toBe(true)
				expect(roots(backing)).toContain(PRIVATE_TMP_FIXED_CANONICAL_ROOT)
				// The reconciled cache does NOT claim the old true was revoked.
				expect(store.get(FLAG)).not.toBe(false)
			} finally {
				makeMutable(backing)
			}
			void dir
		})
	})
})
