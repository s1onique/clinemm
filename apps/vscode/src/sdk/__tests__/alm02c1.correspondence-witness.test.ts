/**
 * ACT-CLINEMM-ALM-02-C1 (W4) — real-seam correspondence witness child.
 *
 * Emits ONE occurrence-qualified row per declared key on stdout as
 * `[alm02c1-row] <json>`. The compiled oracle predictions are produced in a
 * SEPARATE process; this child never reads the oracle and never computes an
 * expected answer — every field is read from the real production seam.
 *
 * Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (fixture storage +
 * inert supervisor). No live model, no OS command launch, no extension-host
 * restart.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { UpdateSettingsRequest } from "@shared/proto/cline/state"
import { ClineFileStorage } from "@shared/storage/ClineFileStorage"
import { createStorageContext } from "@shared/storage/storage-context"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/services/logging/distinctId", () => ({ initializeDistinctId: async () => {} }))
vi.mock("../../core/storage/disk", () => ({
	readTaskSettingsFromStorage: async () => ({}),
	writeTaskSettingsToStorage: async () => {},
}))
vi.mock("../../core/storage/remote-config/utils", () => ({ filterAllowedRemoteConfigFields: (x: unknown) => x }))

import type { Controller } from "../../core/controller"
import { updateSettings } from "../../core/controller/state/updateSettings"
import {
	type ComposeLearnAdmissionArgs,
	composeLearnAdmission,
	computeLearnEnvelopeIdentity,
	type LearnAdmissionProvider,
	LearnOccurrenceRegistry,
	type LearnShadowDecision,
} from "../alm01c1.learn-admission"
import { Controller as SdkController } from "../SdkController"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"

const TAG = "[alm02c1-row]"
const SETTING_KEY = "clinemmApprovalLearningEnabled"
const WORKSPACE = "/tmp/alm02c1-correspondence-workspace"

function emit(key: string, override: string, binding: boolean, learnAdmitted: boolean, starts: number, seam: string): void {
	// eslint-disable-next-line no-console
	console.log(`${TAG} ${JSON.stringify({ key, override, binding, learnAdmitted, starts, seam })}`)
}

const SHADOW_ASK: LearnShadowDecision = {
	kind: "ask",
	source: "host_mode_all_argv_projection_indeterminate",
	reason: "opaque",
	refusalClasses: ["composition-leaf-refusal"],
}
const SHADOW_DENY: LearnShadowDecision = {
	kind: "deny",
	source: "host_hard_deny",
	reason: "hard_deny",
	refusalClasses: ["hard-deny"],
}
const SHADOW_HARD_FLOOR: LearnShadowDecision = {
	kind: "deny",
	source: "host_hard_floor",
	reason: "hard_floor",
	refusalClasses: ["hard-floor"],
}

type Envelope = {
	supportedRoute: boolean
	backendAvailable: boolean
	identity?: ReturnType<typeof computeLearnEnvelopeIdentity>
	summary: string
}

function envelopeFor(seed: string, supportedRoute = true, backendAvailable = true): Envelope {
	const root = `${WORKSPACE}-${seed}`
	return {
		supportedRoute,
		backendAvailable,
		identity: computeLearnEnvelopeIdentity({ cwd: root, workspaceRoots: [root] }),
		summary: seed,
	}
}

function buildSeam(sessionId: string, store: SessionAutoApprovalStore, envelope: Envelope) {
	const registry = new LearnOccurrenceRegistry()
	const thisObj = {
		sessionAutoApproval: store,
		sessions: { getActiveSession: () => ({ sessionId }) },
		resolveLearnEffectiveEnvelope: async () => envelope,
	}
	const ensure = () =>
		(
			SdkController.prototype as unknown as {
				ensureGlobalLearnBinding: (this: unknown) => Promise<void>
			}
		).ensureGlobalLearnBinding.call(thisObj)
	const provider: LearnAdmissionProvider = {
		getLearnConsentToken: () => store.getLearnConsentToken(sessionId),
		isLearnConsentTokenValid: (token) => store.isLearnConsentTokenValid(token),
		getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(sessionId),
		resolveEffectiveEnvelope: async () => envelope,
		reserveOccurrence: (draft) => registry.reserve(draft),
		ensureCurrentLearnBinding: ensure,
	}
	const base: ComposeLearnAdmissionArgs = {
		provider,
		shadow: SHADOW_ASK,
		hostMode: "all",
		hostMandatorySeatbelt: true,
		hasExecutionPlan: true,
		sessionId,
		toolCallId: `tc-${sessionId}`,
		subjectDigest: `subject-${sessionId}`,
	}
	return { registry, provider, base, ensure }
}

function stateOf(store: SessionAutoApprovalStore, sessionId: string) {
	return {
		override: store.getOverride(sessionId),
		binding: store.getLearnEnvelopeBinding(sessionId) !== undefined,
	}
}

describe("ALM-02-C1 W4 — real-seam correspondence witness rows", () => {
	let tempDir: string
	let filePath: string

	function makeTempDir(): string {
		const dir = path.join(os.tmpdir(), `cline-alm02c1-w4-${Date.now()}-${Math.random().toString(36).slice(2)}`)
		fs.mkdirSync(dir, { recursive: true })
		return dir
	}

	beforeEach(() => {
		tempDir = makeTempDir()
		filePath = path.join(tempDir, "data", "globalState.json")
	})

	afterAll(() => {
		if (tempDir && fs.existsSync(tempDir)) {
			fs.rmSync(tempDir, { recursive: true, force: true })
		}
	})

	/** Independent read of the persisted bytes (never the in-memory cache). */
	function persistedBytes(): Record<string, unknown> {
		if (!fs.existsSync(filePath)) return {}
		return JSON.parse(fs.readFileSync(filePath, "utf-8")) as Record<string, unknown>
	}

	type WriteMode = "pass" | "hold" | "fail"

	interface WriteControl {
		mode: WriteMode
		calls: number
		release: () => void
	}

	/** Instrument ONLY the backing storage operation (real ClineFileStorage). */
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

	async function mount(dir: string = tempDir) {
		vi.resetModules()
		const { StateManager } = await import("../../core/storage/StateManager")
		const storage = createStorageContext({ clineDir: dir })
		const stateManager = await StateManager.initialize(storage)
		const { store, registered, owner } = await buildOwner(stateManager)
		return { storage, stateManager, store, registered, owner }
	}

	it("U01.enabled-task1 — acked ON, first task's first eligible ASK is admitted", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const session = "session-c1-corr-task1"
		expect(store.consumePendingOverride(session)).toBe(true)
		expect(store.getOverride(session)).toBe("none")
		const seam = buildSeam(session, store, envelopeFor("u01"))
		const composed = await composeLearnAdmission(seam.base)
		expect(composed.admitted).toBe(true)
		const state = stateOf(store, session)
		emit(
			"U01.enabled-task1",
			state.override,
			state.binding,
			composed.admitted,
			composed.occurrence !== undefined ? 1 : 0,
			"composeLearnAdmission+ensureGlobalLearnBinding",
		)
	})

	it("U02.task2 — second task admitted under the same single preference", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const first = "session-c1-corr-task2a"
		store.consumePendingOverride(first)
		await composeLearnAdmission(buildSeam(first, store, envelopeFor("u02a")).base)
		const second = "session-c1-corr-task2"
		expect(store.consumePendingOverride(second)).toBe(true)
		const seam = buildSeam(second, store, envelopeFor("u02"))
		const composed = await composeLearnAdmission(seam.base)
		expect(composed.admitted).toBe(true)
		const state = stateOf(store, second)
		emit(
			"U02.task2",
			state.override,
			state.binding,
			composed.admitted,
			composed.occurrence !== undefined ? 1 : 0,
			"composeLearnAdmission+ensureGlobalLearnBinding",
		)
	})

	it("N14/U03/P05 — active-task enable selects, promotion acts, disable restores ordinary", async () => {
		const dir = makeTempDir()
		const file = path.join(dir, "globalState.json")
		try {
			const storage = new ClineFileStorage(file)
			const store = new SessionAutoApprovalStore()
			const stateManager = {
				getGlobalSettingsKey: (key: string) => storage.get(key),
				setGlobalState: vi.fn(async (key: string, value: unknown) => {
					await storage.update(key, value)
				}),
				setGlobalStateBatch: vi.fn(),
				flushPendingState: vi.fn(async () => undefined),
			}
			const owner: Record<string, unknown> = {
				stateManager,
				sessionAutoApproval: store,
				sessionAutoApprovalRebuild: { handleOverrideChanged: vi.fn() },
				postStateToWebview: vi.fn(async () => undefined),
			}
			owner.applyGlobalApprovalLearningPreference = (enabled: boolean) =>
				(
					SdkController.prototype as unknown as {
						applyGlobalApprovalLearningPreference: (this: unknown, enabled: boolean) => Promise<void>
					}
				).applyGlobalApprovalLearningPreference.call(owner, enabled)

			const session = "session-c1-corr-active"
			store.setOverride(session, "all")
			expect(store.isGlobalLearnEnabled()).toBe(false)

			await updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true }))
			const beforePromotion = stateOf(store, session)
			expect(store.isGlobalLearnSelectedForSession(session)).toBe(true)
			expect(beforePromotion.override).toBe("all")
			emit(
				"N14.active-enable-not-promoted",
				beforePromotion.override,
				beforePromotion.binding,
				beforePromotion.override === LEARN_OVERRIDE,
				0,
				"updateSettings+applyGlobalApprovalLearningPreference",
			)

			const composed = await composeLearnAdmission(buildSeam(session, store, envelopeFor("u03")).base)
			expect(composed.admitted).toBe(true)
			const effective = stateOf(store, session)
			expect(effective.override).toBe(LEARN_OVERRIDE)
			emit(
				"U03.active-enable",
				effective.override,
				effective.binding,
				composed.admitted,
				composed.occurrence !== undefined ? 1 : 0,
				"updateSettings+composeLearnAdmission+ensureGlobalLearnBinding",
			)

			await updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: false }))
			const afterDisable = stateOf(store, session)
			const refused = await composeLearnAdmission(buildSeam(session, store, envelopeFor("p05")).base)
			expect(refused.admitted).toBe(false)
			emit(
				"P05.disable",
				afterDisable.override,
				afterDisable.binding,
				refused.admitted,
				refused.occurrence !== undefined ? 1 : 0,
				"updateSettings+composeLearnAdmission",
			)
			expect(new ClineFileStorage(file).get(SETTING_KEY)).toBe(false)
		} finally {
			fs.rmSync(dir, { recursive: true, force: true })
		}
	})

	it("U04.restart — a fresh store hydrated from persisted ON admits a fresh task", async () => {
		const dir = makeTempDir()
		const file = path.join(dir, "globalState.json")
		try {
			const storage = new ClineFileStorage(file)
			const store1 = new SessionAutoApprovalStore()
			const owner1: Record<string, unknown> = {
				stateManager: {
					getGlobalSettingsKey: (key: string) => storage.get(key),
					setGlobalState: vi.fn(async (key: string, value: unknown) => {
						await storage.update(key, value)
					}),
					setGlobalStateBatch: vi.fn(),
					flushPendingState: vi.fn(async () => undefined),
				},
				sessionAutoApproval: store1,
				sessionAutoApprovalRebuild: { handleOverrideChanged: vi.fn() },
				postStateToWebview: vi.fn(async () => undefined),
			}
			owner1.applyGlobalApprovalLearningPreference = (enabled: boolean) =>
				(
					SdkController.prototype as unknown as {
						applyGlobalApprovalLearningPreference: (this: unknown, enabled: boolean) => Promise<void>
					}
				).applyGlobalApprovalLearningPreference.call(owner1, enabled)
			await updateSettings(owner1 as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true }))
			const persisted = new ClineFileStorage(file).get(SETTING_KEY)
			expect(persisted).toBe(true)

			// Fresh store = reconstructed host state (NOT an extension-host restart).
			const store2 = new SessionAutoApprovalStore()
			const owner2: Record<string, unknown> = {
				stateManager: { getGlobalSettingsKey: (key: string) => new ClineFileStorage(file).get(key) },
				sessionAutoApproval: store2,
				sessionAutoApprovalRebuild: { handleOverrideChanged: vi.fn() },
				postStateToWebview: vi.fn(async () => undefined),
			}
			owner2.applyGlobalApprovalLearningPreference = (enabled: boolean) =>
				(
					SdkController.prototype as unknown as {
						applyGlobalApprovalLearningPreference: (this: unknown, enabled: boolean) => Promise<void>
					}
				).applyGlobalApprovalLearningPreference.call(owner2, enabled)
			await (owner2.applyGlobalApprovalLearningPreference as (enabled: boolean) => Promise<void>)(persisted === true)
			expect(store2.isGlobalLearnEnabled()).toBe(true)

			const session = "session-c1-corr-restart"
			expect(store2.consumePendingOverride(session)).toBe(true)
			const composed = await composeLearnAdmission(buildSeam(session, store2, envelopeFor("u04")).base)
			expect(composed.admitted).toBe(true)
			const state = stateOf(store2, session)
			emit(
				"U04.restart",
				state.override,
				state.binding,
				composed.admitted,
				composed.occurrence !== undefined ? 1 : 0,
				"persisted-readback+applyGlobalApprovalLearningPreference+composeLearnAdmission",
			)
		} finally {
			fs.rmSync(dir, { recursive: true, force: true })
		}
	})

	it("P07.rebind — a fresh binding after a rebind admits its fresh token", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const session = "session-c1-corr-rebind"
		store.consumePendingOverride(session)
		await composeLearnAdmission(buildSeam(session, store, envelopeFor("p07-a")).base)
		const second = envelopeFor("p07-b")
		const binding = store.rebindGlobalLearnEnvelope(session, second.identity!.digest!, second.summary)
		expect(binding).toBeDefined()
		const composed = await composeLearnAdmission(buildSeam(session, store, second).base)
		expect(composed.admitted).toBe(true)
		const state = stateOf(store, session)
		emit(
			"P07.rebind",
			state.override,
			state.binding,
			composed.admitted,
			composed.occurrence !== undefined ? 1 : 0,
			"rebindGlobalLearnEnvelope+composeLearnAdmission",
		)
	})

	it("F01.global-learn — effective Learn admits the eligible discretionary ASK", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const session = "session-c1-corr-f01-learn"
		store.consumePendingOverride(session)
		const composed = await composeLearnAdmission(buildSeam(session, store, envelopeFor("f01-learn")).base)
		expect(composed.admitted).toBe(true)
		const state = stateOf(store, session)
		emit(
			"F01.global-learn",
			state.override,
			state.binding,
			composed.admitted,
			composed.occurrence !== undefined ? 1 : 0,
			"composeLearnAdmission+ensureGlobalLearnBinding",
		)
	})

	it("F01.ordinary-all — independent ordinary ALL is preserved and never a Learn admission", async () => {
		const store = new SessionAutoApprovalStore()
		const session = "session-c1-corr-f01-ordinary"
		store.setOverride(session, "all")
		expect(store.isGlobalLearnEnabled()).toBe(false)
		const composed = await composeLearnAdmission(buildSeam(session, store, envelopeFor("f01-ordinary")).base)
		expect(composed.admitted).toBe(false)
		const state = stateOf(store, session)
		emit("F01.ordinary-all", state.override, state.binding, composed.admitted, 0, "composeLearnAdmission")
	})

	it("N01.default-off — absent preference is OFF and admits nothing", async () => {
		const store = new SessionAutoApprovalStore()
		const session = "session-c1-corr-default-off"
		expect(store.isGlobalLearnEnabled()).toBe(false)
		expect(store.consumePendingOverride(session)).toBe(false)
		const composed = await composeLearnAdmission(buildSeam(session, store, envelopeFor("n01")).base)
		expect(composed.admitted).toBe(false)
		const state = stateOf(store, session)
		emit("N01.default-off", state.override, state.binding, composed.admitted, 0, "composeLearnAdmission")
	})

	it("N02.pending-on — a HELD (not yet durable) ON is never live", async () => {
		const { storage, store, owner } = await mount()
		const writes = instrumentBackingWrites(storage)
		writes.mode = "hold"
		try {
			const pending = updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true }))
			await drain()
			expect(persistedBytes()[SETTING_KEY]).not.toBe(true)
			expect(store.isGlobalLearnEnabled()).toBe(false)
			const session = "session-c1-corr-pending-on"
			expect(store.consumePendingOverride(session)).toBe(false)
			const composed = await composeLearnAdmission(buildSeam(session, store, envelopeFor("n02")).base)
			expect(composed.admitted).toBe(false)
			const state = stateOf(store, session)
			emit(
				"N02.pending-on",
				state.override,
				state.binding,
				composed.admitted,
				0,
				"updateSettings+held-durable-write+composeLearnAdmission",
			)
			writes.release()
			await pending
			await drain()
		} finally {
			writes.release()
			fs.rmSync(tempDir, { recursive: true, force: true })
		}
	})

	it("N03.failed-write — a FAILED durable write never enables", async () => {
		const { storage, stateManager, store, owner } = await mount()
		const writes = instrumentBackingWrites(storage)
		writes.mode = "fail"
		try {
			let threw = false
			try {
				await updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true }))
			} catch {
				threw = true
			}
			await drain()
			expect(threw).toBe(true)
			expect(store.isGlobalLearnEnabled()).toBe(false)
			expect(persistedBytes()[SETTING_KEY]).not.toBe(true)
			const session = "session-c1-corr-failed-write"
			const composed = await composeLearnAdmission(buildSeam(session, store, envelopeFor("n03")).base)
			expect(composed.admitted).toBe(false)
			const state = stateOf(store, session)
			emit(
				"N03.failed-write",
				state.override,
				state.binding,
				composed.admitted,
				0,
				"updateSettings+failed-durable-write+composeLearnAdmission",
			)
			writes.mode = "pass"
			await stateManager.flushPendingState()
			await drain()
			expect(persistedBytes()[SETTING_KEY]).not.toBe(true)
		} finally {
			fs.rmSync(tempDir, { recursive: true, force: true })
		}
	})

	it("N03.aba-disable — disable revokes immediately and restores ordinary policy", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const session = "session-c1-corr-aba-disable"
		store.consumePendingOverride(session)
		const envelope = envelopeFor("n03-aba")
		store.rebindGlobalLearnEnvelope(session, envelope.identity!.digest!, envelope.summary)
		expect(store.getOverride(session)).toBe(LEARN_OVERRIDE)
		store.setGlobalLearnPreference(false)
		expect(store.getOverride(session)).toBe("none")
		expect(store.getLearnEnvelopeBinding(session)).toBeUndefined()
		const composed = await composeLearnAdmission(buildSeam(session, store, envelope).base)
		expect(composed.admitted).toBe(false)
		const state = stateOf(store, session)
		emit(
			"N03.aba-disable",
			state.override,
			state.binding,
			composed.admitted,
			0,
			"setGlobalLearnPreference+rebindGlobalLearnEnvelope+composeLearnAdmission",
		)
	})

	it("N09.aba-stale-token — a token captured before a disable is stale at the gate", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const session = "session-c1-corr-aba-stale"
		store.consumePendingOverride(session)
		const envelope = envelopeFor("n09-aba")
		store.rebindGlobalLearnEnvelope(session, envelope.identity!.digest!, envelope.summary)
		const staleToken = store.getLearnConsentToken(session)
		expect(staleToken).toBeDefined()
		store.setGlobalLearnPreference(false)
		expect(store.isLearnConsentTokenValid(staleToken)).toBe(false)
		const seam = buildSeam(session, store, envelope)
		const staleBase: ComposeLearnAdmissionArgs = {
			...seam.base,
			provider: { ...seam.provider, getLearnConsentToken: () => staleToken },
		}
		const composed = await composeLearnAdmission(staleBase)
		expect(composed.admitted).toBe(false)
		const state = stateOf(store, session)
		emit(
			"N09.aba-stale-token",
			state.override,
			state.binding,
			composed.admitted,
			0,
			"captured-stale-token+composeLearnAdmission",
		)
	})

	it("N04.foreign-owner — a foreign owner cannot adopt the promoted binding", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const original = "session-c1-corr-owner"
		store.consumePendingOverride(original)
		await composeLearnAdmission(buildSeam(original, store, envelopeFor("n04-owner")).base)
		expect(store.getOverride(original)).toBe(LEARN_OVERRIDE)
		const foreign = "session-c1-corr-foreign"
		const composed = await composeLearnAdmission(buildSeam(foreign, store, envelopeFor("n04-owner")).base)
		expect(composed.admitted).toBe(false)
		const state = stateOf(store, original)
		emit("N04.foreign-owner", state.override, state.binding, composed.admitted, 0, "composeLearnAdmission-foreign-session")
	})

	it("N05.no-route — an unsupported route promotes nothing and admits nothing", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const session = "session-c1-corr-no-route"
		store.consumePendingOverride(session)
		// The real resolver returns NO identity when the route is unsupported.
		const unsupported: Envelope = { supportedRoute: false, backendAvailable: false, summary: "n05-no-route" }
		const composed = await composeLearnAdmission(buildSeam(session, store, unsupported).base)
		expect(composed.admitted).toBe(false)
		const state = stateOf(store, session)
		expect(state.override).toBe("none")
		emit("N05.no-route", state.override, state.binding, composed.admitted, 0, "composeLearnAdmission-unsupported-route")
	})

	it("N05.no-backend — an unavailable backend promotes nothing and admits nothing", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const session = "session-c1-corr-no-backend"
		store.consumePendingOverride(session)
		const unavailable: Envelope = { ...envelopeFor("n05-backend"), backendAvailable: false }
		const composed = await composeLearnAdmission(buildSeam(session, store, unavailable).base)
		expect(composed.admitted).toBe(false)
		const state = stateOf(store, session)
		expect(state.override).toBe("none")
		emit("N05.no-backend", state.override, state.binding, composed.admitted, 0, "composeLearnAdmission-unavailable-backend")
	})

	it("N06.hard-floor — a hard-floor protection is never promoted on an effective binding", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const session = "session-c1-corr-hard-floor"
		store.consumePendingOverride(session)
		const envelope = envelopeFor("n06-hard-floor")
		const promoted = await composeLearnAdmission(buildSeam(session, store, envelope).base)
		expect(promoted.admitted).toBe(true)
		expect(store.getOverride(session)).toBe(LEARN_OVERRIDE)
		const seam = buildSeam(session, store, envelope)
		const protectedBase: ComposeLearnAdmissionArgs = { ...seam.base, shadow: SHADOW_HARD_FLOOR }
		const composed = await composeLearnAdmission(protectedBase)
		expect(composed.admitted).toBe(false)
		const state = stateOf(store, session)
		emit("N06.hard-floor", state.override, state.binding, composed.admitted, 0, "composeLearnAdmission-hard-floor-shadow")
	})

	it("N06.deny — an explicit hard DENY is never promoted on an effective binding", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const session = "session-c1-corr-deny"
		store.consumePendingOverride(session)
		const envelope = envelopeFor("n06-deny")
		const promoted = await composeLearnAdmission(buildSeam(session, store, envelope).base)
		expect(promoted.admitted).toBe(true)
		expect(store.getOverride(session)).toBe(LEARN_OVERRIDE)
		const seam = buildSeam(session, store, envelope)
		const deniedBase: ComposeLearnAdmissionArgs = { ...seam.base, shadow: SHADOW_DENY }
		const composed = await composeLearnAdmission(deniedBase)
		expect(composed.admitted).toBe(false)
		const state = stateOf(store, session)
		emit("N06.deny", state.override, state.binding, composed.admitted, 0, "composeLearnAdmission-hard-deny-shadow")
	})

	it("N07.no-reservation — an unavailable evidence reservation suppresses nothing", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const session = "session-c1-corr-no-reservation"
		store.consumePendingOverride(session)
		const seam = buildSeam(session, store, envelopeFor("n07"))
		const noReservationBase: ComposeLearnAdmissionArgs = {
			...seam.base,
			provider: {
				...seam.provider,
				reserveOccurrence: () => {
					throw new Error("reservation capacity exhausted")
				},
			},
		}
		const composed = await composeLearnAdmission(noReservationBase)
		expect(composed.admitted).toBe(false)
		const state = stateOf(store, session)
		expect(state.override).toBe(LEARN_OVERRIDE)
		emit(
			"N07.no-reservation",
			state.override,
			state.binding,
			composed.admitted,
			0,
			"composeLearnAdmission-reservation-unavailable",
		)
	})

	it("N10.applicability-supersession — a stale token across a superseding envelope never admits", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const session = "session-c1-corr-supersession"
		store.consumePendingOverride(session)
		await composeLearnAdmission(buildSeam(session, store, envelopeFor("n10-a")).base)
		const staleToken = store.getLearnConsentToken(session)
		expect(staleToken).toBeDefined()
		const second = envelopeFor("n10-b")
		store.rebindGlobalLearnEnvelope(session, second.identity!.digest!, second.summary)
		const seam = buildSeam(session, store, second)
		const staleBase: ComposeLearnAdmissionArgs = {
			...seam.base,
			provider: { ...seam.provider, getLearnConsentToken: () => staleToken },
		}
		const composed = await composeLearnAdmission(staleBase)
		expect(composed.admitted).toBe(false)
		const state = stateOf(store, session)
		expect(state.override).toBe(LEARN_OVERRIDE)
		emit(
			"N10.applicability-supersession",
			state.override,
			state.binding,
			composed.admitted,
			0,
			"superseded-envelope+stale-token+composeLearnAdmission",
		)
	})

	it("N13.capability-drift — a receiver digest that differs from the binding never admits", async () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const session = "session-c1-corr-drift"
		store.consumePendingOverride(session)
		const bound = envelopeFor("n13-bound")
		await composeLearnAdmission(buildSeam(session, store, bound).base)
		expect(store.getOverride(session)).toBe(LEARN_OVERRIDE)
		const drift = envelopeFor("n13-drifted")
		const seam = buildSeam(session, store, bound)
		const driftBase: ComposeLearnAdmissionArgs = {
			...seam.base,
			provider: { ...seam.provider, resolveEffectiveEnvelope: async () => drift },
		}
		const composed = await composeLearnAdmission(driftBase)
		expect(composed.admitted).toBe(false)
		const state = stateOf(store, session)
		emit(
			"N13.capability-drift",
			state.override,
			state.binding,
			composed.admitted,
			0,
			"composeLearnAdmission-capability-drift",
		)
	})
})
