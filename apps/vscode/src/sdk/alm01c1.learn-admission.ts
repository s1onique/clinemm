/**
 * ACT-CLINEMM-ALM-01-C1 (W2) — capability-bound Learn admission.
 *
 * This module is the SINGLE owner of the Learn disposition:
 *
 *   - the effective-envelope identity (a narrow immutable projection over the
 *     INCUMBENT capability resolution `buildExperimentalReconCapability`,
 *     never a second capability system and never a new resource grant);
 *   - the normative selector (pure: protections are evaluated BEFORE any
 *     intervention; an explicit restriction is never relabelled opacity);
 *   - the bounded host-owned occurrence registry that RESERVES the learning
 *     record BEFORE any suppression (reservation unavailable ⇒ no
 *     intervention).
 *
 * It adds NO execution authority of its own: the admitted execution still
 * travels the ordinary receiving route (`SdkInteractionCoordinator` → the
 * host approval callback → registered `run_commands` → `CommandJobManager`),
 * which still enforces the existing Seatbelt profile.
 *
 * Evidence class of the source: production. OS enforcement is NOT claimed.
 */
import { createHash } from "node:crypto"
import { projectAuthorizedLearnEnvelope } from "./alm01c2.learn-receiving"
import { buildExperimentalReconCapability } from "./sandbox-policy"
import type { LearnConsentToken, LearnEnvelopeBinding } from "./session-auto-approval"

/** The only two genuinely DISCRETIONARY classifier classes under mode ALL. */
export const LEARN_DISCRETIONARY_OPAQUE_SOURCE = "host_mode_all_opaque_authority_indeterminate"
export const LEARN_DISCRETIONARY_ARGV_SOURCE = "host_mode_all_argv_projection_indeterminate"

/**
 * Refusal classes that describe an AVOIDABLE representation/projection
 * opacity (frozen mirror of the incumbent composition-reformulation set).
 * Any other class (or a mixed set) is an independently established
 * restriction and is NEVER Learn-admitted.
 */
export const LEARN_AVOIDABLE_REFUSAL_CLASSES: ReadonlySet<string> = new Set([
	"composition-leaf-refusal",
	"cwd-composition-ineligible",
])

export type LearnDisposition = "ordinary_allow" | "learn_admitted" | "protected" | "no_intervention"

export interface LearnSelectorInput {
	readonly shadowKind: string | undefined
	readonly shadowSource: string | undefined
	readonly shadowRefusalClasses?: ReadonlyArray<string>
	readonly hostMode: string | undefined
	readonly hostMandatorySeatbelt: boolean | undefined
	readonly supportedRoute: boolean
	readonly backendAvailable: boolean
	readonly consentTokenValid: boolean
	readonly envelopeBound: boolean
	readonly envelopeMatches: boolean
	readonly exactSubjectValid: boolean
	readonly occurrenceReserved: boolean
}

export interface LearnSelectorVerdict {
	readonly disposition: LearnDisposition
	readonly admitted: boolean
	readonly reason: string
}

const ORDINARY = (reason: string): LearnSelectorVerdict => ({
	disposition: "no_intervention",
	admitted: false,
	reason,
})
const PROTECTED = (reason: string): LearnSelectorVerdict => ({
	disposition: "protected",
	admitted: false,
	reason,
})

/**
 * NORMATIVE SELECTOR — pure, protections first.
 *
 * `learn_admitted` ONLY when every positive predicate holds; every unknown,
 * absent or conflicting fact falls back to ordinary enforcement.
 */
