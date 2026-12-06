/**
 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01 (RER-01) — RUNTIME EVIDENCE
 * REFERENCE CONTRACT.
 *
 * THE GAP THIS CLOSES
 * -------------------
 * The incumbent evidence-reference contract is FILESYSTEM-ONLY. A reference is a
 * NAME that must resolve to an existing artifact inside an authorized
 * observation root (`host-verification.ts`: `parseEvidenceReference` ->
 * `resolveArtifactPath` -> `resolveEvidenceArtifact`). A SEMANTIC attestation
 * therefore required a FILE: `contracts.ts` demands a non-empty `evidenceRefs`
 * array AND the coordinator requires every reference to RESOLVE through that
 * filesystem-only chain before the Elm kernel will admit the attestation.
 *
 * The recorded incident is the consequence. The host had ALREADY observed the
 * terminal fact of the requested workload (a real command, a real exit code, a
 * real stdout), but the model had no admissible way to cite that fact. It
 * searched the repository and the temporary directories for an artifact to
 * manufacture, and the attestation-recovery sequence cost 11 extra model
 * requests and 415k extra input tokens for a workload that had already
 * succeeded.
 *
 * A file is one possible evidence CARRIER, not the definition of evidence. This
 * module adds the second carrier the host already owns: the runtime
 * observation.
 *
 * WHAT THIS IS NOT
 * ----------------
 *   - It is NOT a new evidence store. The observations it resolves against are
 *     the ones the host ALREADY retains, in the incumbent `CommandJobManager`
 *     (apps/vscode/src/sdk/command-job-manager.ts). Nothing is persisted here.
 *   - It is NOT a new verification path. A runtime reference only makes an
 *     attestation ADMISSIBLE. It never produces a verdict, never creates a
 *     receipt, and never satisfies a machine-checkable condition.
 *   - It is NOT a semantic entailment engine. Resolving a reference proves that
 *     an observation EXISTS; it says nothing about whether the attestation's
 *     ACCOUNT is true. The model's account remains the claim under attestation.
 *
 * THE FOUR SEPARATIONS THIS MODULE CONSERVES
 * -------------------------------------------
 *   1. An observed runtime fact      — the host's terminal observation.
 *   2. A reference to that fact      — this module's reference form.
 *   3. A semantic attestation        — the model's account, supported by (1).
 *   4. Independent machine verification — unchanged, and NEVER reachable
 *      through this module.
 *
 * INVARIANT I01 — AUTHORITATIVE ORIGIN
 * A reference resolves ONLY against a live authority that holds the actual
 * observation. A model-invented job id, a plausible-looking identifier, a
 * fabricated summary and an unresolvable identifier all fail closed: they
 * resolve to nothing, and the attestation is refused with the reference named.
 *
 * INVARIANT I02 — CORRECT OBSERVATION BOUNDARY
 * A RUNNING job is NOT terminal evidence. Only a job whose lifecycle has
 * actually reached a terminal class is admissible as a terminal observation.
 * The reference resolver therefore requires the observation to be TERMINAL; a
 * still-running job is refused rather than reported as an outcome.
 *
 * INVARIANT I03 — OWNERSHIP AND SCOPE
 * A runtime observation belongs to the session that launched it. The reference
 * is resolved against an owner-scoped authority, so a foreign session's job is
 * not resolvable by this session.
 *
 * INVARIANT I05 — AVAILABILITY AND RETENTION
 * The backing authority is IN-MEMORY and BOUNDED (`MAX_TERMINAL_JOBS`, FIFO
 * eviction). A reference to an evicted or unknown job resolves to NOTHING and
 * is reported as unavailable. The resolver never reports a reference as valid
 * merely because its identifier once existed.
 *
 * INVARIANT I07 — NO RECURSIVE EVIDENCE OBLIGATION
 * Accepting a runtime observation never requires the model to create another
 * artifact proving that the observation exists. This module performs the
 * validation.
 */

/**
 * The scheme prefix that marks a reference as naming a RUNTIME OBSERVATION
 * rather than a filesystem artifact.
 *
 * It is deliberately NOT a filesystem-looking name: the reference is resolved
 * by this module's authority, and an invalid runtime reference NEVER falls back
 * to filesystem interpretation (the ACT forbids a fallback that creates
 * ambiguity or bypasses existing validation).
 */
export const TWL_RUNTIME_EVIDENCE_SCHEME = "command-job:"

/**
 * The reference forms the model may cite for a runtime observation.
 *
 * These are the conceptual evidence categories the ACT names, expressed
 * against the ONE runtime authority this host owns:
 *
 *   - `command-job:<jobId>` — the terminal observation of a command executed
 *     through the production `CommandJobManager`.
 */
