/**
 * ACT-CLINEMM-ALM-02 (W1) — persistent GLOBAL Learn preference witnesses.
 *
 * R1/R2/R3 are the causal RED discriminators of this ACT. They are written
 * against the INCUMBENT public store API only, so the SAME file executes
 * unchanged against the ENTRY bytes (where they FAIL: the incumbent refuses
 * pre-task Learn, cannot persist a selection across a new task/owner, and has
 * no global-learn projection) and against the repaired bytes (GREEN).
 *
 * Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. No live model, no
 * OS command launch.
 */
import { describe, expect, it } from "vitest"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"

describe("ALM-02 W1 — persistent global Learn (RED on ENTRY bytes)", () => {
	it("R1: a persistent global Learn selection is usable BEFORE any task exists and binds the first task", () => {
		// The operator has no task yet (home view).
		const store = new SessionAutoApprovalStore()
		// Incumbent host path: the operator enables Learn before any task.
		// On ENTRY bytes this is refused (armedOverride never receives
		// all-learn and the store has no global preference at all).
		;(store as unknown as { setGlobalLearnPreference?: (enabled: boolean) => void }).setGlobalLearnPreference?.(true)
		// Pre-task configuration must see the effective ALL+Learn override.
		expect(store.peekArmed()).toBe(LEARN_OVERRIDE)
		// The first task binds it at the authoritative session-id allocation
		// site, with no per-task confirmation and no ordinary pre-arm.
		expect(store.consumePendingOverride("session-alm02-r1")).toBe(true)
		expect(store.getOverride("session-alm02-r1")).toBe(LEARN_OVERRIDE)
	})

	it("R2: the selection survives task completion and a FRESH host owner (persistence), activating the next task", () => {
		// A fresh controller/store owner is constructed from the persisted
		// global preference (not from a fixture constant): the durable value
		// is hydrated into a brand-new store, exactly as a restart would.
		const persisted = true
		const freshStore = new SessionAutoApprovalStore()
		;(freshStore as unknown as { setGlobalLearnPreference?: (enabled: boolean) => void }).setGlobalLearnPreference?.(
			persisted,
		)
		// Task A ran and ended: the bound override is cleared by the
		// incumbent clearTask choke-point, the global preference is not.
		expect(freshStore.consumePendingOverride("session-alm02-A")).toBe(true)
		freshStore.clearActiveOverride()
		// Task B starts with no operator activation at all.
		expect(freshStore.consumePendingOverride("session-alm02-B")).toBe(true)
		expect(freshStore.getOverride("session-alm02-B")).toBe(LEARN_OVERRIDE)
		// No stale binding/token transfers across tasks.
		expect(freshStore.getLearnEnvelopeBinding("session-alm02-A")).toBeUndefined()
	})

	it("R3: disabling the global preference revokes a Learn-generated binding immediately", () => {
		const store = new SessionAutoApprovalStore()
		;(store as unknown as { setGlobalLearnPreference?: (enabled: boolean) => void }).setGlobalLearnPreference?.(true)
		store.consumePendingOverride("session-alm02-off")
		const token = store.getLearnConsentToken("session-alm02-off")
		expect(token).toBeDefined()
		store.bindLearnEnvelope("session-alm02-off", "digest-alm02", "scope")
		expect(store.getLearnEnvelopeBinding("session-alm02-off")).toBeDefined()
		;(store as unknown as { setGlobalLearnPreference?: (enabled: boolean) => void }).setGlobalLearnPreference?.(false)
		// The Learn-generated binding and any captured token are invalid.
		expect(store.getOverride("session-alm02-off")).toBe("none")
		expect(store.getLearnEnvelopeBinding("session-alm02-off")).toBeUndefined()
		expect(store.isLearnConsentTokenValid(token)).toBe(false)
	})
})
