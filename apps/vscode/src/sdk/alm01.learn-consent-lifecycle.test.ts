/**
 * ACT-CLINEMM-ALM-01-SCOPED-APPROVAL-LEARNING-AND-SHADOW-EVIDENCE-01 (W1)
 *
 * Explicit operator-owned learning consent — lifecycle invariants.
 *
 * Provenance of every GREEN assertion below: the REAL operator-control
 * ingress (`setSessionAutoApprovalOverride` RPC handler) and the incumbent
 * host-owned store (`SessionAutoApprovalStore`). Nothing here binds consent
 * through a test-only path.
 *
 * What is proved:
 *   - the accepted vocabulary has one owner, so the RPC and store cannot drift;
 *   - default (Learn not selected) is unchanged: the store is inert;
 *   - an explicit active-task selection binds, is visible, and reverts;
 *   - consent is NEVER pre-armed and NEVER inherited by a new task;
 *   - a token is refused after revoke, revert-to-Enforce, task replacement,
 *     owner switch and ABA disable/re-enable (generation fence);
 *   - the ALL authority basis is byte-identical in Enforce and Learn, so the
 *     canonical shadow verdict for a subject is unchanged by selecting Learn.
 */

import { commandHostAuthorization, DEFAULT_COMMAND_HOST_ALLOW_RULES } from "@cline/core"
import type { AutoApprovalSettings } from "@shared/AutoApprovalSettings"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { SetSessionAutoApprovalOverrideRequest } from "@shared/proto/cline/state"
import { describe, expect, it, vi } from "vitest"
import { setSessionAutoApprovalOverride } from "@/core/controller/state/setSessionAutoApprovalOverride"
import {
	isAllAuthorityOverride,
	isLearnConsentSelected,
	isYoloSessionRequested,
	LEARN_OVERRIDE,
	type LearnConsentToken,
	parseSessionAutoApprovalOverride,
	resolveEffectiveAutoApproval,
	resolveEffectiveHostMode,
	resolveSessionHostAuthorization,
	SessionAutoApprovalStore,
} from "./session-auto-approval"

const MINIMAL_SETTINGS: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: {
		...DEFAULT_AUTO_APPROVAL_SETTINGS.actions,
		readFiles: false,
		editFiles: false,
		useBrowser: false,
		useMcp: true,
		executeSafeCommands: false,
		executeAllCommands: false,
	},
}

function makeController() {
	const forwards: string[] = []
	return {
		forwards,
		setSessionAutoApprovalOverride: vi.fn(async (override: string) => {
			forwards.push(override)
		}),
	}
}

describe("ALM-01 W1 — operator-control ingress (setSessionAutoApprovalOverride)", () => {
	it("accepts the explicit learning selection and forwards it verbatim", async () => {
		const controller = makeController()
		const request = SetSessionAutoApprovalOverrideRequest.create({ override: LEARN_OVERRIDE })
		await setSessionAutoApprovalOverride(controller as never, request)
		expect(controller.setSessionAutoApprovalOverride).toHaveBeenCalledWith(LEARN_OVERRIDE)
		expect(controller.forwards).toEqual([LEARN_OVERRIDE])
	})

	it("trims the learning selection before forwarding", async () => {
		const controller = makeController()
		const request = SetSessionAutoApprovalOverrideRequest.create({ override: "   all-learn  " })
		await setSessionAutoApprovalOverride(controller as never, request)
		expect(controller.forwards).toEqual([LEARN_OVERRIDE])
	})

	it("still forwards Enforce-on-ALL and off unchanged", async () => {
		const onAll = makeController()
		await setSessionAutoApprovalOverride(onAll as never, SetSessionAutoApprovalOverrideRequest.create({ override: "all" }))
		expect(onAll.forwards).toEqual(["all"])

		const off = makeController()
		await setSessionAutoApprovalOverride(off as never, SetSessionAutoApprovalOverrideRequest.create({ override: "none" }))
		expect(off.forwards).toEqual(["none"])
	})

	it("refuses an unknown value and degrades to off (never to a learning grant)", async () => {
		const controller = makeController()
		await setSessionAutoApprovalOverride(
			controller as never,
			SetSessionAutoApprovalOverrideRequest.create({ override: "all-learn-always" }),
		)
		expect(controller.forwards).toEqual(["none"])
	})
})

