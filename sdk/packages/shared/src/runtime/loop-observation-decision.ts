/**
 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01).
 *
 * THE SOURCE-DERIVED LOOP-DECISION REASON VOCABULARY.
 *
 * WHY THIS EXISTS
 * ---------------
 * When a repeated tool call is counted by the loop detector rather than
 * treated as an eligible bounded observation, the AUTHORITATIVE reason is
 * decided inside the host-supplied eligibility predicate and, behind it, the
 * job lifecycle authority. Before LDC-01 that reason was unobservable: the
 * adjudicator saw only a boolean, an eligible observation produced no trace
 * record at all, and a refused observation was indistinguishable from an
 * ordinary repeated action.
 *
 * THIS VOCABULARY IS NOT INVENTED. Every token below is read directly off a
 * production branch:
 *
 *   - `non_observation_operation`         — `observation-eligibility.ts` B1
 *   - `invalid_observation_arguments`     — `observation-eligibility.ts` B2
 *   - `unknown_or_stale_target`           — `command-job-manager.ts` C2
 *   - `terminal_target`                   — `command-job-manager.ts` C3
 *   - `absent_caller_identity`            — `command-job-manager.ts` C4
 *   - `owner_mismatch`                    — `command-job-manager.ts` C5
 *   - `deadline_expired`                  — `command-job-manager.ts` C6
 *   - `authorized_bounded_observation`    — `command-job-manager.ts` C7
 *   - `authority_predicate_absent`        — `session-runtime-orchestrator.ts` A2
 *   - `authority_predicate_threw`         — `session-runtime-orchestrator.ts` A3
 *
 * A condition that does not exist in production has no token here.
 */

/**
 * The authoritative reason a tool call was, or was not, treated as an
 * authorized bounded observation.
 */
export type LoopObservationDecisionReason =
	/** The tool call was not the observation operation at all. */
	| "non_observation_operation"
	/**
	 * The call WAS the observation operation, but its arguments are not a
	 * well-formed observation input (the production input-validation
	 * authority rejected them).
	 */
	| "invalid_observation_arguments"
	/** The target job is not in the authoritative live map (unknown / evicted / reclaimed). */
	| "unknown_or_stale_target"
	/** The target job exists but is no longer in a genuinely running state. */
	| "terminal_target"
	/** The caller supplied no usable session identity, so it can never authorize an observation. */
	| "absent_caller_identity"
	/** The target job is owned by a different session than the caller. */
	| "owner_mismatch"
	/** The target job's deadline has passed. */
	| "deadline_expired"
	/** The call WAS an authorized, bounded observation of a live, owned, in-budget running job. */
	| "authorized_bounded_observation"
	/** No authority predicate was supplied to the adjudicator at all. */
	| "authority_predicate_absent"
	/** The authority predicate threw while being consulted. */
	| "authority_predicate_threw"
	/**
	 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C2).
	 *
	 * THE AUTHORITY REFUSED AND DID NOT SAY WHY.
	 *
	 * A boolean-only authority answers "may this be observed?" and nothing
	 * else. When it answers "no", the specific condition that refused is
	 * NOT knowable from the boolean: `unknown_or_stale_target`,
	 * `terminal_target`, `owner_mismatch` and `deadline_expired` all
	 * collapse into the same `false`.
	 *
	 * It is therefore WRONG to attribute the refusal to one of those
	 * tokens on the basis of a boolean. Doing so manufactures a specific
	 * diagnosis the authority never gave and exports it as if it were
	 * authoritative. This token is the HONEST report: the refusal is
	 * real, its cause is not attributable.
	 */
	| "refusal_reason_unavailable";

/**
 * The privacy-safe operation class of the tool call being adjudicated.
 *
 * This is a CLASS LABEL, never the tool's arguments, command body, stdout,
 * stderr, credentials or model content.
 */
export type LoopObservationOperationClass = "observation" | "other";

/**
 * The requested observation mode, derived from the SHAPE of the observation
 * arguments only (never their values).
 */
export type LoopObservationRequestMode =
	| "single_read"
	| "single_wait"
	| "all_outstanding"
	| "not_applicable";

/**
 * ONE observation of the loop-adjudication decision.
 *
 * Every field is privacy-safe by construction:
 *
 *   - `reason` is a closed vocabulary token, not prose.
 *   - `jobId` is the privacy-safe job identifier the host already uses
 *     everywhere (`cmd_…`). It identifies a job, never its output.
 *   - `operationClass` is a two-valued class label.
 *   - `requestMode` is derived from the argument SHAPE only.
 *   - `jobState` is the authoritative lifecycle state of the target job.
 *
 * NO raw command body, NO raw arguments, NO stdout/stderr, NO credentials and
 * NO model content are ever carried here.
 */
export interface LoopObservationDecision {
	/** Whether the call was treated as an authorized bounded observation. */
	readonly eligible: boolean;
	/** The authoritative source-derived reason for that decision. */
	readonly reason: LoopObservationDecisionReason;
	/** The privacy-safe job identifier, when the call targeted one. */
	readonly jobId?: string;
	/** The privacy-safe operation class of the call. */
	readonly operationClass?: LoopObservationOperationClass;
	/** The requested observation mode, derived from argument shape only. */
	readonly requestMode?: LoopObservationRequestMode;
	/**
	 * The authoritative lifecycle state of the target job at decision time,
	 * when the authority observed one.
	 */
	readonly jobState?: string;
}
