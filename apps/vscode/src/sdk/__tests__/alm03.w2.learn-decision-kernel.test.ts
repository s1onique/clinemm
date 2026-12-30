/**
 * ACT-CLINEMM-ALM-03-TOTAL-ELM-LEARN-DECISION-KERNEL-AND-ZERO-APPROVAL-EXECUTION-01
 *
 * Focused ACT-owned witness over the COMPILED Elm kernel through the production
 * private-namespace adapter path. No fake provider: the real compiled asset
 * (apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js)
 * is loaded and invoked.
 *
 * Evidence class: compiled actual production kernel (no OS process spawned).
 */
import * as path from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { composeLearnDecisionViaElm } from "../alm03.learn-decision"
import { resetLearnDecisionElmKernelForTests, setLearnDecisionElmProductionKernelPath } from "../learn-decision-authority-elm"

const OPAQUE_SOURCE = "host_mode_all_opaque_authority_indeterminate"
const GLOB_CLASSES = ["path-authority-unbound", "cwd-composition-ineligible"]

function base(over: Record<string, unknown> = {}) {
	return {
		learnSelected: true,
		shadowKind: "ask",
		shadowSource: OPAQUE_SOURCE,
		shadowReason: "indeterminate",
		shadowRefusalClasses: GLOB_CLASSES,
		planRef: "plan:f07g",
		hasExecutionPlan: true,
		occurrenceGeneration: 2,
		currentGeneration: 2,
		consentCurrent: true,
		ownerCurrent: true,
		bindingReady: true,
		supportedRoute: true,
		backendAvailable: true,
		independentAuthority: true,
		reservationState: "reserved" as const,
		parserCategory: "opaque" as const,
		reformulationAttempted: false,
		reformulationEligible: true,
		...over,
	}
}

beforeAll(() => {
	setLearnDecisionElmProductionKernelPath(
		path.join(process.cwd(), "elm/learn-decision-authority/vendor/learn-decision-authority.js"),
	)
	resetLearnDecisionElmKernelForTests()
	setLearnDecisionElmProductionKernelPath(
		path.join(process.cwd(), "elm/learn-decision-authority/vendor/learn-decision-authority.js"),
	)
})

describe("ALM-03 total Elm Learn decision kernel (compiled asset)", () => {
	it("F07g opaque shadow ASK with independently held authority EXECUTES (baseline card RED becomes GREEN)", async () => {
		const c = await composeLearnDecisionViaElm(base())
		expect(c.provenance).toBe("elm_directive")
		expect(c.decision.kind).toBe("execute")
		if (c.decision.kind === "execute") {
			expect(c.decision.planRef).toBe("plan:f07g")
			// shadow verdict is preserved verbatim, never rewritten to allow
			expect(c.decision.shadow.kind).toBe("ask")
			expect(c.decision.shadow.source).toBe(OPAQUE_SOURCE)
			expect(c.decision.shadow.refusalClasses).toEqual(GLOB_CLASSES)
		}
	})

	it("no independently established authority is a non-interactive refusal/reformulation, never an ask", async () => {
		const c = await composeLearnDecisionViaElm(base({ independentAuthority: false }))
		expect(["reformulate", "refuse"]).toContain(c.decision.kind)
		if (c.decision.kind === "refuse") expect(c.decision.reason).toBe("authority_not_established")
	})

	it("bounded reformulation: one attempt then terminal refusal", async () => {
		const first = await composeLearnDecisionViaElm(base({ independentAuthority: false, reformulationAttempted: false }))
		expect(first.decision.kind).toBe("reformulate")
		const second = await composeLearnDecisionViaElm(base({ independentAuthority: false, reformulationAttempted: true }))
		expect(second.decision.kind).toBe("refuse")
		if (second.decision.kind === "refuse") expect(second.decision.reason).toBe("authority_not_established")
	})

	it("hard DENY and Learn OFF are conserved (Ordinary)", async () => {
		const deny = await composeLearnDecisionViaElm(base({ shadowKind: "deny" }))
		expect(deny.decision.kind).toBe("ordinary")
		const allow = await composeLearnDecisionViaElm(base({ shadowKind: "allow" }))
		expect(allow.decision.kind).toBe("ordinary")
		const off = await composeLearnDecisionViaElm(base({ learnSelected: false }))
		expect(off.decision.kind).toBe("ordinary")
	})

	it("reservation failure refuses and never executes unrecorded", async () => {
		const c = await composeLearnDecisionViaElm(base({ reservationState: "failed" }))
		expect(c.decision.kind).toBe("refuse")
		if (c.decision.kind === "refuse") expect(c.decision.reason).toBe("evidence_not_reserved")
	})

	it("stale owner / revoked consent / generation drift refuse", async () => {
		const stale = await composeLearnDecisionViaElm(base({ ownerCurrent: false }))
		expect(stale.decision.kind).toBe("refuse")
		if (stale.decision.kind === "refuse") expect(stale.decision.reason).toBe("stale_owner")
		const revoked = await composeLearnDecisionViaElm(base({ consentCurrent: false }))
		expect(revoked.decision.kind).toBe("refuse")
		if (revoked.decision.kind === "refuse") expect(revoked.decision.reason).toBe("revoked_consent")
		const drift = await composeLearnDecisionViaElm(base({ occurrenceGeneration: 2, currentGeneration: 3 }))
		expect(drift.decision.kind).toBe("refuse")
		if (drift.decision.kind === "refuse") expect(drift.decision.reason).toBe("revoked_consent")
	})

	it("invalid request is a typed refusal/reformulation, never executed", async () => {
		const c = await composeLearnDecisionViaElm(base({ parserCategory: "invalid" }))
		expect(["reformulate", "refuse"]).toContain(c.decision.kind)
	})

	it("unavailable kernel asset fails closed to a typed refuse (no ask)", async () => {
		resetLearnDecisionElmKernelForTests()
		setLearnDecisionElmProductionKernelPath("/nonexistent/learn-decision-authority.js")
		const c = await composeLearnDecisionViaElm(base())
		expect(c.provenance).toBe("elm_kernel_offline")
		expect(c.decision.kind).toBe("refuse")
		if (c.decision.kind === "refuse") expect(c.decision.reason).toBe("kernel_unavailable")
		// restore the real production asset
		resetLearnDecisionElmKernelForTests()
		setLearnDecisionElmProductionKernelPath(
			path.join(process.cwd(), "elm/learn-decision-authority/vendor/learn-decision-authority.js"),
		)
		const restored = await composeLearnDecisionViaElm(base())
		expect(restored.decision.kind).toBe("execute")
	})
})