describe("ALM-01 W1 — the accepted vocabulary has exactly one owner", () => {
	it("parses only the three declared selections", () => {
		expect(parseSessionAutoApprovalOverride("none")).toBe("none")
		expect(parseSessionAutoApprovalOverride("all")).toBe("all")
		expect(parseSessionAutoApprovalOverride("all-learn")).toBe(LEARN_OVERRIDE)
		expect(parseSessionAutoApprovalOverride("  all-learn ")).toBe(LEARN_OVERRIDE)
	})

	it("rejects everything else, including look-alikes", () => {
		for (const bad of [undefined, "", "learn", "ALL", "all_learn", "all-learn-always", "yoloMode"]) {
			expect(parseSessionAutoApprovalOverride(bad)).toBeUndefined()
		}
	})

	it("separates the ALL authority basis from the learning selection", () => {
		expect(isAllAuthorityOverride("all")).toBe(true)
		expect(isAllAuthorityOverride(LEARN_OVERRIDE)).toBe(true)
		expect(isAllAuthorityOverride("none")).toBe(false)

		expect(isLearnConsentSelected("all")).toBe(false)
		expect(isLearnConsentSelected(LEARN_OVERRIDE)).toBe(true)
		expect(isLearnConsentSelected("none")).toBe(false)
	})
})

describe("ALM-01 W1 — store lifecycle (default, explicit selection, revert, revoke)", () => {
	it("default is unchanged: a fresh store grants nothing", () => {
		const store = new SessionAutoApprovalStore()
		expect(store.getOverride("task-1")).toBe("none")
		expect(store.getLearnConsentToken("task-1")).toBeUndefined()
		expect(store.isArmed()).toBe(false)
	})

	it("binds an explicit active-task selection and exposes it visibly", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-1", LEARN_OVERRIDE)

		expect(store.getOverride("task-1")).toBe(LEARN_OVERRIDE)
		expect(store.snapshot()).toEqual({ override: LEARN_OVERRIDE, sessionId: "task-1", armed: "none" })

		const token = store.getLearnConsentToken("task-1")
		expect(token).toBeDefined()
		expect(token?.sessionId).toBe("task-1")
		expect(token?.mode).toBe(LEARN_OVERRIDE)
		expect(store.isLearnConsentTokenValid(token)).toBe(true)
	})

	it("reverts to Enforce-on-ALL in one operator step and invalidates the token", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-1", LEARN_OVERRIDE)
		const token = store.getLearnConsentToken("task-1")

		store.setOverride("task-1", "all")

		expect(store.getOverride("task-1")).toBe("all")
		expect(isLearnConsentSelected(store.getOverride("task-1"))).toBe(false)
		expect(store.getLearnConsentToken("task-1")).toBeUndefined()
		expect(store.isLearnConsentTokenValid(token)).toBe(false)
	})

	it("revoking learning consent clears the bound authority", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-1", LEARN_OVERRIDE)
		const token = store.getLearnConsentToken("task-1")

		store.setOverride("task-1", "none")

		expect(store.getOverride("task-1")).toBe("none")
		expect(store.isLearnConsentTokenValid(token)).toBe(false)
		expect(store.snapshot()).toEqual({ override: "none", sessionId: undefined, armed: "none" })
	})

	it("task replacement (clearActiveOverride) destroys learning consent", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-1", LEARN_OVERRIDE)
		const token = store.getLearnConsentToken("task-1")

		store.clearActiveOverride()

		expect(store.getOverride("task-1")).toBe("none")
		expect(store.isLearnConsentTokenValid(token)).toBe(false)
		expect(store.getLearnConsentToken("task-1")).toBeUndefined()
	})

	it("a stale session id cannot read another task's consent", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-1", LEARN_OVERRIDE)
		const token = store.getLearnConsentToken("task-1")

		// A new task incarnation obtains a different session id.
		expect(store.getOverride("task-2")).toBe("none")
		expect(store.getLearnConsentToken("task-2")).toBeUndefined()
		// The old token still names task-1, which is no longer the live binding
		// once the store rebinds to the successor task.
		store.setOverride("task-2", "all")
		expect(store.isLearnConsentTokenValid(token)).toBe(false)
	})

	it("ABA (disable then re-enable) cannot revive the earlier decision", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-1", LEARN_OVERRIDE)
		const before: LearnConsentToken | undefined = store.getLearnConsentToken("task-1")
		expect(store.isLearnConsentTokenValid(before)).toBe(true)

		store.setOverride("task-1", "none")
		store.setOverride("task-1", LEARN_OVERRIDE)

		// The selection is active again, but the pre-loss decision is stale: a
		// decision composed under the old generation must not admit.
		expect(store.getOverride("task-1")).toBe(LEARN_OVERRIDE)
		expect(store.isLearnConsentTokenValid(before)).toBe(false)

		const fresh = store.getLearnConsentToken("task-1")
		expect(fresh).toBeDefined()
		expect(fresh?.generation).not.toBe(before?.generation)
		expect(store.isLearnConsentTokenValid(fresh)).toBe(true)
	})

	it("a context/grant change is observed as an advanced bound-authority generation", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-1", LEARN_OVERRIDE)
		const before = store.getLearnConsentToken("task-1")
		expect(before).toBeDefined()

		// Re-binding the same selection (the operator re-applies after a grant
		// or context change) is an effective write and advances the fence.
		store.setOverride("task-1", LEARN_OVERRIDE)

		expect(store.isLearnConsentTokenValid(before)).toBe(false)
		expect(store.isLearnConsentTokenValid(store.getLearnConsentToken("task-1"))).toBe(true)
	})
})

