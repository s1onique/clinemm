/**
 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01 — THE CONTROL-PLANE BOUND.
 *
 * WHAT THIS IS
 * ------------
 * ONE decision function that decides whether the NEXT ordinary scheduling
 * model invocation may be admitted while the task-work ledger's execution
 * quantum has NO owner.
 *
 * WHY IT EXISTS
 * -------------
 * The bounded scheduling grace (`TWL_SCHEDULING_GRACE_TURNS`) already has
 * exactly ONE consumer: `ensureInitialSchedulingOwner` performs ONE
 * host-owned continuation `select_item` when the grace elapses. That
 * continuation can be REFUSED — the PSR01 renewal gate is the same choke
 * point for host-originated and model-originated selections — and when it is
 * refused the boundary is latched (`continuationAttempted`) and never
 * retried.
 *
 * Nothing consumed that exhaustion. The runtime therefore kept issuing
 * ACTUAL model invocations with no committed owner, indefinitely, until some
 * unrelated limit stopped it. The grace governed a HOST ALLOCATION
 * attempt; it never governed an INVOCATION admission.
 *
 * WHAT IT DOES NOT DO
 * -------------------
 *   - it does NOT schedule, allocate or select anything;
 *   - it does NOT decide whether the work is progressing (no semantic
 *     progress evaluator, no private reasoning capture);
 *   - it does NOT abort a run on quantum expiry, cancel admitted work,
 *     authorize a successor run or resume anything;
 *   - it does NOT create a durable counter, a second scheduler or a second
 *     execution-ownership store: it reads the EXISTING scheduling state.
 *
 * THE CONTRACT
 * ------------
 * For one continuously observed ownerless scheduling episode:
 *
 *   once the bounded scheduling grace has elapsed AND the ONE permitted
 *   host-owned continuation attempt has failed to restore ownership, NO
 *   further ordinary scheduling model invocation is admitted while the
 *   quantum remains ownerless.
 *
 * A committed, admissible allocation ends the episode (the existing
 * `observeCommittedOwnership` already resets the boundary), so a model that
 * establishes ownership is never denied.
 *
 * DEFAULT OFF
 * -----------
 * `CLINEMM_TWL_CONTROL_PLANE_BOUND` — `1`/`true` enables the bound; every
 * other non-blank value disables it; an ABSENT or blank value falls through
 * to the disabled default. This mirrors the existing TWL switches exactly
 * (`CLINEMM_TASK_WORK_LEDGER`, `CLINEMM_TWL_SEMANTIC_ATTESTATION`,
 * `CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL`, `CLINEMM_TWL_WORK_PLANE_ADMISSION`),
 * so an isolated experiment needs no user-settings surface.
 */

import { resolveTwlCapabilityEnabledFromProfile, TWL_CONTROL_PLANE_BOUND_FEATURE_ID } from "@/sdk/dogfood-feature-activation"
import { observeTaskWorkLedgerControlPlaneExhaustion } from "./session-host"

/**
 * The stable prefix of the stop reason this module produces.
 *
 * The reason is DISTINGUISHABLE on purpose: it must never be confused with a
 * user cancellation, a provider failure or a completion, and it must never be
 * presented as an ordinary yield to the operator.
 */
export const TWL_CONTROL_PLANE_BOUND_EXHAUSTED_PREFIX = "twl_control_plane_bound_exhausted:"

/** The stable prefix of the human-readable part of the stop reason. */
const TWL_CONTROL_PLANE_BOUND_EXHAUSTED_REASON = "no_item_owns_the_execution_quantum"

/**
 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (W3.2) — the DISTINCT
 * cause of an exhaustion that had no admissible successor at all.
 *
 * The two exhaustion paths are materially different and an operator reading the
 * retained reason must be able to tell them apart with the SMALLEST existing
 * mechanism — the reason string itself, not a new phase, not a redesigned
 * header and not a new status surface:
 *
 *   - `no_item_owns_the_execution_quantum` — the one permitted host-owned
 *     continuation was ATTEMPTED and did not take ownership;
 *   - `no_admissible_successor` — there was nothing the kernel would accept, so
 *     NO continuation was even attempted.
 *
 * Both remain scheduling exhaustion, and neither may ever read as a completion,
 * a cancellation or a user handoff.
 */
const TWL_CONTROL_PLANE_BOUND_NO_SUCCESSOR_REASON = "no_admissible_successor"

/**
 * The EXPLICIT environment override.
 *
 * `1`/`true` enables the bound, every other non-blank value disables it, and
 * an ABSENT or blank value falls through to the disabled default.
 */
export function readControlPlaneBoundEnvironmentOverride(): boolean | undefined {
	const raw = process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND
	if (typeof raw !== "string") return undefined
	const value = raw.trim().toLowerCase()
	if (value.length === 0) return undefined
	if (value === "1" || value === "true") return true
	return false
}

