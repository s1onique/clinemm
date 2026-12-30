/**
 * ACT-CLINEMM-ALM-02-C1 (W1) — REAL durable global Learn preference witnesses.
 *
 * Drives the ACTUAL production persistence route with NO mock replacement of
 * `StateManager.setGlobalState` / `flushPendingState`:
 *
 *   updateSettings (real operator settings ingress)
 *     -> real StateManager over a real StorageContext
 *        -> real ClineFileStorage (globalState.json on an isolated fixture dir)
 *     -> real SdkController.applyGlobalApprovalLearningPreference
 *     -> real SessionAutoApprovalStore
 *
 * Only the BACKING storage operation (`globalStateBackingStore.setBatch`) is
 * instrumented, to hold / fail / release a write with deterministic barriers.
 * Fixture bytes are read independently from disk.
 *
 * Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. No live model, no OS
 * command launch.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { UpdateSettingsRequest } from "@shared/proto/cline/state"
import { ClineFileStorage } from "@shared/storage/ClineFileStorage"
import { createStorageContext } from "@shared/storage/storage-context"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

// Keep host services out of this node-side storage witness — the SAME three
// modules the incumbent `core/storage/StateManager.test.ts` keeps out. The
// StateManager and ClineFileStorage under test are the real production classes.
vi.mock("@/services/logging/distinctId", () => ({ initializeDistinctId: async () => {} }))
vi.mock("../../core/storage/disk", () => ({
	readTaskSettingsFromStorage: async () => ({}),
	writeTaskSettingsToStorage: async () => {},
}))
vi.mock("../../core/storage/remote-config/utils", () => ({ filterAllowedRemoteConfigFields: (x: unknown) => x }))

import type { Controller } from "../../core/controller"
import { updateSettings } from "../../core/controller/state/updateSettings"
import { Controller as SdkController } from "../SdkController"
import { SessionAutoApprovalStore } from "../session-auto-approval"

const SETTING_KEY = "clinemmApprovalLearningEnabled"

let tempDir: string
let filePath: string

function makeTempDir(): string {
	const dir = path.join(os.tmpdir(), `cline-alm02c1-w1-${Date.now()}-${Math.random().toString(36).slice(2)}`)
	fs.mkdirSync(dir, { recursive: true })
	return dir
}

/** Independent read of the persisted bytes (never the in-memory cache). */
function persistedBytes(): Record<string, unknown> {
	if (!fs.existsSync(filePath)) return {}
	return JSON.parse(fs.readFileSync(filePath, "utf-8")) as Record<string, unknown>
}

/** A controller whose stateManager is the REAL StateManager and whose Learn
 *  application is the REAL SdkController method over a fresh store. */
async function buildOwner(stateManager: unknown) {
	const store = new SessionAutoApprovalStore()
	const registered = { handleOverrideChanged: vi.fn() }
	const owner: Record<string, unknown> = {
		stateManager,
		sessionAutoApproval: store,
		sessionAutoApprovalRebuild: registered,
		postStateToWebview: vi.fn(async () => undefined),
	}
	owner.applyGlobalApprovalLearningPreference = (enabled: boolean) =>
		(
			SdkController.prototype as unknown as {
				applyGlobalApprovalLearningPreference: (this: unknown, enabled: boolean) => Promise<void>
			}
		).applyGlobalApprovalLearningPreference.call(owner, enabled)
	return { store, registered, owner }
}

type WriteMode = "pass" | "hold" | "fail"

interface WriteControl {
	mode: WriteMode
	calls: number
	release: () => void
	restore: () => void
}

/**
 * Instrument ONLY the backing storage operation (`setBatch` on the real
 * ClineFileStorage instance). Everything above it — the real StateManager, the
 * real settings ingress, the real controller method — is untouched.
 */
function instrumentBackingWrites(storage: ReturnType<typeof createStorageContext>): WriteControl {
	const backing = storage.globalStateBackingStore
	const original = backing.setBatch.bind(backing)
	let gate: Promise<void> = Promise.resolve()
	let releaseGate: (() => void) | null = null
	const control: WriteControl = {
		mode: "pass",
		calls: 0,
		release: () => {
			releaseGate?.()
			releaseGate = null
			gate = Promise.resolve()
		},
		restore: () => {
			backing.setBatch = original
		},
	}
	backing.setBatch = ((entries: Record<string, unknown>) => {
		control.calls += 1
		if (control.mode === "fail") {
			throw new Error("injected durable write failure")
		}
		if (control.mode === "hold") {
			if (!releaseGate) {
				gate = new Promise<void>((resolve) => {
					releaseGate = resolve
				})
			}
			const held = gate
			return held.then(() => original(entries))
		}
		return original(entries)
	}) as typeof backing.setBatch
	return control
}