export function selectLearnAdmission(input: LearnSelectorInput): LearnSelectorVerdict {
	// 1. protections dominate
	if (input.shadowKind === "deny") return PROTECTED("explicit_deny")
	if (input.shadowKind === "allow")
		return { disposition: "ordinary_allow", admitted: false, reason: "ordinary_allow_unchanged" }
	if (input.shadowKind !== "ask") return ORDINARY("not_an_ask")
	if (input.shadowSource === "risk_hard_floor") return PROTECTED("r5_hard_floor")
	// 2. only the two discretionary representation/projection classes
	const isOpaque = input.shadowSource === LEARN_DISCRETIONARY_OPAQUE_SOURCE
	const isArgvProjection = input.shadowSource === LEARN_DISCRETIONARY_ARGV_SOURCE
	if (!isOpaque && !isArgvProjection) return ORDINARY("non_discretionary_source")
	if (isOpaque) {
		const classes = input.shadowRefusalClasses
		if (classes === undefined || classes.length === 0) return ORDINARY("refusal_class_absent")
		for (const cls of classes) {
			if (!LEARN_AVOIDABLE_REFUSAL_CLASSES.has(cls)) return PROTECTED(`independently_established:${cls}`)
		}
	}
	// 3. positively established mandatory containment envelope
	if (input.hostMode !== "all") return ORDINARY("not_mode_all")
	if (input.hostMandatorySeatbelt !== true) return ORDINARY("no_mandatory_envelope")
	if (!input.supportedRoute) return ORDINARY("unsupported_route")
	if (!input.backendAvailable) return ORDINARY("backend_unavailable")
	// 4. explicit current operator consent bound to the exact envelope
	if (!input.consentTokenValid) return ORDINARY("no_current_consent")
	if (!input.envelopeBound) return ORDINARY("envelope_unbound")
	if (!input.envelopeMatches) return ORDINARY("envelope_differs")
	// 5. exact subject / plan and the reserved learning record
	if (!input.exactSubjectValid) return ORDINARY("invalid_subject_or_plan")
	if (!input.occurrenceReserved) return ORDINARY("evidence_not_reserved")
	return { disposition: "learn_admitted", admitted: true, reason: "discretionary_ask_within_bound_envelope" }
}

/** Sorted + deduplicated string projection (canonical identity input). */
function canonStrings(values: readonly string[] | undefined): string[] {
	return [...new Set((values ?? []).filter((value) => typeof value === "string" && value.length > 0))].sort()
}

export interface LearnEnvelopeInput {
	readonly cwd: string
	readonly workspaceRoots: readonly string[]
	readonly networkOverride?: "allow" | "deny"
	readonly sshAgentOverride?: "agent" | "deny"
	/** Per-command create-only additions, if any (may only narrow). */
	readonly createOnlyRoots?: readonly string[]
}

/**
 * The immutable EFFECTIVE-ENVELOPE identity. It is derived from the
 * INCUMBENT capability resolution, so it reflects what the route really
 * enforces (including the profile's broad read scope) rather than a label.
 */
export interface LearnEnvelopeIdentity {
	readonly backend: "seatbelt-experimental"
	readonly cwd: string
	readonly workspaceRoots: readonly string[]
	readonly writableRoots: readonly string[]
	readonly readonlyRoots: readonly string[]
	readonly denyReadSubpaths: readonly string[]
	readonly createOnlyRoots: readonly string[]
	readonly network: "allow" | "deny"
	readonly sshAgent: "agent" | "deny"
	readonly environmentMode: string
	readonly environmentAllow: readonly string[]
	readonly digest: string
}

export function computeLearnEnvelopeIdentity(input: LearnEnvelopeInput): LearnEnvelopeIdentity {
	const capability = buildExperimentalReconCapability({
		cwd: input.cwd,
		workspaceRoots: [...input.workspaceRoots],
		networkOverride: input.networkOverride,
		sshAgentOverride: input.sshAgentOverride,
	})
	const sshMode = (capability.sshAuthenticationAuthority as { mode?: unknown } | undefined)?.mode
	const environment = capability.environment
	const environmentMode = environment?.mode === "sanitized" || environment?.mode === "inherit" ? environment.mode : "unknown"
	const environmentAllow = environment?.mode === "sanitized" ? canonStrings(environment.allow) : []
	const core = {
		backend: "seatbelt-experimental" as const,
		cwd: input.cwd,
		workspaceRoots: canonStrings(input.workspaceRoots),
		writableRoots: canonStrings(capability.writableRoots),
		readonlyRoots: canonStrings(capability.readonlyRoots),
		denyReadSubpaths: canonStrings(capability.denyReadSubpaths),
		createOnlyRoots: canonStrings(input.createOnlyRoots ?? capability.createOnlyRoots),
		network: capability.network === "allow" ? ("allow" as const) : ("deny" as const),
		sshAgent: sshMode === "agent" ? ("agent" as const) : ("deny" as const),
		environmentMode,
		environmentAllow,
	}
	const digest = createHash("sha256").update(JSON.stringify(core)).digest("hex")
	return { ...core, digest }
}

/**
 * Bounded, privacy-safe human-readable scope summary for the operator's
 * Learn selection. It states the REAL breadth honestly (broad read).
 */
