/**
 * ACT-CLINEMM-ALM-02 (W1b/W1c) — durable persistence round-trip witness.
 *
 * Proves the operator write reaches REAL persisted bytes and survives a
 * reconstructed owner, exercising the actual production seams:
 *
 *   updateSettings (operator settings boundary, real handler)
 *     → controller.stateManager.setGlobalState("clinemmApprovalLearningEnabled", true)
 *       → ClineFileStorage on disk
 *     → SdkController.prototype.applyGlobalApprovalLearningPreference (real)
 *
 *   fresh ClineFileStorage over the SAME file bytes + fresh SessionAutoApprovalStore
 *     → hydration identical to the SdkController constructor
 *     → automatic current-envelope binding (ensureGlobalLearnBinding, real)
 *     → eligible discretionary ASK admitted with zero preview/confirm
 *
 * Evidence class: REAL_PRODUCTION_SEAM. No live model, no OS command launch.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { UpdateSettingsRequest } from "@shared/proto/cline/state"
import { ClineFileStorage } from "@shared/storage/ClineFileStorage"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Controller } from "../../core/controller"
import { updateSettings } from "../../core/controller/state/updateSettings"
import { composeLearnAdmission, computeLearnEnvelopeIdentity, LearnOccurrenceRegistry } from "../alm01c1.learn-admission"
import { Controller as SdkController } from "../SdkController"
import { SessionAutoApprovalStore } from "../session-auto-approval"

const SETTING_KEY = "clinemmApprovalLearningEnabled"
const SESSION = "session-alm02-persist"
const WORKSPACE = "/tmp/alm02-persist-workspace"

function envelope() {
	const identity = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
	return { supportedRoute: true, backendAvailable: true, identity, summary: "scope" }
}

function makeTempDir(): string {
	const dir = path.join(os.tmpdir(), `cline-alm02-persist-${Date.now()}-${Math.random().toString(36).slice(2)}`)
	fs.mkdirSync(dir, { recursive: true })
	return dir
}

/** A host owner whose only durable backing is the real ClineFileStorage file. */
function buildOwner(filePath: string) {
	const storage = new ClineFileStorage(filePath)
	const store = new SessionAutoApprovalStore()
	const stateManager = {
		getGlobalSettingsKey: (key: string) => storage.get(key),
		setGlobalState: vi.fn(async (key: string, value: any) => {
			await storage.update(key, value)
		}),
		setGlobalStateBatch: vi.fn(),
	}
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
	return { storage, store, stateManager, owner, registered }
}