/** Deterministic event-loop drain (no sleeps/timeouts as synchronization). */
async function drain(turns = 6): Promise<void> {
	for (let i = 0; i < turns; i++) {
		await new Promise<void>((resolve) => setImmediate(resolve))
	}
}

describe("ALM-02-C1 W1 — real StateManager + ClineFileStorage durable preference", () => {
	beforeEach(() => {
		tempDir = makeTempDir()
		filePath = path.join(tempDir, "data", "globalState.json")
	})

	afterAll(() => {
		if (tempDir && fs.existsSync(tempDir)) {
			fs.rmSync(tempDir, { recursive: true, force: true })
		}
	})

	async function mount(dir: string = tempDir) {
		vi.resetModules()
		const { StateManager } = await import("../../core/storage/StateManager")
		const storage = createStorageContext({ clineDir: dir })
		const stateManager = await StateManager.initialize(storage)
		const { store, registered, owner } = await buildOwner(stateManager)
		return { storage, stateManager, store, registered, owner }
	}

	it("D01 delayed ON: no success acknowledgment / effective ON before the backing bytes are durable", async () => {
		const { storage, store, owner } = await mount()
		const writes = instrumentBackingWrites(storage)
		writes.mode = "hold"

		let settled = false
		let rejected: unknown
		const pending = updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true }))
			.then(() => {
				settled = true
			})
			.catch((error) => {
				settled = true
				rejected = error
			})
		await drain()

		// Held: the write has not been durably committed.
		expect(persistedBytes()[SETTING_KEY]).not.toBe(true)
		// CONTRACT: no acknowledgment of persistence while the write is held,
		// and no effective ON that is not durable.
		expect(settled && rejected === undefined).toBe(false)
		expect(store.isGlobalLearnEnabled()).toBe(false)

		writes.release()
		await pending
		await drain()

		expect(persistedBytes()[SETTING_KEY]).toBe(true)
		expect(new ClineFileStorage(filePath).get(SETTING_KEY)).toBe(true)
		expect(store.isGlobalLearnEnabled()).toBe(true)
		// C1 (W2/P0-B): the preference alone does NOT pre-arm ALL authority
		// before a route/envelope applicability is established.
		expect(store.peekArmed()).toBe("none")
	})

	it("D02 failed ON from durably OFF: no ON acknowledgment, no live ON, no stale pending ON flush", async () => {
		const { storage, stateManager, store, owner } = await mount()
		expect(persistedBytes()[SETTING_KEY]).toBeUndefined()
		const writes = instrumentBackingWrites(storage)
		writes.mode = "fail"

		let threw = false
		try {
			await updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true }))
		} catch {
			threw = true
		}
		await drain()

		// CONTRACT: the failed durable write is reported honestly.
		expect(threw).toBe(true)
		// CONTRACT: no effective ON / live suppression while the write failed.
		expect(store.isGlobalLearnEnabled()).toBe(false)
		expect(store.peekArmed()).toBe("none")
		expect(persistedBytes()[SETTING_KEY]).not.toBe(true)

		// CONTRACT: no stale pending ON write flushes when storage recovers.
		writes.mode = "pass"
		await stateManager.flushPendingState()
		await drain()
		expect(persistedBytes()[SETTING_KEY]).not.toBe(true)
		expect(new ClineFileStorage(filePath).get(SETTING_KEY)).not.toBe(true)
		expect(store.isGlobalLearnEnabled()).toBe(false)
	})

	it("D03 OFF while active: immediate revocation; failed OFF persistence is honest; retry persists OFF", async () => {
		const { storage, stateManager, store, owner } = await mount()
		await updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true }))
		await stateManager.flushPendingState()
		await drain()
		expect(persistedBytes()[SETTING_KEY]).toBe(true)
		expect(store.isGlobalLearnEnabled()).toBe(true)

		const writes = instrumentBackingWrites(storage)
		writes.mode = "fail"
		let threw = false
		try {
			await updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: false }))
		} catch {
			threw = true
		}
		await drain()

		// CONTRACT: effective revocation is immediate, even when the durable
		// write fails.
		expect(store.isGlobalLearnEnabled()).toBe(false)
		// CONTRACT: a failed OFF write is NOT a durable success — reported
		// honestly, and the durable bytes are honestly still ON.
		expect(threw).toBe(true)
		expect(persistedBytes()[SETTING_KEY]).toBe(true)

		// Normal retry persists OFF without an implicit ON.
		writes.mode = "pass"
		await updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: false }))
		await drain()
		expect(persistedBytes()[SETTING_KEY]).toBe(false)
		expect(store.isGlobalLearnEnabled()).toBe(false)
		// Fresh reader over the same bytes reads OFF.
		expect(new ClineFileStorage(filePath).get(SETTING_KEY)).toBe(false)
	})

	it("D04 ordered ON/OFF/ON with held writes: no ack precedes durability; final state coherent", async () => {
		const { storage, stateManager, store, owner } = await mount()
		const writes = instrumentBackingWrites(storage)
		writes.mode = "hold"

		const acks: number[] = []
		const p1 = updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true })).then(
			() => acks.push(1),
		)
		await drain()
		const p2 = updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: false })).then(
			() => acks.push(2),
		)
		await drain()
		// OFF revokes effectively at once, before its persistence settles.
		expect(store.isGlobalLearnEnabled()).toBe(false)
		const p3 = updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true })).then(
			() => acks.push(3),
		)
		await drain()

		// CONTRACT: no transaction acknowledges success while its write is held
		// and the durable bytes do not yet carry that transaction's value.
		expect(acks).toEqual([])

		writes.mode = "pass"
		writes.release()
		await Promise.all([p1, p2, p3])
		await stateManager.flushPendingState()
		await drain()

		// Final coherent state: bytes and live store agree with the LAST
		// acknowledged transaction (ON).
		expect(persistedBytes()[SETTING_KEY]).toBe(true)
		expect(store.isGlobalLearnEnabled()).toBe(true)
	})

	it("D05 absent/malformed defaults OFF; durably ON preserves the preference without a task-specific grant", async () => {
		// 1. Absent key (fresh profile).
		const absent = await mount()
		absent.store.setGlobalLearnPreference(absent.stateManager.getGlobalSettingsKey(SETTING_KEY) === true)
		expect(absent.store.isGlobalLearnEnabled()).toBe(false)
		expect(absent.store.peekArmed()).toBe("none")
		expect(absent.store.getOverride("session-d05")).toBe("none")

		// 2. Malformed persisted value ("yes") never enables.
		const malformedDir = makeTempDir()
		const malformedStorage = createStorageContext({ clineDir: malformedDir })
		fs.writeFileSync(path.join(malformedStorage.dataDir, "globalState.json"), JSON.stringify({ [SETTING_KEY]: "yes" }))
		vi.resetModules()
		const { StateManager: MalformedSM } = await import("../../core/storage/StateManager")
		const malformedManager = await MalformedSM.initialize(createStorageContext({ clineDir: malformedDir }))
		const malformedStore = new SessionAutoApprovalStore()
		malformedStore.setGlobalLearnPreference(malformedManager.getGlobalSettingsKey(SETTING_KEY) === true)
		expect(malformedStore.isGlobalLearnEnabled()).toBe(false)
		expect(malformedStore.peekArmed()).toBe("none")

		// 3. Durably ON: a fresh loaded profile preserves the preference and
		// applies NO task-specific grant before route resolution.
		const onDir = makeTempDir()
		const onStorage = createStorageContext({ clineDir: onDir })
		fs.writeFileSync(path.join(onStorage.dataDir, "globalState.json"), JSON.stringify({ [SETTING_KEY]: true }))
		vi.resetModules()
		const { StateManager: OnSM } = await import("../../core/storage/StateManager")
		const onManager = await OnSM.initialize(createStorageContext({ clineDir: onDir }))
		const onStore = new SessionAutoApprovalStore()
		onStore.setGlobalLearnPreference(onManager.getGlobalSettingsKey(SETTING_KEY) === true)
		expect(onStore.isGlobalLearnEnabled()).toBe(true)
		expect(onStore.peekArmed()).toBe("none")
		expect(onStore.getOverride("session-not-started")).toBe("none")
		expect(onStore.getLearnEnvelopeBinding("session-not-started")).toBeUndefined()

		fs.rmSync(malformedDir, { recursive: true, force: true })
		fs.rmSync(onDir, { recursive: true, force: true })
	})
})
