/**
 * ACT-CLINEMM-ALM-03-TOTAL-ELM-LEARN-DECISION-KERNEL-AND-ZERO-APPROVAL-EXECUTION-01
 *
 * The AUTHORITATIVE Learn decision boundary. The compiled Elm kernel owns the
 * effective Learn decision; this module only gathers host-owned facts, invokes
 * the kernel, revalidates identity/authority, and projects the closed decision
 * onto the host plan.
 *
 * There is NO Ask branch: a selected Learn occurrence is either executed
 * against an independently established enforceable plan, refused with a typed
 * reason, or bounded-reformulated. Nothing here can publish an approval card.
 */
import {
	invokeLearnDecision,
	type LearnDecisionValue,
	type LearnParserCategory,
	type LearnShadowKind,
	type LearnShadowVerdict,
	projectLearnDecisionAudit,
} from "./learn-decision-authority-elm"

export interface LearnDecisionComposeInput {
	readonly learnSelected: boolean
	readonly shadowKind: string | undefined
	readonly shadowSource: string | undefined
	readonly shadowReason: string | undefined
	readonly shadowRefusalClasses: readonly string[] | undefined
	readonly planRef: string
	readonly hasExecutionPlan: boolean
	readonly occurrenceGeneration: number
	readonly currentGeneration: number
	readonly consentCurrent: boolean
	readonly ownerCurrent: boolean
	readonly bindingReady: boolean
	readonly supportedRoute: boolean
	readonly backendAvailable: boolean
	readonly independentAuthority: boolean
	readonly reservationState: "reserved" | "failed" | "absent"
	readonly parserCategory: LearnParserCategory
	readonly reformulationAttempted: boolean
	readonly reformulationEligible: boolean
	readonly explicitProhibition?: boolean
}

export interface LearnDecisionComposition {
	readonly decision: LearnDecisionValue
	readonly provenance: string
	readonly shadow: LearnShadowVerdict
}

function mapShadowKind(kind: string | undefined): LearnShadowKind {
	if (kind === "allow") return "allow"
	if (kind === "deny") return "deny"
	return "ask"
}

/**
 * The ONLY host classifier/parser source that POSITIVELY establishes a valid
 * structured subject. `risk_v2_structured_promotion` is emitted only when the
 * host-owned structured classifier produced a structurally-complete AST and
 * confirmed every reachable branch. A source string alone is NOT proof of exact
 * parsing, so no other source is treated as structured.
 */
const LEARN_STRUCTURED_SOURCES: ReadonlySet<string> = new Set(["risk_v2_structured_promotion"])

/** Sources that mean the operation itself was rejected as malformed input. */
const LEARN_INVALID_SOURCES: ReadonlySet<string> = new Set(["unknown_input", "execution_plan_invalid", "model_escalation"])

/** Sources that mean the parser/evidence was missing or failed (not that the
 * operation is malformed). */
const LEARN_UNAVAILABLE_SOURCES: ReadonlySet<string> = new Set(["risk_parse_failed"])

/**
 * TOTAL projection of the host parser/classifier provenance into the closed
 * boundary vocabulary. This is exhaustive and never invents `structured` from
 * an unrecognized source:
 *   - `unavailable` — missing/empty source, or a failed-parser source;
 *   - `invalid`     — the operation was rejected as malformed input;
 *   - `structured`  — a positively established valid structured subject ONLY;
 *   - `opaque`      — a well-formed supported operation whose static analysis
 *                     is unknown/indeterminate (including every unrecognized
 *                     non-empty source and the two discretionary opaque
 *                     sources).
 *
 * The original shadow source string is always preserved verbatim on the shadow
 * verdict; this projection only chooses the analysis category.
 */
export function classifyLearnParserCategory(source: string | undefined): LearnParserCategory {
	if (source === undefined || source.length === 0) return "unavailable"
	if (LEARN_UNAVAILABLE_SOURCES.has(source)) return "unavailable"
	if (LEARN_INVALID_SOURCES.has(source)) return "invalid"
	if (LEARN_STRUCTURED_SOURCES.has(source)) return "structured"
	return "opaque"
}

/**
 * Host-protection sources that are a HARD FLOOR: an ASK whose static authority
 * is never Learn-admitted regardless of otherwise positive facts. Mirrors the
 * incumbent selector (`alm01c1.learn-admission.ts` `risk_hard_floor` →
 * protected `r5_hard_floor`).
 */
const LEARN_HARD_FLOOR_SOURCES: ReadonlySet<string> = new Set(["risk_hard_floor"])

/** Sources that are an EXPLICIT HOST DENY (not merely an ask). */
const LEARN_EXPLICIT_DENY_SOURCES: ReadonlySet<string> = new Set(["host_hard_deny"])

export interface LearnProtectionDerivation {
	readonly hardDeny: boolean
	readonly explicitProhibition: boolean
}

/**
 * Derive the hard-DENY and prohibition/hard-floor facts from the REAL
 * host-owned shadow verdict taxonomy. This is independent of any optional
 * caller flag: a hard-floor source is a prohibition even when the caller omits
 * the flag, and an explicit deny source is a hard deny regardless of the
 * shadow kind. The caller flag can only STRENGTHEN (it can never weaken a
 * host-derived protection).
 */
export function deriveLearnProtection(
	shadowKind: LearnShadowKind,
	shadowSource: string,
	callerExplicitProhibition: boolean,
): LearnProtectionDerivation {
	const hardFloor = LEARN_HARD_FLOOR_SOURCES.has(shadowSource)
	const explicitDenySource = LEARN_EXPLICIT_DENY_SOURCES.has(shadowSource)
	return {
		hardDeny: shadowKind === "deny" || explicitDenySource,
		explicitProhibition: hardFloor || callerExplicitProhibition,
	}
}

export async function composeLearnDecisionViaElm(input: LearnDecisionComposeInput): Promise<LearnDecisionComposition> {
	const shadow: LearnShadowVerdict = {
		kind: mapShadowKind(input.shadowKind),
		source: input.shadowSource ?? "",
		reason: input.shadowReason ?? "",
		refusalClasses: [...(input.shadowRefusalClasses ?? [])],
	}
	const protection = deriveLearnProtection(shadow.kind, shadow.source, input.explicitProhibition === true)
	const audit = await invokeLearnDecision({
		learnSelected: input.learnSelected,
		bindingReady: input.bindingReady,
		ownerCurrent: input.ownerCurrent,
		consentCurrent: input.consentCurrent,
		occurrenceGeneration: input.occurrenceGeneration,
		currentGeneration: input.currentGeneration,
		planValid: input.hasExecutionPlan,
		planRef: input.planRef,
		hardDeny: protection.hardDeny,
		explicitProhibition: protection.explicitProhibition,
		supportedRoute: input.supportedRoute,
		backendAvailable: input.backendAvailable,
		independentAuthority: input.independentAuthority,
		parserCategory: input.parserCategory,
		shadow,
		reservationState: input.reservationState,
		reformulationAttempted: input.reformulationAttempted,
		reformulationEligible: input.reformulationEligible,
	})
	const projected = projectLearnDecisionAudit(audit)
	return { decision: projected.decision, provenance: projected.provenance, shadow }
}
