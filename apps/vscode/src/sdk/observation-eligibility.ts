/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01).
 *
 * THE HOST-SUPPLIED ELIGIBILITY PREDICATE — extracted, production-owned.
 *
 * The loop adjudicator in the SDK core (`SessionRuntime`) asks the host
 * whether one tool call is an AUTHORIZED, BOUNDED OBSERVATION of an
 * already-executing background job, rather than an ordinary repeated
 * attempt to perform an action. The host is the only party that can answer
 * that question, because the job lifecycle authority (`CommandJobManager`)
 * lives in the extension, not in the SDK.
 *
 * WHY THIS IS EXTRACTED
 * ---------------------
 * The predicate was originally an inline closure inside
 * `vscode-session-host.ts`'s session-start seam. The semantics are load
 * bearing and MUST NOT be re-implemented by a consumer, so they live here,
 * in one production-owned place, and the host seam calls this factory.
 *
 * THE SEMANTICS (unchanged by the extraction)
 * -------------------------------------------
 *   - The observation OPERATION must be the real one (`command_status`).
 *     The tool-name check is NECESSARY but never SUFFICIENT.
 *   - The call must carry a non-empty job id.
 *   - The JOB AUTHORITY decides everything else: an unknown, evicted,
 *     terminal, foreign-owned or past-deadline job is NOT eligible.
 *     An absent caller identity can never authorize an observation.
 *   - Eligibility grants LOOP TREATMENT ONLY. It never extends a command
 *     deadline, an observation deadline, a maximum execution duration, an
 *     existing resource limit, an explicit cancellation, or existing TWL
 *     enforcement, and it does not replace execution-time ownership and
 *     lifecycle validation inside `command_status`.
 */

import { readStatusInput } from "./command-status-tool"

/**
 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01).
 *
 * THE SOURCE-DERIVED REASON VOCABULARY, mirrored from the SDK's canonical
 * definition (`@cline/shared` -> `runtime/loop-observation-decision`).
 *
 * It is re-declared here as a local structural type so that this module
 * keeps its dependency surface unchanged; the token strings are IDENTICAL to
 * the SDK's, and the shared type is the canonical one.
 */
export type ObservationDecisionReason =
	| "non_observation_operation"
	| "invalid_observation_arguments"
	| "unknown_or_stale_target"
	| "terminal_target"
	| "absent_caller_identity"
	| "owner_mismatch"
	| "deadline_expired"
	| "authorized_bounded_observation"
	| "authority_predicate_absent"
	| "authority_predicate_threw"
	/**
	 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C2).
	 *
	 * THE AUTHORITY REFUSED AND DID NOT SAY WHY.
	 *
	 * A boolean-only authority answers "may this be observed?" and nothing
	 * else. When it answers "no", the specific condition that refused is NOT
	 * knowable from the boolean: `unknown_or_stale_target`, `terminal_target`,
	 * `owner_mismatch` and `deadline_expired` all collapse into the same
	 * `false`.
	 *
	 * It is therefore WRONG to attribute the refusal to one of those tokens
	 * on the basis of a boolean. Doing so manufactures a specific diagnosis
	 * the authority never gave, and it would be recorded as if it were
	 * authoritative. This token is the HONEST report: the refusal is real,
	 * its cause is not attributable.
	 */
	| "refusal_reason_unavailable"

/**
 * The privacy-safe decision record reported alongside the eligibility
 * boolean.
 *
 * NOTHING here is raw: no command body, no arguments, no stdout/stderr, no
 * credentials, no model content. The job id is the privacy-safe job
 * identifier; the mode is derived from the argument SHAPE only.
 */
export interface ObservationDecision {
	eligible: boolean
	reason: ObservationDecisionReason
	jobId?: string
	operationClass?: "observation" | "other"
	requestMode?: "single_read" | "single_wait" | "all_outstanding" | "not_applicable"
	jobState?: string
}

