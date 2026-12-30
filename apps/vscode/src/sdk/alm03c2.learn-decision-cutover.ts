/**
 * ACT-CLINEMM-ALM-03-C2-PRODUCTION-CUTOVER-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 *
 * W2b — production cutover composer. This replaces the incumbent TS selector
 * (`selectLearnAdmission`) as the EFFECTIVE selected-Learn decision authority
 * at the `SdkController` seam with the compiled Elm kernel
 * (`composeLearnDecisionViaElm`).
 *
 * Division of responsibility (frozen):
 *   - TS gathers host-owned, validated facts (consent token, envelope binding,
 *     effective-envelope resolution, subject/plan, reservation) — reusing the
 *     INCUMBENT lifecycle unchanged;
 *   - The compiled Elm kernel ALONE owns the effective Learn disposition
 *     (execute / refuse / reformulate / ordinary);
 *   - TS projects the directive and revalidates identity/authority.
 *
 * There is NO Ask branch and NO TS selector here that can authorise, or
 * delegate to an approval card. Any non-execute directive is a typed
 * NON-INTERACTIVE refusal (or a bounded reformulation); it can never become an
 * approval request.
 */

import type { LearnAdmissionProvider, LearnOccurrenceDraft, LearnOccurrenceRecord } from "./alm01c1.learn-admission"
import { projectAuthorizedLearnEnvelope } from "./alm01c2.learn-receiving"
import { classifyLearnParserCategory, composeLearnDecisionViaElm } from "./alm03.learn-decision"
import type { LearnDecisionValue, LearnShadowVerdict } from "./learn-decision-authority-elm"

export interface ComposeLearnAdmissionViaElmArgs {
	readonly provider: LearnAdmissionProvider
	readonly shadow: {
		readonly kind?: string
		readonly source?: string
		readonly reason?: string
		readonly refusalClasses?: readonly string[]
	}
	readonly hostMode: string | undefined
	readonly hostMandatorySeatbelt: boolean | undefined
	readonly hasExecutionPlan: boolean
	readonly sessionId: string | undefined
	readonly toolCallId: string | undefined
	readonly subjectDigest: string
	/** Host-owned fact: the persistent global Learn selection applies to this session. */
	readonly learnSelected: boolean
}

export interface ComposedLearnAdmissionViaElm {
	/** The Elm-owned effective decision (authoritative). */
	readonly decision: LearnDecisionValue
	readonly provenance: string
	readonly shadow: LearnShadowVerdict
	/** True ONLY when the Elm directive is `execute`. */
	readonly admitted: boolean
	readonly occurrence?: LearnOccurrenceRecord
	readonly envelopeDigest?: string
	readonly authorizedCapabilityDigest?: string
	/** Synchronous revalidation the receiver composes with owner/epoch. */
	readonly admissionRevalidation?: () => boolean
	/** Typed non-interactive reason for any non-execute disposition. */
	readonly reason: string
}

function mapShadowKind(kind: string | undefined): LearnShadowVerdict["kind"] {
	if (kind === "allow") return "allow"
	if (kind === "deny") return "deny"
	return "ask"
}

/**
 * Compose the effective Learn disposition at the FINAL host decision boundary,
 * over the ALREADY-COMPUTED ordinary (shadow) verdict. The ordinary classifier
 * is NOT re-run and its verdict is NOT rewritten.
 *
 * Order (matching the ACT):
 *   1. await the current global binding (incumbent bridge, no operator ritual);
 *   2. capture the consent token, resolve the effective envelope, re-read the
 *      binding — all BEFORE any reservation / kernel invocation;
 *   3. RESERVE the learning record BEFORE any suppression (reservation state is
 *      a kernel fact);
 *   4. invoke the compiled Elm kernel with the validated facts;
 *   5. project the directive and (for `execute`) build the revalidation closure.
 */