describe("ALM-01 W1 — learning consent is never pre-armed and never inherited", () => {
	it("refuses to arm learning consent for a task that does not exist yet", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride(undefined, LEARN_OVERRIDE)

		expect(store.isArmed()).toBe(false)
		expect(store.peekArmed()).toBe("none")
		expect(store.snapshot()).toEqual({ override: "none", sessionId: undefined, armed: "none" })

		// Consuming the (absent) arm on the next task grants nothing.
		expect(store.consumePendingOverride("task-next")).toBe(false)
		expect(store.getOverride("task-next")).toBe("none")
	})

	it("a model-shaped/untrusted attempt to bind Learn without a live task is inert", () => {
		const store = new SessionAutoApprovalStore()
		// No session id is the shape an out-of-band caller would produce.
		store.setOverride(undefined, LEARN_OVERRIDE)
		store.setOverride("", LEARN_OVERRIDE)

		expect(store.getOverride(undefined)).toBe("none")
		expect(store.isArmed()).toBe(false)
	})

	it("the incumbent ALL pre-arm still works and never carries learning consent", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride(undefined, "all")
		expect(store.isArmed()).toBe(true)

		expect(store.consumePendingOverride("task-next")).toBe(true)
		expect(store.getOverride("task-next")).toBe("all")
		expect(isLearnConsentSelected(store.getOverride("task-next"))).toBe(false)
		expect(store.getLearnConsentToken("task-next")).toBeUndefined()
	})

	it("a pre-armed ALL survives cancellation of the current task (incumbent semantics)", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-1", LEARN_OVERRIDE)
		store.setOverride(undefined, "all")

		store.clearActiveOverride()

		expect(store.getOverride("task-1")).toBe("none")
		expect(store.peekArmed()).toBe("all")
		expect(store.isArmed()).toBe(true)
	})
})

describe("ALM-01 W1 — the ALL authority basis is identical in Enforce and Learn", () => {
	const base = () =>
		commandHostAuthorization({
			mode: "manual",
			explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES,
		})

	it("resolveSessionHostAuthorization produces the same authorization", () => {
		const enforce = resolveSessionHostAuthorization(base(), "all")
		const learn = resolveSessionHostAuthorization(base(), LEARN_OVERRIDE)

		expect(enforce).toBeDefined()
		expect(learn).toBeDefined()
		expect(learn).toEqual(enforce)
		expect(learn?.mode).toBe("all")

		// Deny rules stay structural in both arms.
		const denying = commandHostAuthorization({ mode: "manual", explicitDenyRules: [{ pattern: "rm" } as never] })
		expect(resolveSessionHostAuthorization(denying, LEARN_OVERRIDE)?.explicitDenyRules).toHaveLength(1)
	})

	it("resolveEffectiveAutoApproval projects identically (no non-command widening)", () => {
		const enforce = resolveEffectiveAutoApproval(MINIMAL_SETTINGS, "all")
		const learn = resolveEffectiveAutoApproval(MINIMAL_SETTINGS, LEARN_OVERRIDE)

		expect(learn).toEqual(enforce)
		// Learn adds no category of its own: the legacy/external fields stay
		// exactly as the persisted settings left them.
		expect(learn.actions.readFilesExternally).toBe(MINIMAL_SETTINGS.actions.readFilesExternally)
		expect(learn.actions.editFilesExternally).toBe(MINIMAL_SETTINGS.actions.editFilesExternally)
	})

	it("resolveEffectiveHostMode and completion-authority derivation are unchanged", () => {
		expect(resolveEffectiveHostMode(MINIMAL_SETTINGS, LEARN_OVERRIDE)).toBe("all")
		expect(resolveEffectiveHostMode(MINIMAL_SETTINGS, LEARN_OVERRIDE)).toBe(resolveEffectiveHostMode(MINIMAL_SETTINGS, "all"))
		expect(isYoloSessionRequested(MINIMAL_SETTINGS, LEARN_OVERRIDE)).toBe(isYoloSessionRequested(MINIMAL_SETTINGS, "all"))
	})
})
