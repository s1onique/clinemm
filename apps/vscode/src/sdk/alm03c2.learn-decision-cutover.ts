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

import {
	LEARN_AVOIDABLE_REFUSAL_CLASSES,
	type LearnAdmissionProvider,
	type LearnOccurrenceDraft,
	type LearnOccurrenceRecord,
} from "./alm01c1.learn-admission"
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
 * ACT-CLINEMM-ALM-03-C3 (W2b, FP03): exact equality of the shadow verdict the
 * host CAPTURED with the one a directive claims to carry. A substituted or
 * replayed response may keep the request id and the shape while changing the
 * shadow kind/source/reason/classes; only the captured verdict may be
 * admitted.
 */
function shadowVerdictsEqual(a: LearnShadowVerdict, b: LearnShadowVerdict): boolean {
	if (a.kind !== b.kind) return false
	if (a.source !== b.source) return false
	if (a.reason !== b.reason) return false
	if (a.refusalClasses.length !== b.refusalClasses.length) return false
	for (let i = 0; i < a.refusalClasses.length; i += 1) {
		if (a.refusalClasses[i] !== b.refusalClasses[i]) return false
	}
	return true
}

/**
 * ACT-CLINEMM-ALM-03-C3 (W2b, FP02): the shadow refusal classes describe WHY
 * the static authority analysis could not establish the exact subject. Only
 * the AVOIDABLE representation-level classes (the incumbent Learn set,
 * `LEARN_AVOIDABLE_REFUSAL_CLASSES`) mean "the request is fine, its
 * representation is opaque". Any other class — `path-authority-unbound`,
 * `indeterminate-unknown`, a mixed set, or an absent class list — is an
 * INDEPENDENTLY ESTABLISHED restriction: it is not something a mandatory
 * Seatbelt obligation, mode ALL or an operator selection can promote.
 */