export const TWL_RUNTIME_EVIDENCE_REFERENCE_FORMATS = [
	"runtime terminal observation: command-job:<jobId> (the terminal result of a command you ran; the job id is shown in the command's tool result)",
] as const

/**
 * The lifecycle class of a runtime observation, as observed by the authority.
 *
 * `terminal` is the only ADMISSIBLE class. `running` is reported so the
 * authority can state the truth about a job that has not finished; the
 * resolver refuses it as terminal evidence (invariant I02).
 */
export type TWLRuntimeObservationKind = "terminal" | "running"

/**
 * ONE authoritative runtime observation, as resolved from the owning authority.
 *
 * The resolver returns this shape; it is deliberately narrow so that an
 * observation can never smuggle extra authority (a capability, a path, a
 * command line) into the attestation path.
 */
export interface TWLRuntimeObservation {
	/** The identity the authority holds for this observation. */
	readonly jobId: string
	/** The lifecycle class. Only a TERMINAL observation is admissible. */
	readonly kind: TWLRuntimeObservationKind
	/** The terminal class the authority observed (e.g. "exited"). */
	readonly terminalState: string
	/** The observed process exit code, when the authority observed one. */
	readonly exitCode: number | undefined
	/** The observed signal, when the authority observed one. */
	readonly signal: string | undefined
	/** The session that launched the command (the owner of the observation). */
	readonly ownerSessionId: string | undefined
}

/**
 * The authority that owns runtime observations.
 *
 * The production implementation is a thin adapter over the incumbent
 * `CommandJobManager`; the interface is declared here so the resolver has no
 * dependency on the runtime module (and so a host without a command runtime
 * simply supplies no authority).
 */
export interface TWLRuntimeObservationAuthority {
	/**
	 * The authoritative terminal observation for `jobId`, or `null` when the
	 * authority holds no such observation.
	 *
	 * Returning `null` is the truthful answer for an unknown, evicted or
	 * already-released job. The authority MUST NOT synthesize an observation.
	 */
	observeTerminal(jobId: string, ownerSessionId: string | undefined): TWLRuntimeObservation | null

	/**
	 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01-CORRECTION-01 (RER-01 C1)
	 * — the EXPLICIT authorization for an OWNERLESS observation.
	 *
	 * WHY THIS EXISTS
	 * --------------
	 * A runtime observation is normally stamped with the launch-time owner
	 * session (the incumbent `CommandJobManager` stamps
	 * `ownerSessionId: context?.sessionId` on every job). When a job was
	 * launched WITHOUT a session-bearing context, the observation carries NO
	 * owner, and the previous resolver ACCEPTED it for ANY requester — a
	 * fail-open ownership hole (invariant I03 was not enforced).
	 *
	 * The corrected rule REJECTS an ownerless observation by default. This
	 * optional method is the ONE escape, and it is deliberately NOT a new
	 * ownership registry: it asks the SAME authority object that already
	 * resolves the observation whether it authorizes this specific unowned
	 * observation for this specific requester.
	 *
	 * The production adapter answers it from the incumbent manager's own
	 * bounded-observation ownership authority, which already encodes exactly
	 * this question ("may THIS owner observe THIS job?").
	 *
	 * THE DEFAULT IS `false`. An authority that does not implement this method
	 * authorizes NOTHING beyond the strict owner-equality rule, so adding the
	 * method is never required to keep the fail-closed behaviour.
	 *
	 * @param jobId the observation whose owner is missing.
	 * @param ownerSessionId the requesting session identity.
	 */
	authorizesUnownedObservation?(jobId: string, ownerSessionId: string | undefined): boolean
}

/**
 * Is `ref` a RUNTIME evidence reference?
 *
 * The check is on the SCHEME, so the decision is made before any filesystem
 * interpretation. An invalid runtime reference is therefore never re-interpreted
 * as a path.
 */
export function isRuntimeEvidenceReference(ref: string): boolean {
	return typeof ref === "string" && ref.trim().startsWith(TWL_RUNTIME_EVIDENCE_SCHEME)
}

/**
 * The job id a runtime reference names, or `null` when the reference is
 * syntactically unusable.
 *
 * Syntax: exactly one scheme prefix, followed by a non-empty job id with no
 * further scheme prefix. An empty id, an id containing whitespace, or a
 * doubled scheme is syntactically invalid and resolves to nothing.
 */