export function summarizeLearnEnvelopeScope(identity: LearnEnvelopeIdentity): string {
	return [
		`route: background Seatbelt (${identity.backend})`,
		`read: profile read scope is BROAD (plus ${identity.readonlyRoots.length} reserved read-only root(s))`,
		`write: ${identity.writableRoots.length} writable root(s)`,
		`create-only: ${identity.createOnlyRoots.length} root(s)`,
		`network: ${identity.network}`,
		`ssh-agent: ${identity.sshAgent}`,
		`sensitive read denials: ${identity.denyReadSubpaths.length}`,
		`env: ${identity.environmentMode} (${identity.environmentAllow.length} name(s))`,
	].join("; ")
}

export interface LearnEnvelopeResolution {
	readonly supportedRoute: boolean
	readonly backendAvailable: boolean
	readonly identity?: LearnEnvelopeIdentity
	readonly summary?: string
}

export interface LearnOccurrenceDraft {
	readonly sessionId: string
	readonly toolCallId: string
	readonly subjectDigest: string
	readonly envelopeDigest: string
	readonly shadowKind: string
	readonly shadowSource: string
	readonly shadowReason: string
	readonly refusalClasses: readonly string[]
	readonly disposition: LearnDisposition
	readonly reason: string
	readonly admitted: boolean
}

export interface LearnOccurrenceRecord extends LearnOccurrenceDraft {
	readonly occurrenceId: string
	readonly sequence: number
}

/**
 * Bounded host-owned occurrence registry. `reserve` is the RECORD-BEFORE-
 * SUPPRESSION step: it returns `undefined` when the record cannot be
 * reserved (capacity exhausted, or the SAME occurrence is already recorded),
 * in which case the selector falls back to ordinary enforcement.
 */
export class LearnOccurrenceRegistry {
	private readonly records: LearnOccurrenceRecord[] = []
	private readonly byKey = new Map<string, LearnOccurrenceRecord>()

	constructor(private readonly maxRecords: number = 4096) {}

	reserve(draft: LearnOccurrenceDraft): LearnOccurrenceRecord | undefined {
		if (this.records.length >= this.maxRecords) return undefined
		const key = `${draft.sessionId}\u0000${draft.toolCallId}\u0000${draft.subjectDigest}`
		if (this.byKey.has(key)) return undefined
		const sequence = this.records.length + 1
		const occurrenceId = `learn:${createHash("sha256").update(key).digest("hex").slice(0, 24)}:${sequence}`
		const record: LearnOccurrenceRecord = { ...draft, occurrenceId, sequence }
		this.records.push(record)
		this.byKey.set(key, record)
		return record
	}

	all(): readonly LearnOccurrenceRecord[] {
		return this.records
	}
}

export function digestLearnSubject(subject: { toolName?: string; command?: string; cwd?: string }): string {
	return createHash("sha256")
		.update(JSON.stringify({ toolName: subject.toolName ?? "", command: subject.command ?? "", cwd: subject.cwd ?? "" }))
		.digest("hex")
}