/** The shape the loop adjudicator hands to the predicate. */
export interface ObservationEligibilityCall {
	name: string
	input: unknown
}

/**
 * The narrow slice of the job lifecycle authority the predicate needs.
 *
 * `CommandJobManager` satisfies this structurally; nothing else in the
 * extension is consulted, and the predicate never invents authority.
 *
 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01): the authority MAY
 * additionally expose a REASON-returning variant. It is consulted ONCE, in
 * the SAME evaluation that produces the boolean — never re-evaluated to
 * manufacture diagnostic evidence. A host that does not implement it keeps
 * the incumbent boolean-only behavior exactly.
 */
export interface AuthorizedBoundedObservationAuthority {
	isAuthorizedBoundedObservationTarget(jobId: string, ownerSessionId: string | undefined): boolean
	/**
	 * The LDC-01 optional variant: the same authority, reporting the
	 * source-derived reason it reached.
	 *
	 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C3): the
	 * host-derived request mode is passed IN, so the authority can carry it
	 * through its decision result. The mode is derived from the SHAPE of the
	 * observation arguments by the host and never from their values.
	 */
	describeAuthorizedBoundedObservationTarget?: (
		jobId: string,
		ownerSessionId: string | undefined,
		requestMode?: "single_read" | "single_wait" | "all_outstanding" | "not_applicable",
	) => ObservationDecision
}

/** The predicate shape consumed by the SDK core. */
export interface ObservationEligibility {
	/**
	 * THE INCUMBENT BOOLEAN CONTRACT — UNCHANGED.
	 *
	 * It returns `true`/`false` exactly as before LDC-01. Existing callers
	 * (including the pre-existing AOL-01 connected witness) assert the bare
	 * boolean, so this contract MUST NOT be widened: a caller that compares
	 * the result to `true` would break on a decision object.
	 *
	 * LDC-01 therefore reports the reason through the SEPARATE
	 * `describeObservationDecision` method below, not through this one.
	 */
	isAuthorizedBoundedObservation: (call: ObservationEligibilityCall) => boolean
	/**
	 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01).
	 *
	 * The OPTIONAL reason-reporting companion to
	 * `isAuthorizedBoundedObservation`.
	 *
	 * It performs the SAME evaluation and reports the source-derived reason
	 * it reached. It is a SEPARATE method so that the incumbent boolean
	 * contract stays byte-for-byte intact for every existing caller.
	 *
	 * WHY THIS IS NOT A SECOND EVALUATION
	 * ---------------------------------
	 * The adjudicator consults `describeObservationDecision` INSTEAD OF
	 * `isAuthorizedBoundedObservation` when the host supplies it — never in
	 * addition to it. The reason therefore comes from the SAME evaluation
	 * that produced the boolean; a later re-evaluation could observe a
	 * different lifecycle state and would manufacture evidence that differs
	 * from the decision the runtime actually made.
	 */
	describeObservationDecision?: (call: ObservationEligibilityCall) => ObservationDecision
}

/** The production observation operation. */
const OBSERVATION_TOOL_NAME = "command_status"

/**
 * Build the authoritative eligibility predicate for one session.
 *
 * @param params.commandJobManager the job lifecycle authority
 * @param params.sessionId the ACTIVE session identity; an absent identity
 *   can never authorize an observation, so the manager fails closed on it
 */
