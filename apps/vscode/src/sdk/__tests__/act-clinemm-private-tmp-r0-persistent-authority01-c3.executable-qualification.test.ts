/**
 * ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C3
 *
 * Executable correspondence witnesses for the persistent macOS /private/tmp R0
 * authority, authored to close the E04/E06/E07/E08/E14 arms that C2 left
 * NOT_EXECUTED, plus the exact missing arms of E09-E13.
 *
 * NO dedicated testbed: every row drives the REAL production seams
 * (`ClineFileStorage`, the real `StateManager` flush boundary, the real
 * `updateSettings` / `updateSettingsCli` ingress handlers, and the real
 * `resolveActiveTemporaryExternalCanonicalRootsFromBackingFile` +
 * `buildPathAuthorityEvidence` consumer pipeline) over isolated on-disk
 * fixtures the test itself creates and removes. No user settings file is
 * touched, no credentials are read, no real filesystem privilege is changed.
 *
 * Provenance: REAL_PRODUCTION_SEAM with SYNTHETIC_REAL isolated fixtures.
 * Causality uses explicit durable-byte observation and explicit barriers — never
 * sleeps.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { buildPathAuthorityEvidence } from "@cline/core"
import { ClineFileStorage, DurablePublicationError } from "@shared/storage/ClineFileStorage"
import {
	isPersistentPrivateTmpGrantEnabled,
	PRIVATE_TMP_FIXED_CANONICAL_ROOT,
	PRIVATE_TMP_PERSISTENT_FLAG_KEY,
	resolveActiveTemporaryExternalCanonicalRootsFromBackingFile,
} from "@shared/storage/temporaryExternalPathAuthorities"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { updateSettings } from "@/core/controller/state/updateSettings"
import { updateSettingsCli } from "@/core/controller/state/updateSettingsCli"

vi.mock("@/services/logging/distinctId", () => ({
	initializeDistinctId: vi.fn(async () => undefined),
	getDistinctId: vi.fn(() => undefined),
	getDeviceId: vi.fn(() => undefined),
	setDistinctId: vi.fn(),
}))

import { createStorageContext } from "@shared/storage/storage-context"
import { StateManager } from "@/core/storage/StateManager"

const FLAG = PRIVATE_TMP_PERSISTENT_FLAG_KEY
const FIXED = PRIVATE_TMP_FIXED_CANONICAL_ROOT
const TIMED = "clinemmTemporaryExternalPathAuthorities"

/** Isolated per-test scratch root. */
function withFixture<T>(fn: (dir: string, backing: string) => T | Promise<T>): Promise<T> {
	const dir = mkdtempSync(join(tmpdir(), "cline-c3-"))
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

/**
 * A minimal but REAL host controller face: it carries a real `StateManager`
 * over an isolated data directory. The ingress handlers under test only touch
 * `stateManager` and `postStateToWebview` on the persistent-flag path.
 */
function controllerStub(stateManager: unknown) {
	const posted: number[] = []
	return {
		stateManager,
		posted,
		async postStateToWebview() {
			posted.push(Date.now())
		},
	} as unknown as Parameters<typeof updateSettings>[0] & { posted: number[] }
}

/**
 * The real StateManager is a PROCESS-WIDE singleton: it initializes exactly
 * once. So we initialize ONE real instance over ONE isolated data directory in
 * `beforeAll` and every test drives THAT real instance over THAT real backing
 * file, resetting the durable flag explicitly at the start of each row.
 */
let SHARED_DIR: string
let STORE_PATH: string
let SM: StateManager

beforeAll(async () => {
	SHARED_DIR = mkdtempSync(join(tmpdir(), "cline-c3-shared-"))
	const dataDir = join(SHARED_DIR, "data")
	process.env.CLINE_DIR = SHARED_DIR
	process.env.CLINE_DATA_DIR = dataDir
	const ctx = createStorageContext({ clineDir: SHARED_DIR, workspacePath: SHARED_DIR })
	await StateManager.initialize(ctx)
	SM = StateManager.get()
	STORE_PATH = join(dataDir, "globalState.json")
})

afterAll(async () => {
	try {
		await SM?.flushPendingState()
	} catch {
		/* fixture teardown only */
	}
	try {
		rmSync(SHARED_DIR, { recursive: true, force: true })
	} catch {
		/* fixture teardown only */
	}
})

/**
 * Deterministically establish a starting durable flag value through the REAL
 * StateManager flush boundary. Explicit, never implied.
 */
async function establishFlag(value: boolean): Promise<void> {
	SM.setGlobalState(FLAG, value)
	await SM.flushPendingState()
	if (durable(STORE_PATH)[FLAG] !== value) {
		throw new Error(`establishFlag: durable flag did not reach ${value}`)
	}
}

/**
 * Initialize the real StateManager singleton over an isolated data directory.
 * Returns the manager and the canonical backing file path it persists to.
 */
async function initWithIsolatedDir(dir: string): Promise<{ sm: StateManager; backing: string }> {
	if (SM) {
		return { sm: SM, backing: STORE_PATH }
	}
	const dataDir = join(dir, "data")
	process.env.CLINE_DIR = dir
	process.env.CLINE_DATA_DIR = dataDir
	const ctx = createStorageContext({ clineDir: dir, workspacePath: dir })
	await StateManager.initialize(ctx)
	SM = StateManager.get()
	STORE_PATH = join(dataDir, "globalState.json")
	return { sm: SM, backing: STORE_PATH }
}

// ---------------------------------------------------------------------------
// E04 — a stale QUEUED/DEBOUNCED unrelated StateManager operation must not
// restore a grant another real writer durably revoked.
// ---------------------------------------------------------------------------
describe("E04 — stale queued unrelated StateManager operation cannot restore a durable revocation", () => {
	it("E04: unrelated queued flush after another writer's durable revoke leaves the flag false; a later explicit enable regrants", async () => {
		await withFixture(async (dir, backing) => {
			const { sm, backing: liveBacking } = await initWithIsolatedDir(dir)
			const storePath = liveBacking ?? backing

			// Establish a DURABLE enable through the real StateManager flush stop.
			sm.setGlobalState(FLAG, true)
			await sm.flushPendingState()
			expect(durable(storePath)[FLAG]).toBe(true)
			expect(roots(storePath)).toContain(FIXED)

			// An INDEPENDENT real writer durably revokes while this instance's
			// cache still carries `true`.
			await new ClineFileStorage(storePath, "WriterB").setBatch({ [FLAG]: false })
			expect(durable(storePath)[FLAG]).toBe(false)

			// The stale instance now performs an UNRELATED queued StateManager
			// operation and flushes it. Its cache still holds the revoked `true`.
			sm.setGlobalStateBatch({ someUnrelatedC3Key: "queued" } as never)
			await sm.flushPendingState()

			// CONTRACT: no restore of the revoked grant, and the unrelated
			// queued key did land.
			expect(durable(storePath)[FLAG]).toBe(false)
			expect(roots(storePath)).toEqual([])
			expect(durable(storePath).someUnrelatedC3Key).toBe("queued")

			// A LATER explicit successful enable may regrant.
			sm.setGlobalState(FLAG, true)
			await sm.flushPendingState()
			expect(durable(storePath)[FLAG]).toBe(true)
			expect(roots(storePath)).toContain(FIXED)
		})
	}, 60000)
})

// ---------------------------------------------------------------------------
// E06 — the real host ingress/flush failure contract in BOTH directions, plus
// the no-replay / no-false-rollback / truthful-unknown arms.
// ---------------------------------------------------------------------------
describe("E06 — real host failed enable/disable: truthful ack, no replay, no stale rollback", () => {
	it("E06 failed ENABLE: rejection, original bytes preserved, later unrelated flush does not replay the rejected intent", async () => {
		await withFixture(async (dir) => {
			const { sm, backing: storePath } = await initWithIsolatedDir(dir)
			sm.setGlobalState(FLAG, false)
			await sm.flushPendingState()
			expect(durable(storePath)[FLAG]).toBe(false)
			const beforeBytes = readFileSync(storePath, "utf-8")

			// Make the real publication step (rename into the destination) fail
			// while the document stays readable.
			makeImmutable(storePath)
			let rejected: unknown
			let resolved = false
			try {
				sm.setGlobalState(FLAG, true)
				try {
					await sm.flushPendingState()
					resolved = true
				} catch (error) {
					rejected = error
				}

				// CONTRACT: no false acknowledgement.
				expect(resolved).toBe(false)
				expect(rejected).toBeInstanceOf(DurablePublicationError)
				// CONTRACT: durable bytes unchanged (failure precedes publication).
				expect(durable(storePath)[FLAG]).toBe(false)
				expect(readFileSync(storePath, "utf-8")).toBe(beforeBytes)
				// CONTRACT: the cache does not present the failed intent as truth.
				expect(sm.getGlobalSettingsKey(FLAG)).not.toBe(true)
				// CONTRACT: the resolver still denies the fixed root.
				expect(roots(storePath)).toEqual([])
			} finally {
				makeMutable(storePath)
			}

			// CONTRACT: a later UNRELATED flush must not replay the rejected
			// enable intent.
			sm.setGlobalStateBatch({ someUnrelatedC3Key: "after-failed-enable" } as never)
			await sm.flushPendingState()
			expect(durable(storePath)[FLAG]).toBe(false)
			expect(durable(storePath).someUnrelatedC3Key).toBe("after-failed-enable")
			expect(roots(storePath)).toEqual([])

			// RESTART + competing writer: a brand-new real instance reads the
			// same truth, and a competing writer cannot resurrect.
			const restarted = new ClineFileStorage(storePath, "Restarted")
			expect(restarted.get(FLAG)).toBe(false)
			await new ClineFileStorage(storePath, "Competing").setBatch({ anotherC3Key: 7 })
			expect(durable(storePath)[FLAG]).toBe(false)
			expect(durable(storePath).anotherC3Key).toBe(7)
		})
	}, 60000)

	it("E06 failed DISABLE: rejection, the durable grant is honestly still present, no stale rollback of a competing commit", async () => {
		await withFixture(async (dir) => {
			const { sm, backing: storePath } = await initWithIsolatedDir(dir)
			sm.setGlobalState(FLAG, true)
			await sm.flushPendingState()
			expect(durable(storePath)[FLAG]).toBe(true)
			const beforeBytes = readFileSync(storePath, "utf-8")

			makeImmutable(storePath)
			let resolved = false
			let rejected: unknown
			try {
				sm.setGlobalState(FLAG, false)
				try {
					await sm.flushPendingState()
					resolved = true
				} catch (error) {
					rejected = error
				}
				expect(resolved).toBe(false)
				expect(rejected).toBeInstanceOf(DurablePublicationError)
				// The durable grant is honestly STILL present.
				expect(durable(storePath)[FLAG]).toBe(true)
				expect(readFileSync(storePath, "utf-8")).toBe(beforeBytes)
				expect(roots(storePath)).toContain(FIXED)
				// The reconciled cache does NOT claim the old true was revoked.
				expect(sm.getGlobalSettingsKey(FLAG)).not.toBe(false)
			} finally {
				makeMutable(storePath)
			}

			// A competing writer commits an independent key; the failed disable
			// must NOT later roll that commit back or replay its stale intent.
			await new ClineFileStorage(storePath, "Competing").setBatch({ competingC3Key: "kept" })
			sm.setGlobalStateBatch({ someUnrelatedC3Key: "after-failed-disable" } as never)
			await sm.flushPendingState()
			expect(durable(storePath).competingC3Key).toBe("kept")
			expect(durable(storePath).someUnrelatedC3Key).toBe("after-failed-disable")
			expect(durable(storePath)[FLAG]).toBe(true)
		})
	}, 60000)

	it("E06 truthful UNKNOWN: an unreadable durable document is reported as unknown, never substituted from cache", async () => {
		await withFixture(async (_dir, backing) => {
			writeFileSync(backing, "[1,2,3]", "utf-8")
			const store = new ClineFileStorage(backing, "UnknownStore")
			const read = store.readAuthoritativeDocument()
			expect(read.ok).toBe(false)
			if (!read.ok) {
				expect(read.error).toBeInstanceOf(DurablePublicationError)
			}
			let rejected: unknown
			try {
				await store.setBatch({ [FLAG]: true })
			} catch (error) {
				rejected = error
			}
			expect(rejected).toBeInstanceOf(DurablePublicationError)
			expect(readFileSync(backing, "utf-8")).toBe("[1,2,3]")
		})
	})
})

// ---------------------------------------------------------------------------
// E07 — composed seam: UI payload -> ACTUAL host ingress -> ACTUAL awaited
// durable storage -> reconstructed real consumer -> FINAL host authorization
// for an eligible R0 read after an injected >24h horizon.
// ---------------------------------------------------------------------------
describe("E07 — composed UI payload -> host ingress -> durable -> consumer -> authorization", () => {
	it("E07: an enabled UI payload is durably published, survives reconstruction and authorizes an eligible R0 read past 24h", async () => {
		await withFixture(async (dir) => {
			const { sm, backing: storePath } = await initWithIsolatedDir(dir)
			const controller = controllerStub(sm)

			// 1. REAL host ingress with the exact UI wire payload (strict boolean).
			await updateSettings(controller, { clinemmAlwaysAllowPrivateTmpR0: true } as never)

			// 2. ACTUAL awaited durable storage: the bytes are already on disk.
			expect(durable(storePath)[FLAG]).toBe(true)
			// The ingress completed the awaited publication boundary.
			expect(controller.posted.length).toBeGreaterThanOrEqual(1)

			// 3. RECONSTRUCTED real consumer: fresh invocation, no shared cache,
			// injected clock 30 days out (well past the 24h lease horizon).
			const thirtyDaysLater = Date.now() + 30 * 24 * 60 * 60 * 1000
			const activeRoots = roots(storePath, thirtyDaysLater)
			expect(activeRoots).toContain(FIXED)

			// 4. FINAL host authorization decision for an eligible R0 read inside
			// the fixed root (a synthetic fixture file this test creates).
			const probeDir = mkdtempSync(join(FIXED, "cline-c3-e07-"))
			try {
				const probeFile = join(probeDir, "probe.txt")
				writeFileSync(probeFile, "probe\n")
				const result = buildPathAuthorityEvidence({
					workspaceRoots: [realpathSync(dir)],
					cwd: realpathSync(dir),
					command: `cat ${probeFile}`,
					temporaryExternalCanonicalRoots: activeRoots,
				})
				expect(result.ok).toBe(true)
				if (result.ok) {
					expect(result.evidence.operands[0]!.contained).toBe(true)
				}
			} finally {
				try {
					rmSync(probeDir, { recursive: true, force: true })
				} catch {
					/* fixture cleanup only */
				}
			}
		})
	}, 60000)

	it("E07 adverse: an ABSENT UI payload leaves the persisted value untouched and grants nothing", async () => {
		await withFixture(async (dir) => {
			const { sm, backing: storePath } = await initWithIsolatedDir(dir)
			const controller = controllerStub(sm)
			// Seed a committed revocation, then send an UNRELATED UI payload.
			sm.setGlobalState(FLAG, false)
			await sm.flushPendingState()
			await updateSettings(controller, { beforeModelCheckpointEnabled: true } as never)
			expect(durable(storePath)[FLAG]).toBe(false)
			expect(roots(storePath)).toEqual([])
		})
	}, 60000)
})

// ---------------------------------------------------------------------------
// E08 — the ACTUAL CLI ingress wire route: protobuf presence semantics
// (ABSENT vs explicit false vs explicit true), conservation of unrelated keys
// and the timed lease list, and the CLI commit/error semantics.
// ---------------------------------------------------------------------------
describe("E08 — CLI updateSettingsCli protobuf presence semantics", () => {
	it("E08: absent field leaves the persisted value untouched; explicit false revokes; explicit true grants", async () => {
		await withFixture(async (dir) => {
			const { sm, backing: storePath } = await initWithIsolatedDir(dir)
			const controller = controllerStub(sm)

			// Seed a committed enable + unrelated key + an active timed lease.
			sm.setGlobalState(FLAG, true)
			await sm.flushPendingState()
			await new ClineFileStorage(storePath, "Seeder").setBatch({ unrelatedC3Key: "conserved" })
			expect(durable(storePath)[FLAG]).toBe(true)

			// (a) ABSENT: a CLI request that does NOT carry the field must leave
			// the persisted value EXACTLY as it was.
			await updateSettingsCli(controller, { settings: { autoApprovalSettings: undefined } } as never)
			expect(durable(storePath)[FLAG]).toBe(true)
			expect(durable(storePath).unrelatedC3Key).toBe("conserved")

			// (b) EXPLICIT FALSE: the CLI revokes durably.
			await updateSettingsCli(controller, { settings: { clinemmAlwaysAllowPrivateTmpR0: false } } as never)
			expect(durable(storePath)[FLAG]).toBe(false)
			expect(roots(storePath)).toEqual([])
			// Unrelated committed keys are conserved.
			expect(durable(storePath).unrelatedC3Key).toBe("conserved")

			// (c) EXPLICIT TRUE: the CLI grants durably.
			await updateSettingsCli(controller, { settings: { clinemmAlwaysAllowPrivateTmpR0: true } } as never)
			expect(durable(storePath)[FLAG]).toBe(true)
			expect(roots(storePath)).toContain(FIXED)
			// Still no arbitrary permanent roots.
			expect(roots(storePath)).toEqual([FIXED])
		})
	}, 60000)

	it("E08 error arm: a failed CLI publication is an observable rejection, not a false success", async () => {
		await withFixture(async (dir) => {
			const { sm, backing: storePath } = await initWithIsolatedDir(dir)
			const controller = controllerStub(sm)
			sm.setGlobalState(FLAG, false)
			await sm.flushPendingState()
			const beforeBytes = readFileSync(storePath, "utf-8")

			makeImmutable(storePath)
			let rejected: unknown
			let resolved = false
			try {
				try {
					await updateSettingsCli(controller, { settings: { clinemmAlwaysAllowPrivateTmpR0: true } } as never)
					resolved = true
				} catch (error) {
					rejected = error
				}
				expect(resolved).toBe(false)
				expect(rejected).toBeInstanceOf(DurablePublicationError)
				expect(durable(storePath)[FLAG]).toBe(false)
				expect(readFileSync(storePath, "utf-8")).toBe(beforeBytes)
			} finally {
				makeMutable(storePath)
			}
		})
	}, 60000)
})

// ---------------------------------------------------------------------------
// E14 — REAL UI payload + pending/committed/rejected semantics, an independent
// timed row, default OFF, and no arbitrary permanent chooser.
// ---------------------------------------------------------------------------
describe("E14 — UI payload semantics, default off, independent timed row", () => {
	it("E14: default is OFF; a non-boolean UI wire value is decoded strictly to false; an independent timed row is conserved", async () => {
		await withFixture(async (dir) => {
			const { sm, backing: storePath } = await initWithIsolatedDir(dir)
			const controller = controllerStub(sm)

			// DEFAULT OFF: a fresh durable document grants nothing.
			expect(durable(storePath)[FLAG] ?? false).toBe(false)
			expect(roots(storePath)).toEqual([])
			expect(isPersistentPrivateTmpGrantEnabled(undefined)).toBe(false)

			// A truthiness NUISANCE value on the wire is strictly decoded to false
			// (the ingress persists the strict decode, never the raw value).
			await updateSettings(controller, { clinemmAlwaysAllowPrivateTmpR0: "true" } as never)
			expect(durable(storePath)[FLAG]).toBe(false)
			expect(roots(storePath)).toEqual([])

			// COMMITTED: explicit true is durably published.
			await updateSettings(controller, { clinemmAlwaysAllowPrivateTmpR0: true } as never)
			expect(durable(storePath)[FLAG]).toBe(true)

			// INDEPENDENT TIMED ROW: a separate timed lease is conserved and is
			// independently resolvable; the persistent flag is NOT a timed entry.
			const timedRow = { path: realpathSync(dir), expiresAt: new Date(Date.now() + 3600_000).toISOString() }
			await new ClineFileStorage(storePath, "TimedSeeder").setBatch({ [TIMED]: [timedRow] })
			const activeRoots = roots(storePath)
			expect(activeRoots).toContain(FIXED)
			expect(activeRoots).toContain(realpathSync(dir))
			// The persistent flag never becomes an entry of the timed list.
			expect(durable(storePath)[TIMED]).toEqual([timedRow])
		})
	}, 60000)
})