/** Host-owned dependencies the decision boundary composes Learn with. */
export interface LearnAdmissionProvider {
	readonly getLearnConsentToken: () => LearnConsentToken | undefined
	readonly isLearnConsentTokenValid: (token: LearnConsentToken | undefined) => boolean
	readonly getLearnEnvelopeBinding: () => LearnEnvelopeBinding | undefined
	readonly resolveEffectiveEnvelope: () => Promise<LearnEnvelopeResolution | undefined>
	readonly reserveOccurrence: (draft: LearnOccurrenceDraft) => LearnOccurrenceRecord | undefined
	/**
	 * ACT-CLINEMM-ALM-02 (W1c): the narrow host-owned bridge from the
	 * operator's PERSISTENT GLOBAL Learn preference to the per-task internal
	 * binding. When supplied, it is awaited on the positive discretionary
	 * path ONLY (after the selector's cheap pre-verdict) BEFORE the consent
	 * token is captured, so an independently resolved CURRENT envelope can be
	 * bound automatically with no operator confirmation. It adds no authority
	 * of its own: the selector, the envelope match and the record-before-
	 * suppression reservation still decide. Absent (legacy/C1/C2 fixtures)
	 * the behaviour is byte-identical to the incumbent per-task consent flow.
	 */
	readonly ensureCurrentLearnBinding?: () => Promise<void>
	/**
	 * ACT-CLINEMM-ALM-03-C2 (W2b): host-owned fact — is Learn the SELECTED
	 * mode for the current session (persistent global preference or an
	 * explicit per-task Learn selection)? This is resolved SEPARATELY from
	 * binding readiness, so the Elm kernel can distinguish "conclusively OFF"
	 * (ordinary conserved, no Elm dependency) from "selected but unready"
	 * (typed refusal, never an ordinary ASK fallback). Absent ⇒ the seam
	 * treats Learn as conclusively OFF and preserves the incumbent path.
	 */
	readonly isLearnSelected?: () => boolean
	/**
	 * ACT-CLINEMM-ALM-03-C3 (W2b, FP01): host-owned AUTHORITATIVE OWNER fact —
	 * the session id the consent token / envelope binding are actually read
	 * for (production: the active session). The effective Learn decision
	 * compares THIS against the request's own session; a stale/foreign/absent
	 * request owner never borrows the current selection. Absent ⇒ the seam
	 * cannot establish owner currency and fails closed.
	 */
	readonly getLearnOwnerSessionId?: () => string | undefined
	/**
	 * ACT-CLINEMM-ALM-03-C3 (W2b, FP05): read-only view of the INCUMBENT
	 * occurrence registry (the record-before-suppression ledger). It supplies
	 * the retry truth for the bounded reformulation budget — the same
	 * unresolved purpose attempted more than once cannot reformulate again.
	 * It confers no authority and adds no storage.
	 */
	readonly getLearnPriorOccurrences?: () => readonly LearnOccurrenceRecord[]
}

export interface LearnShadowDecision {
	readonly kind?: string
	readonly source?: string
	readonly reason?: string
	readonly refusalClasses?: readonly string[]
}

export interface ComposeLearnAdmissionArgs {
	readonly provider: LearnAdmissionProvider
	readonly shadow: LearnShadowDecision
	readonly hostMode: string | undefined
	readonly hostMandatorySeatbelt: boolean | undefined
	readonly hasExecutionPlan: boolean
	readonly sessionId: string | undefined
	readonly toolCallId: string | undefined
	readonly subjectDigest: string
}

export interface ComposedLearnAdmission {
	readonly admitted: boolean
	readonly verdict: LearnSelectorVerdict
	readonly occurrence?: LearnOccurrenceRecord
	readonly envelopeDigest?: string
	/**
	 * ACT-CLINEMM-ALM-01-C2 (W1b): canonical projection digest of the
	 * CONFIRMED authorized envelope, in the SAME shape the receiver projects
	 * the capability it actually hands to `backend.prepare`. This is the
	 * authorized observation; the receiving observation is independently
	 * computed at the receiver.
	 */
	readonly authorizedCapabilityDigest?: string
	/** Synchronous revalidation the receiver composes with owner/epoch. */
	readonly admissionRevalidation?: () => boolean
}

/**
 * ACT-CLINEMM-ALM-01-C1 (W2): compose the Learn disposition at the FINAL
 * host decision boundary, over the ALREADY-COMPUTED ordinary (shadow) verdict.
 *
 * The ordinary classifier is NOT re-run and its verdict is NOT rewritten.
 * The positive path reintroduces the two asynchronous facts (current consent
 * token, currently-resolved effective envelope/backend availability), then
 * RESERVES the learning record BEFORE any suppression — an unavailable
 * reservation means ordinary enforcement stays in force.
 */