/** The EFFECTIVE policy. The DEFAULT is DISABLED. */
export function resolveControlPlaneBoundPolicy(): { readonly enabled: boolean } {
	// ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01: the resolved dogfood profile is
	// the capability's activation authority. The EXPLICIT operator override
	// still wins (it is read FIRST), so an operator can always disable the
	// bound, and the profile only fills in the ABSENT case.
	//
	// When the profile has NOT spoken (`undefined`), the incumbent
	// env-var-only behaviour is preserved verbatim.
	const override = readControlPlaneBoundEnvironmentOverride()
	if (override !== undefined) return { enabled: override }
	const fromProfile = resolveTwlCapabilityEnabledFromProfile(TWL_CONTROL_PLANE_BOUND_FEATURE_ID)
	if (fromProfile !== undefined) return { enabled: fromProfile }
	return { enabled: false }
}

/**
 * The facts the bound decision is made from.
 *
 * Every field is OBSERVED from an existing authority. Nothing here is
 * inferred, approximated or invented.
 */
export interface TWLControlPlaneBoundInput {
	/** The host session the invocation belongs to. */
	readonly sessionId: string | undefined
	/**
	 * The exhaustion observation, or `null` when the state is UNKNOWN.
	 *
	 * An unknown observation admits the invocation: the bound may only deny
	 * on a POSITIVELY established ownerless-and-exhausted state.
	 */
	readonly exhaustion: {
		readonly activeItemId: string | null
		readonly continuationAttempted: boolean
		readonly graceElapsed: boolean
		/**
		 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (W1.3).
		 *
		 * A SEPARATE fact from `continuationAttempted`: the exhausted episode was
		 * positively established to have NO ADMISSIBLE SUCCESSOR, so no
		 * continuation was attempted because there was nothing to attempt.
		 * Without it the no-target branch either replenishes the allowance
		 * forever (the escape) or must fabricate an attempt to satisfy the old
		 * predicate (untruthful). Both are refused.
		 */
		readonly noContinuationTarget: boolean
		readonly suspended: boolean
		readonly terminal: boolean
	} | null
}

/** The bound decision for one invocation. */
export type TWLControlPlaneBoundDecision =
	| { readonly admit: true; readonly reason: string }
	| { readonly admit: false; readonly reason: string }

/**
 * Decide whether ONE ordinary scheduling model invocation may be admitted.
 *
 * A denial is produced ONLY when every one of these is positively
 * established:
 *
 *   1. the policy is enabled (default off);
 *   2. the exhaustion observation is KNOWN (an unknown state admits);
 *   3. the quantum has NO committed owner;
 *   4. the bounded scheduling grace HAS elapsed for this boundary;
 *   5. the ONE permitted host-owned continuation attempt was ALREADY made
 *      and did not restore ownership, OR the exhausted episode was
 *      POSITIVELY established to have no admissible successor at all;
 *   6. the ledger is neither suspended nor terminal.
 *
 * Everything else admits. In particular a committed allocation admits, so a
 * model that establishes ownership is never denied.
 */
export function decideControlPlaneBound(input: TWLControlPlaneBoundInput): TWLControlPlaneBoundDecision {
	if (!resolveControlPlaneBoundPolicy().enabled) return { admit: true, reason: "policy_disabled" }
	const exhaustion = input.exhaustion
	if (exhaustion === null) return { admit: true, reason: "state_unknown" }
	if (exhaustion.terminal) return { admit: true, reason: "ledger_terminal" }
	if (exhaustion.suspended) return { admit: true, reason: "ledger_suspended" }
	if (exhaustion.activeItemId !== null) return { admit: true, reason: "allocation_present" }
	if (!exhaustion.graceElapsed) return { admit: true, reason: "grace_not_elapsed" }
	// The two exhaustion FACTS are alternatives, never substitutes:
	//   - the one permitted continuation was attempted and did not take
	//     ownership;
	//   - there was no admissible successor to attempt at all.
	// Neither is inferred from the other; both are positively observed, and an
	// episode that establishes neither admits.
	if (!exhaustion.continuationAttempted && !exhaustion.noContinuationTarget) {
		return { admit: true, reason: "continuation_not_attempted" }
	}
	// The reason names WHICH exhaustion occurred, so the retained termination
	// cause is truthful without any new phase or status surface.
	const cause = exhaustion.continuationAttempted
		? TWL_CONTROL_PLANE_BOUND_EXHAUSTED_REASON
		: TWL_CONTROL_PLANE_BOUND_NO_SUCCESSOR_REASON
	return {
		admit: false,
		reason: `${TWL_CONTROL_PLANE_BOUND_EXHAUSTED_PREFIX}${cause}`,
	}
}

/**
 * Observe the exhaustion state of one session through the EXISTING host.
 *
 * Kept separate from the pure decision so the decision stays pure and
 * testable, and so the observation failure-isolates itself.
 */
export function observeControlPlaneBoundExhaustion(sessionId: string | undefined): TWLControlPlaneBoundInput["exhaustion"] {
	try {
		return observeTaskWorkLedgerControlPlaneExhaustion(sessionId)
	} catch {
		// An unreadable ledger is NOT an established ownerless state.
		return null
	}
}
