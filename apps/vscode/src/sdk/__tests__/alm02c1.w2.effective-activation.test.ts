/**
 * ACT-CLINEMM-ALM-02-C1 (W2) — global pre-arm and effective activation (P0-B).
 *
 * Drives the REAL SessionAutoApprovalStore and the REAL authority-projection
 * functions the production host-session seam composes
 * (`resolveEffectiveAutoApproval`, `resolveEffectiveHostMode`,
 * `isYoloSessionRequested`, `resolveSessionHostAuthorization`,
 * `isAllAuthorityOverride`) — the same functions `SdkController` uses when it
 * composes the host command authorization for a session override.
 *
 * P0-B QUESTION: with the persistent global Learn preference ON on an
 * UNSUPPORTED / non-applicable route (no resolved envelope/backend bound),
 * does the effective permission/completion authority change SOLELY because of
 * the global bit (implicit ALL), compared with the ordinary policy that would
 * have applied without the preference?
 *
 * Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. No live model, no
 * OS command launch.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { UpdateSettingsRequest } from "@shared/proto/cline/state"
import { ClineFileStorage } from "@shared/storage/ClineFileStorage"
import { describe, expect, it, vi } from "vitest"
import type { Controller } from "../../core/controller"
import { updateSettings } from "../../core/controller/state/updateSettings"
import { composeLearnAdmission, computeLearnEnvelopeIdentity, LearnOccurrenceRegistry } from "../alm01c1.learn-admission"
import { Controller as SdkController } from "../SdkController"
import {
	isAllAuthorityOverride,
	isYoloSessionRequested,
	LEARN_OVERRIDE,
	resolveEffectiveAutoApproval,
	resolveEffectiveHostMode,
	resolveSessionHostAuthorization,
	SessionAutoApprovalStore,
} from "../session-auto-approval"

const SESSION = "session-c1-w2-unsupported"
const WORKSPACE = "/tmp/alm02c1-w2-workspace"

/** An ordinary base authority with EVERY optional category OFF. */
const ORDINARY_BASE: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: {
		...DEFAULT_AUTO_APPROVAL_SETTINGS.actions,
		readFiles: false,
		editFiles: false,
		executeSafeCommands: false,
		executeAllCommands: false,
		useBrowser: false,
		useMcp: false,
	},
}

/** A minimal base CommandHostAuthorization the override composes over. */
const BASE_HOST_AUTHORIZATION = {
	mode: "manual",
	explicitDenyRules: [{ pattern: "rm -rf /", reason: "hard-deny" }],
} as unknown as Parameters<typeof resolveSessionHostAuthorization>[0]

function authorityUnder(store: SessionAutoApprovalStore, sessionId: string) {
	const override = store.getOverride(sessionId)
	return {
		override,
		allAuthority: isAllAuthorityOverride(override),
		hostMode: resolveEffectiveHostMode(ORDINARY_BASE, override),
		effectiveActions: resolveEffectiveAutoApproval(ORDINARY_BASE, override).actions,
		yoloRequested: isYoloSessionRequested(ORDINARY_BASE, override),
		sessionHostAuthorization: resolveSessionHostAuthorization(BASE_HOST_AUTHORIZATION, override),
	}
}