export async function composeLearnAdmission(args: ComposeLearnAdmissionArgs): Promise<ComposedLearnAdmission> {
	const shadowKind = args.shadow.kind
	const shadowSource = args.shadow.source
	// Short-circuit WITHOUT any await for every verdict the selector can never
	// admit: protections, ordinary ALLOW, non-discretionary sources, mixed or
	// unknown refusal classes. Ordinary behavior stays byte-identical and no
	// envelope/backend resolution cost is added to the ordinary path.
	const preVerdict = selectLearnAdmission({
		shadowKind,
		shadowSource,
		shadowRefusalClasses: args.shadow.refusalClasses,
		hostMode: args.hostMode,
		hostMandatorySeatbelt: args.hostMandatorySeatbelt,
		supportedRoute: true,
		backendAvailable: true,
		consentTokenValid: true,
		envelopeBound: true,
		envelopeMatches: true,
		exactSubjectValid: args.hasExecutionPlan,
		occurrenceReserved: true,
	})
	if (preVerdict.disposition !== "learn_admitted") {
		return { admitted: false, verdict: preVerdict }
	}

	// --- positive path: capture BEFORE awaits, revalidate AFTER them -------
	// ACT-CLINEMM-ALM-02 (W1c): automatic per-task binding under the explicit
	// persistent global Learn preference. Awaited BEFORE the consent token is
	// captured, so a fresh binding (including a fresh generation) is what the
	// captured token observes. Legacy flows (no hook) are unchanged.
	if (args.provider.ensureCurrentLearnBinding !== undefined) {
		try {
			await args.provider.ensureCurrentLearnBinding()
		} catch {
			// Fail closed: a resolution/probe failure leaves the flow to the
			// ordinary selector, which requires a valid current binding.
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

	const verdict = selectLearnAdmission({
		shadowKind,
		shadowSource,
		shadowRefusalClasses: args.shadow.refusalClasses,
		hostMode: args.hostMode,
		hostMandatorySeatbelt: args.hostMandatorySeatbelt,
		supportedRoute: envelope?.supportedRoute === true,
		backendAvailable: envelope?.backendAvailable === true,
		consentTokenValid: tokenValid,
		envelopeBound: binding !== undefined,
		envelopeMatches,
		exactSubjectValid: args.hasExecutionPlan,
		occurrenceReserved: true,
	})
	if (verdict.disposition !== "learn_admitted" || envelopeDigest === undefined || tokenBeforeAwait === undefined) {
		return { admitted: false, verdict }
	}
	return reserveAndFinalize(args, {
		verdict,
		envelopeDigest,
		// ACT-CLINEMM-ALM-01-C2 (W1b): the AUTHORIZED observation — the
		// canonical projection of the operator-confirmed envelope, in the
		// same shape the receiver projects its ACTUAL capability.
		authorizedCapabilityDigest:
			envelope?.identity === undefined ? undefined : projectAuthorizedLearnEnvelope(envelope.identity).digest,
		generation: tokenBeforeAwait.generation,
		shadowKind,
		shadowSource,
	})
}

/**
 * RECORD-BEFORE-SUPPRESSION: reserve the learning record FIRST. An unavailable
 * reservation (capacity, duplicate occurrence, throwing sink) yields NO
 * suppression — ordinary enforcement stays in force.
 */
function reserveAndFinalize(
	args: ComposeLearnAdmissionArgs,
	facts: {
		verdict: LearnSelectorVerdict
		envelopeDigest: string
		authorizedCapabilityDigest?: string
		generation: number
		shadowKind?: string
		shadowSource?: string
	},
): ComposedLearnAdmission {
	const { verdict, envelopeDigest, generation } = facts
	let occurrence: LearnOccurrenceRecord | undefined
	try {
		occurrence = args.provider.reserveOccurrence({
			sessionId: args.sessionId ?? "",
			toolCallId: args.toolCallId ?? "",
			subjectDigest: args.subjectDigest,
			envelopeDigest,
			shadowKind: facts.shadowKind ?? "",
			shadowSource: facts.shadowSource ?? "",
			shadowReason: args.shadow.reason ?? "",
			refusalClasses: [...(args.shadow.refusalClasses ?? [])],
			disposition: "learn_admitted",
			reason: verdict.reason,
			admitted: true,
		})
	} catch {
		occurrence = undefined
	}
	if (occurrence === undefined) {
		return {
			admitted: false,
			verdict: { disposition: "no_intervention", admitted: false, reason: "evidence_not_reserved" },
		}
	}

	// Synchronous revalidation narrowing closure composed with owner/epoch by
	// the receiver: consent, generation and the exact envelope must all still
	// be current at admission and immediately before spawn.
	const admissionRevalidation = (): boolean => {
		const current = args.provider.getLearnConsentToken()
		if (!args.provider.isLearnConsentTokenValid(current)) return false
		if (!current || current.generation !== generation) return false
		const currentBinding = args.provider.getLearnEnvelopeBinding()
		return (
			currentBinding !== undefined &&
			currentBinding.envelopeDigest === envelopeDigest &&
			currentBinding.generation === generation
		)
	}
	if (!admissionRevalidation()) {
		return {
			admitted: false,
			verdict: { disposition: "no_intervention", admitted: false, reason: "binding_lost_after_await" },
		}
	}
	return {
		admitted: true,
		verdict,
		occurrence,
		envelopeDigest,
		authorizedCapabilityDigest: facts.authorizedCapabilityDigest,
		admissionRevalidation,
	}
}