export function createAuthorizedBoundedObservationEligibility(params: {
	commandJobManager: AuthorizedBoundedObservationAuthority
	sessionId: string | undefined
}): ObservationEligibility {
	const { commandJobManager, sessionId } = params

	/**
	 * THE SINGLE EVALUATION.
	 *
	 * Both the incumbent boolean predicate and the LDC-01 reason-reporting
	 * companion are built on this ONE function, so the boolean and the
	 * reason can never disagree and no second evaluation is ever performed.
	 */
	const evaluate = (call: ObservationEligibilityCall): ObservationDecision => {
		// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01).
		//
		// THE DECISION REASON IS REPORTED FROM THIS SAME EVALUATION.
		//
		// The reason is derived from the branch this predicate actually
		// takes — it is NOT re-derived by asking the authority again.
		// A second evaluation would observe a LATER lifecycle state and
		// would manufacture evidence that differs from the decision the
		// runtime actually made.
		//
		// The eligibility BOOLEAN is unchanged: every refusal below still
		// yields `eligible: false`, so the adjudicator's behavior is exactly
		// incumbent.
		if (call.name !== OBSERVATION_TOOL_NAME) {
			// B1 — the call was not the observation operation at all.
			return {
				eligible: false,
				reason: "non_observation_operation",
				operationClass: "other",
				requestMode: "not_applicable",
			}
		}
		// ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01) — C4f.
		//
		// THE PRODUCTION INPUT-VALIDATION AUTHORITY IS CONSULTED HERE.
		//
		// The adjudication boundary is NOT the execution boundary: the
		// runtime emits `tool-started` unconditionally, BEFORE the
		// `prepared.skipReason` branch that suppresses execution
		// (`agent-runtime.ts:9615` vs `agent-runtime.ts:9712`). A
		// schema-invalid call therefore REACHES this predicate even
		// though it never reaches the executor.
		//
		// Reading the job id out of an UNVALIDATED input record would
		// grant a LOOP EXEMPTION to a call shape the production
		// `command_status` tool will refuse — silently disabling ordinary
		// loop protection for a repetition that can never observe
		// anything. That is the defect C4f closes.
		//
		// The predicate therefore consults the SAME production
		// input-validation authority the tool itself uses
		// (`readStatusInput`). One definition of "well-formed
		// observation input"; no parallel validator. A call the tool
		// would refuse is NOT an authorized bounded observation, so it
		// remains an ORDINARY repeated call for the loop detector.
		//
		// FAIL CLOSED: a malformed input THROWS, and a throwing
		// predicate is treated as NOT eligible by the adjudicator
		// (`session-runtime-orchestrator.ts:2582-2585`), so the ordinary
		// counter applies. The throw is caught here so the predicate
		// never propagates an exception across the adjudication seam.
		let observedJobId: string
		let requestMode: ObservationDecision["requestMode"] = "single_read"
		try {
			observedJobId = readStatusInput(call.input).jobId
			// LDC-01: the request MODE is derived from the argument SHAPE
			// only — never from the argument VALUES, never from any output.
			const raw = call.input as Record<string, unknown>
			requestMode =
				typeof raw.waitMs === "number" && Number.isFinite(raw.waitMs) && raw.waitMs > 0 ? "single_wait" : "single_read"
		} catch {
			// A malformed observation is NOT eligible. It stays an
			// ordinary repeated call.
			//
			// LDC-01: the reason is B2 — the production input-validation
			// authority rejected the arguments. This is the branch the
			// `allOutstanding` batch variant takes, because
			// `readStatusInput` requires a non-empty `jobId` that the
			// batch shape does not carry.
			const batchShape =
				call.input !== null &&
				typeof call.input === "object" &&
				(call.input as Record<string, unknown>).allOutstanding === true
			return {
				eligible: false,
				reason: "invalid_observation_arguments",
				operationClass: "observation",
				requestMode: batchShape ? "all_outstanding" : "not_applicable",
			}
		}
		// An absent session identity can never authorize an observation;
		// the manager fails closed on it.
		//
		// LDC-01: the authoritative refusal reason lives in the job
		// lifecycle authority. When it exposes the reason-returning
		// variant, it is consulted ONCE — here, in this same evaluation
		// that produced the eligibility boolean — and its reason is
		// reported verbatim. There is deliberately NO second evaluation.
		if (commandJobManager.describeAuthorizedBoundedObservationTarget) {
			//
			// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C3).
			//
			// THE HOST-DERIVED REQUEST MODE IS PASSED THROUGH.
			//
			// The mode was derived above from the SHAPE of the observation
			// arguments (never from their values). The authority carries it
			// into its decision result, so the captured decision keeps the
			// distinction between a plain status read, a bounded wait and
			// a batch read of every outstanding job.
			return commandJobManager.describeAuthorizedBoundedObservationTarget(observedJobId, sessionId, requestMode)
		}
		//
		// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C2).
		//
		// THE BOOLEAN-ONLY AUTHORITY IS CONSULTED EXACTLY ONCE.
		//
		// The predecessor consulted `isAuthorizedBoundedObservationTarget`
		// TWICE — once for the boolean and again for the reason. That was
		// a SECOND evaluation of the authority inside the SAME
		// adjudication, which is exactly what the single-evaluation
		// contract forbids: the two calls could observe DIFFERENT
		// lifecycle states, so the reported reason and the reported
		// boolean need not describe the same decision. The result is
		// captured ONCE below and both fields are read from it.
		//
		// WHY A REFUSAL CARRIES NO SPECIFIC REASON HERE
		// ------------------------------------------------
		// A boolean-only authority answers "may this be observed?" and
		// nothing else. When it answers "no", the condition that refused
		// is NOT knowable: `unknown_or_stale_target`, `terminal_target`,
		// `owner_mismatch` and `deadline_expired` all collapse into the
		// same `false`.
		//
		// Attributing the refusal to one of those tokens would MANUFACTURE
		// a specific diagnosis the authority never gave, and it would be
		// exported as if it were authoritative — which would then be
		// indistinguishable from a genuine, source-derived reason. The
		// honest report is `refusal_reason_unavailable`: the refusal is
		// real, its cause is not attributable.
		//
		// The AUTHORIZATION token is still reported when the authority
		// GRANTS eligibility, because that IS knowable from the boolean:
		// an eligible observation is an authorized bounded observation.
		const eligible = commandJobManager.isAuthorizedBoundedObservationTarget(observedJobId, sessionId)
		//
		// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C6).
		//
		// THE UNTRUSTED IDENTIFIER IS NOT ECHOED ON A REFUSAL.
		//
		// `observedJobId` is MODEL-SUPPLIED text. A boolean-only authority
		// answers only "may this be observed?"; when it answers "no", the
		// host has NOT recognized the identifier as a job it ever minted.
		// Echoing the raw value into an exported decision record would
		// present arbitrary model content as a trusted opaque host
		// identifier -- the only part of the record that could carry
		// unbounded or adversarial model content.
		//
		// The IDENTIFIED case is different: when the authority GRANTS
		// eligibility, it has recognized the target, so the identifier is
		// the host's own and may be reported.
		//
		// This mirrors the reason-reporting production path exactly
		// (`CommandJobManager.describeAuthorizedBoundedObservationTarget`
		// omits `jobId` on `unknown_or_stale_target` and echoes it only
		// once the target has been recognized). The refusal reason
		// (`refusal_reason_unavailable`) already records that the target
		// was not recognized; the raw value adds no diagnostic value that
		// the reason does not already carry.
		return {
			eligible,
			reason: eligible ? "authorized_bounded_observation" : "refusal_reason_unavailable",
			...(eligible ? { jobId: observedJobId } : {}),
			operationClass: "observation",
			requestMode,
		}
	}

	return {
		// THE INCUMBENT PREDICATE — byte-for-byte the incumbent boolean
		// contract. The decision is computed by the SAME `evaluate` the
		// reason-reporting companion uses.
		isAuthorizedBoundedObservation: (call: ObservationEligibilityCall): boolean => evaluate(call).eligible,
		// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01): the
		// reason-reporting companion. It performs the SAME evaluation.
		describeObservationDecision: (call: ObservationEligibilityCall): ObservationDecision => evaluate(call),
	}
}