describe("ALM-02-C1 W2 — P0-B effective activation / implicit ALL on unsupported routes", () => {
	it("P0-B: an UNSUPPORTED Learn route under global ON keeps the ordinary policy (no implicit ALL)", () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		// Pre-task: the preference is visible but NOT an effective override.
		expect(store.isGlobalLearnEnabled()).toBe(true)
		expect(store.peekArmed()).toBe("none")
		// The first task binds the preference (applicability still pending).
		expect(store.consumePendingOverride(SESSION)).toBe(true)
		expect(store.getOverride(SESSION)).toBe("none")

		// UNSUPPORTED ROUTE: no envelope/backend was resolved or bound for this
		// session, so the incumbent Learn receiver would refuse admission.
		expect(store.getLearnEnvelopeBinding(SESSION)).toBeUndefined()

		const observed = authorityUnder(store, SESSION)

		// CONTRACT: on a non-applicable route, Learn is INAPPLICABLE — the
		// effective authority is the ORDINARY policy that would have applied
		// without the global preference. The global bit alone must not produce
		// ALL authority.
		expect(observed.allAuthority).toBe(false)
		expect(observed.hostMode).toBe("manual")
		expect(observed.effectiveActions.executeAllCommands).toBe(false)
		expect(observed.effectiveActions.readFiles).toBe(false)
		expect(observed.effectiveActions.editFiles).toBe(false)
		expect(observed.yoloRequested).toBe(false)
		expect(observed.sessionHostAuthorization).toBeUndefined()
	})

	it("P0-B conserved: an independently selected ordinary ALL stays ALL with global Learn OFF", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride(SESSION, "all")
		const observed = authorityUnder(store, SESSION)
		expect(observed.override).toBe("all")
		expect(observed.allAuthority).toBe(true)
		expect(observed.hostMode).toBe("all")
		expect(observed.sessionHostAuthorization?.mode).toBe("all")
		// Hard-deny composition is preserved structurally.
		expect(observed.sessionHostAuthorization?.explicitDenyRules?.length).toBeGreaterThan(0)
	})

	it("HOME: the persistent preference is selectable before any task exists", () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		expect(store.isGlobalLearnEnabled()).toBe(true)
		// C1 (P0-B): the preference is NOT an effective override pre-task — no
		// applicability can be established without a task/route.
		expect(store.peekArmed()).toBe("none")
		// No task/session exists yet: nothing is granted to any session.
		expect(store.getOverride("session-does-not-exist")).toBe("none")
	})

	it("P0-B supported route: Learn becomes effective once a resolved envelope is bound", () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		expect(store.consumePendingOverride(SESSION)).toBe(true)
		// Applicability not yet established: ordinary policy.
		expect(store.getOverride(SESSION)).toBe("none")
		const before = store.getAuthorityGeneration()
		const binding = store.rebindGlobalLearnEnvelope(SESSION, "digest-c1-w2", "scope")
		expect(binding).toBeDefined()
		// Promotion advances the generation and makes Learn effective.
		expect(store.getAuthorityGeneration()).toBeGreaterThan(before)
		expect(store.getOverride(SESSION)).toBe(LEARN_OVERRIDE)
		const observed = authorityUnder(store, SESSION)
		expect(observed.allAuthority).toBe(true)
		expect(observed.hostMode).toBe("all")
		expect(observed.sessionHostAuthorization?.mode).toBe("all")
	})

	it("P1-C active task: real settings RPC enable applies Learn on the live owner; disable restores ordinary; re-enable is a fresh generation", async () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cline-alm02c1-w2-"))
		const filePath = path.join(dir, "globalState.json")
		try {
			const storage = new ClineFileStorage(filePath)
			const store = new SessionAutoApprovalStore()
			const stateManager = {
				getGlobalSettingsKey: (key: string) => storage.get(key),
				setGlobalState: vi.fn(async (key: string, value: unknown) => {
					await storage.update(key, value)
				}),
				setGlobalStateBatch: vi.fn(),
				flushPendingState: vi.fn(async () => undefined),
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
			const identity = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
			const thisObj = {
				sessionAutoApproval: store,
				sessions: { getActiveSession: () => ({ sessionId: SESSION }) },
				resolveLearnEffectiveEnvelope: async () => ({
					supportedRoute: true,
					backendAvailable: true,
					identity,
					summary: "scope",
				}),
			}
			const ensure = () =>
				(
					SdkController.prototype as unknown as { ensureGlobalLearnBinding: (this: unknown) => Promise<void> }
				).ensureGlobalLearnBinding.call(thisObj)

			// An ALREADY ACTIVE task: appearing bound under ordinary ALL.
			store.setOverride(SESSION, "all")
			expect(store.getOverride(SESSION)).toBe("all")
			expect(store.isGlobalLearnEnabled()).toBe(false)

			// Operator enables via the REAL settings RPC on the live task.
			await updateSettings(
				owner as unknown as Controller,
				UpdateSettingsRequest.create({ clinemmApprovalLearningEnabled: true }),
			)
			expect(storage.get("clinemmApprovalLearningEnabled")).toBe(true)
			expect(store.isGlobalLearnEnabled()).toBe(true)
			expect(store.isGlobalLearnSelectedForSession(SESSION)).toBe(true)
			// Applicability not yet established: effective override stays ordinary.
			expect(store.getOverride(SESSION)).toBe("all")
			const genBeforePromotion = store.getAuthorityGeneration()
			// Next applicable ASK on the SAME live owner resolves applicability.
			await ensure()
			expect(store.getOverride(SESSION)).toBe(LEARN_OVERRIDE)
			expect(store.getAuthorityGeneration()).toBeGreaterThan(genBeforePromotion)
			expect(store.getLearnEnvelopeBinding(SESSION)).toBeDefined()
			// No task restart / per-task confirmation: the SAME session id is bound.
			expect(store.getOverride(SESSION)).toBe(LEARN_OVERRIDE)

			// Disable on the live task → immediate revocation → ordinary policy.
			await updateSettings(
				owner as unknown as Controller,
				UpdateSettingsRequest.create({ clinemmApprovalLearningEnabled: false }),
			)
			expect(store.getOverride(SESSION)).toBe("all")
			expect(store.isGlobalLearnSelectedForSession(SESSION)).toBe(false)
			expect(store.getLearnEnvelopeBinding(SESSION)).toBeUndefined()

			// Re-enable → a NEW generation and a fresh binding.
			await updateSettings(
				owner as unknown as Controller,
				UpdateSettingsRequest.create({ clinemmApprovalLearningEnabled: true }),
			)
			const genBeforeRe = store.getAuthorityGeneration()
			await ensure()
			expect(store.getOverride(SESSION)).toBe(LEARN_OVERRIDE)
			expect(store.getAuthorityGeneration()).toBeGreaterThan(genBeforeRe)

			// Task switch/replacement: a new session id gets its own binding only.
			expect(store.consumePendingOverride("session-c1-w2-next")).toBe(true)
			expect(store.getOverride(SESSION)).toBe("none")
			expect(store.getOverride("session-c1-w2-next")).toBe("none") // awaits its own applicability
			expect(store.isGlobalLearnSelectedForSession("session-c1-w2-next")).toBe(true)
		} finally {
			fs.rmSync(dir, { recursive: true, force: true })
		}
	})
})