function refusalClassesAreAvoidableOnly(classes: readonly string[]): boolean {
	if (classes.length === 0) return false
	for (const cls of classes) {
		if (!LEARN_AVOIDABLE_REFUSAL_CLASSES.has(cls)) return false
	}
	return true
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

	// --- FP01: the request's OWNER vs the authoritative bound owner ---------
	// The provider reads consent/binding for the host's CURRENT authoritative
	// owner session. A request that names another (stale, foreign, absent)
	// session must never borrow that selection: `ownerCurrent` is a host
	// comparison, never a literal.
	const requestSession = args.sessionId
	const requestOwnerWellFormed = typeof requestSession === "string" && requestSession.length > 0
	const readOwnerSession = (): string | undefined => {
		try {
			return args.provider.getLearnOwnerSessionId?.()
		} catch {
			return undefined
		}
	}
	const ownerSession = readOwnerSession()
	const ownerCurrent = requestOwnerWellFormed && ownerSession !== undefined && ownerSession === requestSession
	const ownerStillCurrent = (): boolean => {
		const now = readOwnerSession()
		return requestOwnerWellFormed && now !== undefined && now === requestSession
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
	// FP01/FP02: `currentGeneration`, `ownerCurrent` and `independentAuthority`
	// are HOST FACTS. No synthesis, no literal, no inference from host mode,
	// mandatory Seatbelt, preference or approval alone.
	//
	// The current generation is re-read from the AUTHORITATIVE state after the
	// awaits; when the token is no longer current (revoked / re-issued) the
	// observed current generation is whatever the host authoritative read
	// returns (or the captured one when the host has none), and
	// `consentCurrent` is false — the kernel's RevokedConsent gate then fires
	// on a real fact instead of a synthetic `occurrenceGeneration + 1`.
	const currentToken = args.provider.getLearnConsentToken()
	const occurrenceGeneration = tokenBeforeAwait?.generation ?? 0
	const currentGeneration = currentToken?.generation ?? occurrenceGeneration
	const consentCurrent = tokenValid && currentToken !== undefined && currentToken.generation === occurrenceGeneration

	// FP02: an independently enforceable boundary for THIS exact plan requires
	// (a) the incumbent mandatory-containment envelope (mode ALL + the
	// mandatory Seatbelt obligation) that the receiver will actually enforce,
	// (b) a positively established execution plan for the exact subject, and
	// (c) NO independently established restriction in the shadow refusal
	// classes. Mode and the Seatbelt flag alone are NOT authority.
	const shadowClasses = shadow.refusalClasses
	const avoidableClassesOnly = refusalClassesAreAvoidableOnly(shadowClasses)
	const enforceableEnvelope =
		args.hostMode === "all" &&
		args.hostMandatorySeatbelt === true &&
		args.hasExecutionPlan === true &&
		typeof args.subjectDigest === "string" &&
		args.subjectDigest.length > 0
	const independentAuthority = enforceableEnvelope && avoidableClassesOnly

	// FP05: retry truth from the incumbent occurrence registry — the same
	// unresolved purpose (owner session + exact subject + bound envelope)
	// already attempted once cannot reformulate again.
	const priorOccurrences = args.provider.getLearnPriorOccurrences?.() ?? []
	const attemptsForPurpose = priorOccurrences.filter(
		(record) =>
			record.sessionId === (args.sessionId ?? "") &&
			record.subjectDigest === args.subjectDigest &&
			record.envelopeDigest === (envelopeDigest ?? ""),
	).length
	const reformulationAttempted = attemptsForPurpose > 1

	const parserCategory = classifyLearnParserCategory(args.shadow.source)
	const reformulationEligible = parserCategory === "invalid" || avoidableClassesOnly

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
		consentCurrent,
		ownerCurrent,
		bindingReady,
		supportedRoute: envelope?.supportedRoute === true,
		backendAvailable: envelope?.backendAvailable === true,
		independentAuthority,
		reservationState,
		parserCategory,
		reformulationAttempted,
		reformulationEligible,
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

	// --- FP03: the Execute directive must be BOUND to this exact invocation --
	// A decision is admissible only when the response was produced by the
	// compiled kernel for THIS request (real directive, not a fail-closed
	// projection), names the SAME captured plan reference and carries the SAME
	// captured shadow verdict, is backed by a positively reserved record and by
	// an authorized capability digest the receiver can bind to.
	const refuseBound = (reason: string): ComposedLearnAdmissionViaElm => ({
		decision: { kind: "refuse", reason, shadow },
		provenance: composed.provenance,
		shadow,
		admitted: false,
		occurrence,
		envelopeDigest,
		reason,
	})
	const authorizedCapabilityDigest =
		envelope?.identity === undefined ? undefined : projectAuthorizedLearnEnvelope(envelope.identity).digest
	if (composed.provenance !== "elm_directive") return refuseBound("elm_response_not_directive")
	if (decision.kind === "execute") {
		if (decision.planRef !== args.subjectDigest) return refuseBound("plan_ref_mismatch")
		if (!shadowVerdictsEqual(decision.shadow, shadow)) return refuseBound("shadow_verdict_mismatch")
		if (occurrence === undefined) return refuseBound("evidence_not_reserved")
		if (authorizedCapabilityDigest === undefined) return refuseBound("authorized_capability_absent")
		if (!ownerCurrent) return refuseBound("stale_owner")
	}

	// --- execute: build the receiving/seam bindings (incumbent shape) --------
	const admissionRevalidation = (): boolean => {
		// FP01: the owner must still be the SAME request owner after every await
		// and immediately before spawn — a moved/foreign owner fails closed.
		if (!ownerStillCurrent()) return false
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
		return refuseBound("binding_lost_after_await")
	}

	return {
		decision,
		provenance: composed.provenance,
		shadow,
		admitted: true,
		occurrence,
		envelopeDigest,
		authorizedCapabilityDigest,
		admissionRevalidation,
		reason: "elm_execute",
	}
}
