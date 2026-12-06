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
 */
export interface AuthorizedBoundedObservationAuthority {
	isAuthorizedBoundedObservationTarget(jobId: string, ownerSessionId: string | undefined): boolean
}

/** The predicate shape consumed by the SDK core. */
export interface ObservationEligibility {
	isAuthorizedBoundedObservation: (call: ObservationEligibilityCall) => boolean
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
	return {
		isAuthorizedBoundedObservation: (call: ObservationEligibilityCall): boolean => {
			if (call.name !== OBSERVATION_TOOL_NAME) {
				return false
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
			try {
				observedJobId = readStatusInput(call.input).jobId
			} catch {
				// A malformed observation is NOT eligible. It stays an
				// ordinary repeated call.
				return false
			}
			// An absent session identity can never authorize an observation;
			// the manager fails closed on it.
			return commandJobManager.isAuthorizedBoundedObservationTarget(observedJobId, sessionId)
		},
	}
}