describe("ALM-02 W1 — durable global preference round-trip", () => {
	let tempDir: string
	let filePath: string

	beforeEach(() => {
		tempDir = makeTempDir()
		filePath = path.join(tempDir, "globalState.json")
	})

	afterEach(() => {
		if (tempDir && fs.existsSync(tempDir)) {
			fs.rmSync(tempDir, { recursive: true, force: true })
		}
	})

	it("D1: operator enable via updateSettings persists to disk and is acknowledged into the live host", async () => {
		const first = buildOwner(filePath)
		await updateSettings(first.owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true }))

		expect(first.storage.get(SETTING_KEY)).toBe(true)
		expect(JSON.parse(fs.readFileSync(filePath, "utf-8"))[SETTING_KEY]).toBe(true)
		expect(first.store.isGlobalLearnEnabled()).toBe(true)
		expect(first.registered.handleOverrideChanged).toHaveBeenCalledWith("none")
		expect(first.owner.postStateToWebview).toHaveBeenCalled()
		// No task exists: the persistent preference is visible before any
		// task, and it is NOT yet an effective ALL override (C1 P0-B).
		expect(first.store.peekArmed()).toBe("none")
	})

	it("D2: a reconstructed owner reading ONLY the persisted bytes restores the preference and admits the first eligible command", async () => {
		const first = buildOwner(filePath)
		await updateSettings(first.owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true }))

		// Fresh owner over the same file bytes (no shared in-memory state).
		const second = buildOwner(filePath)
		// Hydration is the same read the SdkController constructor performs.
		second.store.setGlobalLearnPreference(second.stateManager.getGlobalSettingsKey(SETTING_KEY) === true)
		expect(second.store.isGlobalLearnEnabled()).toBe(true)
		expect(second.store.peekArmed()).toBe("none") // C1 P0-B: not effective pre-task
		expect(second.store.consumePendingOverride(SESSION)).toBe(true)
		expect(second.store.getOverride(SESSION)).toBe("none") // awaits applicability
		// No proposal was ever issued for this fresh owner.
		expect(second.store.getLearnEnvelopeProposal(SESSION, "anything")).toBeUndefined()

		const registry = new LearnOccurrenceRegistry()
		const thisObj = {
			sessionAutoApproval: second.store,
			sessions: { getActiveSession: () => ({ sessionId: SESSION }) },
			resolveLearnEffectiveEnvelope: async () => envelope(),
		}
		const ensure = () =>
			(
				SdkController.prototype as unknown as { ensureGlobalLearnBinding: (this: unknown) => Promise<void> }
			).ensureGlobalLearnBinding.call(thisObj)
		const composed = await composeLearnAdmission({
			provider: {
				getLearnConsentToken: () => second.store.getLearnConsentToken(SESSION),
				isLearnConsentTokenValid: (token: Parameters<SessionAutoApprovalStore["isLearnConsentTokenValid"]>[0]) =>
					second.store.isLearnConsentTokenValid(token),
				getLearnEnvelopeBinding: () => second.store.getLearnEnvelopeBinding(SESSION),
				resolveEffectiveEnvelope: async () => envelope(),
				reserveOccurrence: (draft: Parameters<LearnOccurrenceRegistry["reserve"]>[0]) => registry.reserve(draft),
				ensureCurrentLearnBinding: ensure,
			},
			shadow: {
				kind: "ask",
				source: "host_mode_all_opaque_authority_indeterminate",
				reason: "opaque",
				refusalClasses: ["composition-leaf-refusal"],
			},
			hostMode: "all",
			hostMandatorySeatbelt: true,
			hasExecutionPlan: true,
			sessionId: SESSION,
			toolCallId: "tc-alm02-persist",
			subjectDigest: "subject-alm02-persist",
		})
		expect(composed.admitted).toBe(true)
		expect(composed.occurrence).toBeDefined()
		expect(registry.all()).toHaveLength(1)
		expect(second.store.getLearnEnvelopeBinding(SESSION)?.envelopeDigest).toBe(envelope().identity.digest)
	})

	it("D3: an absent or malformed persisted value never enables global Learn", async () => {
		// Absent key (fresh profile).
		const empty = buildOwner(filePath)
		empty.store.setGlobalLearnPreference(empty.stateManager.getGlobalSettingsKey(SETTING_KEY) === true)
		expect(empty.store.isGlobalLearnEnabled()).toBe(false)
		expect(empty.store.peekArmed()).toBe("none")

		// Malformed legacy/tampered value: a truthy string is NOT boolean true.
		fs.writeFileSync(filePath, JSON.stringify({ [SETTING_KEY]: "yes" }))
		const malformed = buildOwner(filePath)
		malformed.store.setGlobalLearnPreference(malformed.stateManager.getGlobalSettingsKey(SETTING_KEY) === true)
		expect(malformed.store.isGlobalLearnEnabled()).toBe(false)
		expect(malformed.store.peekArmed()).toBe("none")
	})

	it("D4: operator disable persists false and revokes the live Learn preference", async () => {
		const first = buildOwner(filePath)
		await updateSettings(first.owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true }))
		expect(first.store.isGlobalLearnEnabled()).toBe(true)
		await updateSettings(first.owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: false }))
		expect(first.storage.get(SETTING_KEY)).toBe(false)
		expect(first.store.isGlobalLearnEnabled()).toBe(false)
		expect(first.store.peekArmed()).toBe("none")

		const second = buildOwner(filePath)
		second.store.setGlobalLearnPreference(second.stateManager.getGlobalSettingsKey(SETTING_KEY) === true)
		expect(second.store.isGlobalLearnEnabled()).toBe(false)
	})

	it("D5 (W2-N09): a failed durable write never reports the preference as enabled", async () => {
		const storage = new ClineFileStorage(filePath)
		const store = new SessionAutoApprovalStore()
		const stateManager = {
			getGlobalSettingsKey: (key: string) => storage.get(key),
			setGlobalState: vi.fn(async () => {
				throw new Error("durable write failed")
			}),
			setGlobalStateBatch: vi.fn(),
		}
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

		await updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true })).catch(
			() => undefined,
		)

		// Fail closed: nothing persisted, the live store is NOT enabled, and a
		// fresh owner over those bytes is also disabled.
		expect(stateManager.setGlobalState).toHaveBeenCalled()
		expect(storage.get(SETTING_KEY)).toBeUndefined()
		expect(store.isGlobalLearnEnabled()).toBe(false)
		const restored = new SessionAutoApprovalStore()
		const fresh = new ClineFileStorage(filePath)
		restored.setGlobalLearnPreference(fresh.get(SETTING_KEY) === true)
		expect(restored.isGlobalLearnEnabled()).toBe(false)
		expect(restored.peekArmed()).toBe("none")
	})

	it("D6 (W2-N02): non-boolean text never enables the preference through either ingress", async () => {
		// Store ingress: a model-shaped truthy string is NOT boolean true.
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference("true" as unknown as boolean)
		expect(store.isGlobalLearnEnabled()).toBe(false)
		store.setGlobalLearnPreference(1 as unknown as boolean)
		expect(store.isGlobalLearnEnabled()).toBe(false)

		// Settings boundary: a non-boolean wire value persists the fail-closed
		// value (false), never an enabled preference.
		const first = buildOwner(filePath)
		await updateSettings(
			first.owner as unknown as Controller,
			UpdateSettingsRequest.create({ [SETTING_KEY]: "true" as unknown as boolean }),
		)
		expect(first.storage.get(SETTING_KEY)).toBe(false)
		expect(first.store.isGlobalLearnEnabled()).toBe(false)
	})
})
