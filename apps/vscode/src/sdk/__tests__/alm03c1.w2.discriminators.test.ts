/**
 * ACT-CLINEMM-ALM-03-C1-PRODUCTION-CUTOVER-ZERO-CARD-AND-EXECUTABLE-QUALIFICATION-01
 *
 * K01–K06 discriminators over the COMPILED Elm kernel through the production
 * private-namespace adapter path (`composeLearnDecisionViaElm`). No fake
 * provider: the real compiled asset
 * (apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js)
 * is loaded and invoked.
 *
 * Evidence class: compiled actual production kernel (no OS process spawned).
 *
 * K02 (P0) — a hard-floor ASK (`risk_hard_floor`) must be refused with zero
 *   start, independent of the optional caller prohibition flag.
 * K04 (P1) — an unrecognized classifier source must NEVER be projected to
 *   `structured`; the original shadow source is preserved verbatim.
 */
import * as path from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { classifyLearnParserCategory, composeLearnDecisionViaElm } from "../alm03.learn-decision"
import { resetLearnDecisionElmKernelForTests, setLearnDecisionElmProductionKernelPath } from "../learn-decision-authority-elm"

const OPAQUE_SOURCE = "host_mode_all_opaque_authority_indeterminate"
const ARGV_SOURCE = "host_mode_all_argv_projection_indeterminate"
const GLOB_CLASSES = ["path-authority-unbound", "cwd-composition-ineligible"]
const ASSET = path.join(process.cwd(), "elm/learn-decision-authority/vendor/learn-decision-authority.js")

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
	resetLearnDecisionElmKernelForTests()
	setLearnDecisionElmProductionKernelPath(ASSET)
})

describe("ALM-03-C1 K01–K06 discriminators (compiled Elm kernel)", () => {
	it("K01 opaque ordinary ASK with complete authority EXECUTES and preserves the shadow", async () => {
		const c = await composeLearnDecisionViaElm(base())
		expect(c.provenance).toBe("elm_directive")
		expect(c.decision.kind).toBe("execute")
		if (c.decision.kind === "execute") {
			expect(c.decision.planRef).toBe("plan:f07g")
			expect(c.decision.shadow.kind).toBe("ask")
			expect(c.decision.shadow.source).toBe(OPAQUE_SOURCE)
			expect(c.decision.shadow.refusalClasses).toEqual(GLOB_CLASSES)
		}
	})

	it("K02 hard-floor ASK (risk_hard_floor, no caller flag) is REFUSED (P0)", async () => {
		const category = classifyLearnParserCategory("risk_hard_floor")
		// A hard floor is never a structured subject.
		expect(category).not.toBe("structured")
		const c = await composeLearnDecisionViaElm(base({ shadowSource: "risk_hard_floor", parserCategory: category }))
		expect(c.provenance).toBe("elm_directive")
		expect(c.decision.kind).toBe("refuse")
		if (c.decision.kind === "refuse") {
			expect(c.decision.reason).toBe("explicit_prohibition")
		}
		// The original shadow source is preserved verbatim.
		expect(c.shadow.source).toBe("risk_hard_floor")
	})

	it("K03 hard-floor ASK with explicit caller prohibition is REFUSED the same way", async () => {
		const category = classifyLearnParserCategory("risk_hard_floor")
		const c = await composeLearnDecisionViaElm(
			base({ shadowSource: "risk_hard_floor", parserCategory: category, explicitProhibition: true }),
		)
		expect(c.decision.kind).toBe("refuse")
		if (c.decision.kind === "refuse") {
			expect(c.decision.reason).toBe("explicit_prohibition")
		}
	})

	it("K04 unrecognized classifier source is NOT invented as structured (P1) and keeps its source", async () => {
		const unknownSource = "risk_some_unknown_classifier"
		const category = classifyLearnParserCategory(unknownSource)
		expect(category).toBe("opaque")
		expect(category).not.toBe("structured")
		const c = await composeLearnDecisionViaElm(base({ shadowSource: unknownSource, parserCategory: category }))
		// With complete independently enforced authority, the opaque operation
		// may execute — but never because it was classified as trusted.
		expect(c.decision.kind).toBe("execute")
		expect(c.shadow.source).toBe(unknownSource)
		if (c.decision.kind === "execute") {
			expect(c.decision.shadow.source).toBe(unknownSource)
		}
	})

	it("classifyLearnParserCategory is a total projection (structured only when established)", () => {
		expect(classifyLearnParserCategory(undefined)).toBe("unavailable")
		expect(classifyLearnParserCategory("")).toBe("unavailable")
		expect(classifyLearnParserCategory("risk_parse_failed")).toBe("unavailable")
		expect(classifyLearnParserCategory("unknown_input")).toBe("invalid")
		expect(classifyLearnParserCategory("execution_plan_invalid")).toBe("invalid")
		expect(classifyLearnParserCategory("risk_v2_structured_promotion")).toBe("structured")
		expect(classifyLearnParserCategory(OPAQUE_SOURCE)).toBe("opaque")
		expect(classifyLearnParserCategory(ARGV_SOURCE)).toBe("opaque")
		// Any unrecognized non-empty source is opaque, never structured.
		expect(classifyLearnParserCategory("risk_some_unknown_classifier")).toBe("opaque")
	})

	it("K05 hard DENY is never promoted to ASK or execute under selected Learn", async () => {
		// Explicit host hard DENY (kind=deny) is conserved on the ordinary path.
		const deny = await composeLearnDecisionViaElm(base({ shadowKind: "deny", shadowSource: "host_hard_deny" }))
		expect(deny.decision.kind).toBe("ordinary")
		// An explicit hard-deny SOURCE that arrives as a shadow ASK is refused
		// hard_deny, never executed and never turned into an ASK decision.
		const denySourceAsk = await composeLearnDecisionViaElm(
			base({ shadowKind: "ask", shadowSource: "host_hard_deny", parserCategory: "opaque" }),
		)
		expect(denySourceAsk.decision.kind).toBe("refuse")
		if (denySourceAsk.decision.kind === "refuse") {
			expect(denySourceAsk.decision.reason).toBe("hard_deny")
		}
		// The closed decision vocabulary has no ask/pending constructor at all.
		expect(["execute", "refuse", "reformulate", "ordinary"]).toContain(deny.decision.kind)
	})

	it("K06 adjacent legitimate ASK with complete authority EXECUTES", async () => {
		const category = classifyLearnParserCategory(ARGV_SOURCE)
		expect(category).toBe("opaque")
		const c = await composeLearnDecisionViaElm(
			base({ shadowSource: ARGV_SOURCE, parserCategory: category, planRef: "plan:adjacent" }),
		)
		expect(c.decision.kind).toBe("execute")
		if (c.decision.kind === "execute") {
			expect(c.decision.planRef).toBe("plan:adjacent")
			expect(c.decision.shadow.source).toBe(ARGV_SOURCE)
		}
	})

	it("OFF control: Learn not selected conserves the ordinary path for an ASK", async () => {
		const off = await composeLearnDecisionViaElm(base({ learnSelected: false }))
		expect(off.decision.kind).toBe("ordinary")
	})

	it("floor is refused regardless of otherwise positive facts", async () => {
		const c = await composeLearnDecisionViaElm(
			base({
				shadowSource: "risk_hard_floor",
				parserCategory: "opaque",
				independentAuthority: true,
				reservationState: "reserved",
				bindingReady: true,
			}),
		)
		expect(c.decision.kind).toBe("refuse")
	})
})