describe("ALM-02-C1 W2 — P0-D stale request across awaits (deterministic hold)", () => {
	type Hold = { started: Promise<void>; release: () => void }

	function buildComposeSeam(sessionId: string) {
		const store = new SessionAutoApprovalStore()
		const registry = new LearnOccurrenceRegistry()
		const identity = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
		const envelope = { supportedRoute: true, backendAvailable: true, identity, summary: "scope" }
		let active = sessionId
		let hold: { promise: Promise<void>; start: () => void } | undefined
		const thisObj = {
			sessionAutoApproval: store,
			sessions: { getActiveSession: () => ({ sessionId: active }) },
			resolveLearnEffectiveEnvelope: async () => envelope,
		}
		const ensure = () =>
			(
				SdkController.prototype as unknown as { ensureGlobalLearnBinding: (this: unknown) => Promise<void> }
			).ensureGlobalLearnBinding.call(thisObj)
		const provider = {
			getLearnConsentToken: () => store.getLearnConsentToken(active),
			isLearnConsentTokenValid: (token: Parameters<SessionAutoApprovalStore["isLearnConsentTokenValid"]>[0]) =>
				store.isLearnConsentTokenValid(token),
			getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(active),
			resolveEffectiveEnvelope: async () => {
				if (hold) {
					hold.start()
					await hold.promise
				}
				return envelope
			},
			reserveOccurrence: (draft: Parameters<LearnOccurrenceRegistry["reserve"]>[0]) => registry.reserve(draft),
			ensureCurrentLearnBinding: ensure,
		}
		const base = {
			provider,
			shadow: {
				kind: "ask",
				source: "host_mode_all_argv_projection_indeterminate",
				reason: "opaque",
				refusalClasses: ["composition-leaf-refusal"],
			},
			hostMode: "all",
			hostMandatorySeatbelt: true,
			hasExecutionPlan: true,
			sessionId,
			toolCallId: "tc-c1-w2-p0d",
			subjectDigest: "subject-c1-w2-p0d",
		}
		return {
			store,
			registry,
			provider,
			base,
			setActive: (id: string) => {
				active = id
			},
			armHold: (): Hold => {
				let release!: () => void
				let start!: () => void
				const promise = new Promise<void>((r) => {
					release = r
				})
				const started = new Promise<void>((r) => {
					start = r
				})
				hold = { promise, start }
				return {
					started,
					release: () => {
						hold = undefined
						release()
					},
				}
			},
		}
	}

	it("P0-D stale owner: a task switch during the envelope await admits NOTHING (no late record)", async () => {
		const seam = buildComposeSeam(SESSION)
		seam.store.setGlobalLearnPreference(true)
		seam.store.consumePendingOverride(SESSION)
		const hold = seam.armHold()
		const pending = composeLearnAdmission(seam.base)
		await hold.started
		// Owner swap: the operator switched to a NEW task while the ORIGINAL
		// request is still awaiting applicability resolution.
		seam.setActive("session-c1-w2-other")
		seam.store.consumePendingOverride("session-c1-w2-other")
		hold.release()
		const composed = await pending
		expect(composed.admitted).toBe(false)
		expect(composed.occurrence).toBeUndefined()
		expect(seam.registry.all()).toHaveLength(0)
		// The new owner is untouched by the old request.
		expect(seam.store.getOverride("session-c1-w2-other")).toBe("none")
	})

	it("P0-D OFF during the await: no admission/record; the final start guard refuses a stale generation", async () => {
		const seam = buildComposeSeam(SESSION)
		seam.store.setGlobalLearnPreference(true)
		seam.store.consumePendingOverride(SESSION)
		const hold = seam.armHold()
		const pending = composeLearnAdmission(seam.base)
		await hold.started
		// The operator disables Learn while the original request is in flight.
		seam.store.setGlobalLearnPreference(false)
		hold.release()
		const composed = await pending
		expect(composed.admitted).toBe(false)
		expect(seam.registry.all()).toHaveLength(0)

		// Positive control: a completed admission revalidates TRUE at the
		// start guard, and an OFF after admission but before spawn makes the
		// guard REFUSE (stale generation cannot start).
		const seam2 = buildComposeSeam(SESSION)
		seam2.store.setGlobalLearnPreference(true)
		seam2.store.consumePendingOverride(SESSION)
		const admitted = await composeLearnAdmission(seam2.base)
		expect(admitted.admitted).toBe(true)
		expect(admitted.admissionRevalidation?.()).toBe(true)
		seam2.store.setGlobalLearnPreference(false)
		expect(admitted.admissionRevalidation?.()).toBe(false)
	})

	it("P0-D mixed batch: eligible entry admitted, non-applicable entry refused — per-entry facts, no relabel", async () => {
		const seam = buildComposeSeam(SESSION)
		seam.store.setGlobalLearnPreference(true)
		seam.store.consumePendingOverride(SESSION)
		const eligible = await composeLearnAdmission({ ...seam.base, toolCallId: "tc-c1-w2-batch-1" })
		expect(eligible.admitted).toBe(true)
		expect(eligible.occurrence).toBeDefined()
		// Second entry of the SAME batch is NOT on the applicable route: a
		// hard-DENY shadow decision is never promoted to a Learn admission.
		const protectedEntry = await composeLearnAdmission({
			...seam.base,
			toolCallId: "tc-c1-w2-batch-2",
			shadow: { kind: "deny", source: "host_hard_deny", reason: "hard_deny", refusalClasses: ["hard-deny"] },
		})
		expect(protectedEntry.admitted).toBe(false)
		expect(protectedEntry.occurrence).toBeUndefined()
		// Only the eligible entry produced a record; the global preference is
		// NOT relabelled as per-entry state.
		expect(seam.registry.all()).toHaveLength(1)
		expect(seam.store.isGlobalLearnEnabled()).toBe(true)
	})
})