export function parseRuntimeEvidenceReference(ref: string): { readonly jobId: string } | null {
	if (!isRuntimeEvidenceReference(ref)) return null
	const body = ref.trim().slice(TWL_RUNTIME_EVIDENCE_SCHEME.length)
	if (body.length === 0) return null
	if (body.includes(TWL_RUNTIME_EVIDENCE_SCHEME)) return null
	if (/\s/.test(body)) return null
	return { jobId: body }
}

/**
 * Resolve a runtime evidence reference against the owning authority.
 *
 * The resolution is a CONJUNCTION of independent requirements, each of which
 * can only REMOVE authority:
 *
 *   1. the reference is syntactically a runtime reference;
 *   2. it parses to exactly one job id;
 *   3. the authority holds an observation for that job id;
 *   4. that observation is TERMINAL (a running job is not terminal evidence);
 *   5. the REQUESTING session identity is PRESENT (an unidentified requester
 *      cannot own anything, so it may not cite anything);
 *   6. the observation's OWNER is PRESENT and EQUALS the requester — UNLESS
 *      the incumbent authority EXPLICITLY authorizes this ownerless
 *      observation for this requester.
 *
 * Every failure resolves to `null` — never to a fabricated observation and
 * never to a partially-authorized one.
 *
 * INVARIANT I03 — OWNERSHIP AND SCOPE (CORRECTED)
 * -----------------------------------------------
 * A runtime observation belongs to the session that launched it. The previous
 * form of rule 5 rejected a mismatched owner ONLY when BOTH identities were
 * defined, which failed OPEN: an ownerless observation was citable by ANY
 * session, and an unidentified requester could cite ANY observation. The rule
 * is now a CLOSED CONJUNCTION — every clause must hold, and each clause can
 * only REMOVE authority:
 *
 *   - a missing REQUESTING identity is refused (it identifies nobody);
 *   - a missing OWNER is refused unless the authority explicitly authorizes
 *     it (an unauthorized ownerless observation belongs to nobody, and
 *     "belongs to nobody" must not become "belongs to everybody");
 *   - a DIFFERENT owner is refused (a foreign session's observation is not
 *     resolvable here).
 *
 * The explicit-authorization escape is the SAME authority object that already
 * resolves the observation, asked a question it already answers. It is NOT a
 * new ownership registry: an authority that does not implement
 * `authorizesUnownedObservation` authorizes nothing, so the fail-closed
 * behaviour is the default and requires no opt-in.
 */
export function resolveRuntimeEvidenceReference(
	ref: string,
	authority: TWLRuntimeObservationAuthority | undefined,
	ownerSessionId: string | undefined,
): TWLRuntimeObservation | null {
	if (authority === undefined) return null
	const parsed = parseRuntimeEvidenceReference(ref)
	if (parsed === null) return null
	let observed: TWLRuntimeObservation | null
	try {
		observed = authority.observeTerminal(parsed.jobId, ownerSessionId)
	} catch {
		// A throwing authority grants nothing. Observation never widens by
		// accident, and it never fails the attestation with an exception.
		return null
	}
	if (observed === null) return null
	// I02: a running job is not terminal evidence. The authority reports the
	// lifecycle class; only a terminal observation is admissible here.
	if (observed.kind !== "terminal") return null
	// I03 (corrected): ownership fails CLOSED.
	//
	// The requesting session must be identified. An unidentified requester
	// owns nothing, so it may cite nothing — this closes the second half of
	// the former fail-open hole (a missing requester was accepted against
	// EVERY observation).
	if (typeof ownerSessionId !== "string" || ownerSessionId.length === 0) return null
	// The observation's owner must be present and equal to the requester,
	// UNLESS the incumbent authority explicitly authorizes the ownerless
	// observation for this requester.
	if (observed.ownerSessionId === undefined || observed.ownerSessionId.length === 0) {
		return authorizesUnownedObservation(authority, parsed.jobId, ownerSessionId) ? observed : null
	}
	if (observed.ownerSessionId !== ownerSessionId) return null
	return observed
}

/**
 * Ask the authority whether it EXPLICITLY authorizes an ownerless observation
 * for the requesting session.
 *
 * A missing, throwing or false-returning authority authorizes NOTHING. The
 * question is asked once, against the SAME authority object that resolved the
 * observation, so there is no second place where ownership could be decided
 * and no second ownership registry.
 */
function authorizesUnownedObservation(authority: TWLRuntimeObservationAuthority, jobId: string, ownerSessionId: string): boolean {
	const authorizes = authority.authorizesUnownedObservation
	if (typeof authorizes !== "function") return false
	try {
		return authorizes.call(authority, jobId, ownerSessionId) === true
	} catch {
		// A throwing authorization grants nothing. Observation never widens by
		// accident, and it never fails the attestation with an exception.
		return false
	}
}