export async function composeLearnAdmissionViaElm(args: ComposeLearnAdmissionViaElmArgs): Promise<ComposedLearnAdmissionViaElm> {
	const shadow: LearnShadowVerdict = {
		kind: mapShadowKind(args.shadow.kind),
		source: args.shadow.source ?? "",
		reason: args.shadow.reason ?? "",
		refusalClasses: [...(args.shadow.refusalClasses ?? [])],
	}

	// --- incumbent bridge: resolve the current global binding (no ritual) ---
	if (args.provider.ensureCurrentLearnBinding !== undefined) {
		try {
			await args.provider.ensureCurrentLearnBinding()
		} catch {
			// Fail closed: a resolution/probe failure leaves the facts as-is;
			// the kernel then sees an unbound/stale identity and refuses.
		}
	}
	const tokenBeforeAwait = args.provider.getLearnConsentToken()
	const envelope = await args.provider.resolveEffectiveEnvelope()
	const tokenValid = args.provider.isLearnConsentTokenValid(tokenBeforeAwait)
	const binding = args.provider.getLearnEnvelopeBinding()
	const envelopeDigest = envelope?.identity?.digest
	const envelopeMatches =
		binding !== undefined &&
		envelopeDigest !== undefined &&
		binding.envelopeDigest === envelopeDigest &&
		tokenBeforeAwait !== undefined &&
		binding.generation === tokenBeforeAwait.generation
	const bindingReady = binding !== undefined && envelopeMatches

	// --- reserve the learning record BEFORE any suppression ------------------
	let reservationState: "reserved" | "failed" | "absent" = "absent"
	let occurrence: LearnOccurrenceRecord | undefined
	const draft: LearnOccurrenceDraft = {
		sessionId: args.sessionId ?? "",
		toolCallId: args.toolCallId ?? "",
		subjectDigest: args.subjectDigest,
		envelopeDigest: envelopeDigest ?? "",
		shadowKind: shadow.kind,
		shadowSource: shadow.source,
		shadowReason: shadow.reason,
		refusalClasses: [...shadow.refusalClasses],
		disposition: "learn_admitted",
		reason: "elm_pending",
		admitted: false,
	}
	try {
		occurrence = args.provider.reserveOccurrence(draft)
	} catch {
		occurrence = undefined
	}
	if (occurrence !== undefined) {
		reservationState = "reserved"
	} else if (envelopeDigest !== undefined) {
		reservationState = "failed"
	}

	// --- invoke the compiled Elm kernel (authoritative disposition) ----------
	// `occurrenceGeneration` is the generation captured on the token; when the
	// token is no longer current we report a drifted `currentGeneration` so the
	// kernel's RevokedConsent gate fires on a real, host-derived fact.
	const occurrenceGeneration = tokenBeforeAwait?.generation ?? 0
	const currentGeneration = tokenValid ? occurrenceGeneration : occurrenceGeneration + 1

	const independentAuthority = args.hostMode === "all" && args.hostMandatorySeatbelt === true

	const composed = await composeLearnDecisionViaElm({
		learnSelected: args.learnSelected,
		shadowKind: args.shadow.kind,
		shadowSource: args.shadow.source,
		shadowReason: args.shadow.reason,
		shadowRefusalClasses: args.shadow.refusalClasses,
		planRef: args.subjectDigest,
		hasExecutionPlan: args.hasExecutionPlan,
		occurrenceGeneration,
		currentGeneration,
		consentCurrent: tokenValid,
		ownerCurrent: true,
		bindingReady,
		supportedRoute: envelope?.supportedRoute === true,
		backendAvailable: envelope?.backendAvailable === true,
		independentAuthority,
		reservationState,
		parserCategory: classifyLearnParserCategory(args.shadow.source),
		reformulationAttempted: false,
		reformulationEligible: true,
	})

	const decision = composed.decision

	if (decision.kind !== "execute") {
		// Any non-execute directive is a typed NON-INTERACTIVE disposition.
		const reason =
			decision.kind === "refuse"
				? decision.reason
				: decision.kind === "reformulate"
					? decision.message
					: // `ordinary` must never arise for a selected-Learn ASK (kernel
						// precedence P1/P2); fail closed if it somehow does.
						"learn_decision_unexpected_ordinary"
		return {
			decision,
			provenance: composed.provenance,
			shadow,
			admitted: false,
			occurrence,
			envelopeDigest,
			reason,
		}
	}

	// --- execute: build the receiving/seam bindings (incumbent shape) --------
	const admissionRevalidation = (): boolean => {
		const current = args.provider.getLearnConsentToken()
		if (!args.provider.isLearnConsentTokenValid(current)) return false
		if (!current || current.generation !== occurrenceGeneration) return false
		const currentBinding = args.provider.getLearnEnvelopeBinding()
		return (
			currentBinding !== undefined &&
			currentBinding.envelopeDigest === envelopeDigest &&
			currentBinding.generation === occurrenceGeneration
		)
	}
	if (!admissionRevalidation()) {
		return {
			decision: { kind: "refuse", reason: "binding_lost_after_await", shadow },
			provenance: composed.provenance,
			shadow,
			admitted: false,
			occurrence,
			envelopeDigest,
			reason: "binding_lost_after_await",
		}
	}

	return {
		decision,
		provenance: composed.provenance,
		shadow,
		admitted: true,
		occurrence,
		envelopeDigest,
		authorizedCapabilityDigest:
			envelope?.identity === undefined ? undefined : projectAuthorizedLearnEnvelope(envelope.identity).digest,
		admissionRevalidation,
		reason: "elm_execute",
	}
}
