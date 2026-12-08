/**
 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W2) — the PRODUCTION
 * activation seam for the centralized feature-default registry.
 *
 * This module is the ONE place where the registry's resolved state is
 * translated into the activation decisions the existing feature
 * installation paths consume.
 *
 * WHY A SEAM
 * ----------
 * The two HEP shadows are installed through EXISTING installation paths
 * (`installHepCompactionShadow` and `installHepTwlAllocationShadow`), which
 * are called from PER-SESSION code deep inside the host layer. Those call
 * sites must not have to re-derive the profile, and they must not have to
 * know that a registry exists.
 *
 * So the activation seam RESOLVES once, at extension activation, and
 * PUBLISHES the two decisions into a module-scoped seam that the
 * installation paths read. The installation paths keep their existing
 * shape; only the decision SOURCE changes.
 *
 * `process.env` IS NEVER MUTATED. The decision is carried in a module
 * variable, not smuggled in through the environment.
 *
 * WHY THE SEAM IS SAFE WHEN UNRESOLVED
 * ------------------------------------
 * Before the activation seam runs, the seam state is UNRESOLVED. In that
 * state the installation paths fall back to their LEGACY env-var opt-in,
 * which is exactly their previous behaviour. So a caller that runs before
 * extension activation (a unit test, a tool) sees unchanged semantics, and
 * an ordinary dogfood launch — where the seam HAS run — gets the profile
 * default.
 */

import { type FeatureProfile, isDogfoodFeatureEnabled } from "./dogfood-feature-profile"
import { resolveClineMmRuntimeProfile } from "./dogfood-runtime-profile"
import { HEP_COMPACTION_SHADOW_ENV_VAR } from "./hep-compaction-shadow"
import { HEP_TWL_ALLOCATION_SHADOW_ENV_VAR } from "./hep-twl-allocation-shadow"

/**
 * The feature identity of the HEP compaction shadow in the registry.
 */
export const HEP_COMPACTION_SHADOW_FEATURE_ID = "hep-compaction-shadow"

/**
 * The feature identity of the HEP TWL allocation shadow in the registry.
 */
export const HEP_TWL_ALLOCATION_SHADOW_FEATURE_ID = "hep-twl-allocation-shadow"

/**
 * ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01 — the feature identities of the
 * DELIVERED task-work-ledger runtime capabilities.
 *
 * Each one is a mechanism with its OWN production resolver and its OWN
 * qualified operating mode. The profile makes them REACHABLE; it never
 * widens what the mechanism itself decides.
 */
export const TWL_WORK_PLANE_ADMISSION_FEATURE_ID = "twl-work-plane-admission"
export const TWL_CONTROL_PLANE_BOUND_FEATURE_ID = "twl-control-plane-bound"
export const TWL_COMPLETION_HOLD_DEAD_END_FEATURE_ID = "twl-completion-hold-dead-end"
export const TWL_PROGRESS_SENSITIVE_RENEWAL_FEATURE_ID = "twl-progress-sensitive-renewal"

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — the feature
 * identity of the DELIVERED bounded autonomous logical-request budget
 * extension capability.
 *
 * The capability is a delivered, qualified mechanism with its OWN production
 * resolver: it still decides, on its own durable committed state, whether a
 * delegated additive grant is justified. The profile makes it REACHABLE; it
 * never widens the operator's absolute authorization or the permitted tranche
 * size, which come from the operator's own resource limits.
 */
export const AUTONOMOUS_EXECUTION_RESOURCE_GRANT_FEATURE_ID = "autonomous-execution-resource-grant"

/**
 * The activation decisions the registry produced.
 *
 * `armed` is the EFFECTIVE activation decision: true when the shadow is to
 * be installed.
 */
export interface DogfoodFeatureActivationState {
	/** Whether the HEP compaction shadow is armed. */
	readonly hepCompactionShadowArmed: boolean
	/** Whether the HEP TWL allocation shadow is armed. */
	readonly hepTwlAllocationShadowArmed: boolean
	/**
	 * ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01: the EFFECTIVE activation bits of
	 * the delivered task-work-ledger capabilities.
	 *
	 * These are the RESOLVED activation decisions only. Each mechanism still
	 * decides, on its own durable state and under its own qualified mode,
	 * whether to act. A `true` here means "the capability is REACHABLE in
	 * this process", never "the capability will enforce".
	 */
	readonly twl: {
		readonly workPlaneAdmission: boolean
		readonly controlPlaneBound: boolean
		readonly completionHoldDeadEnd: boolean
		readonly progressSensitiveRenewal: boolean
	}
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02): the EFFECTIVE
	 * activation bit of the delivered bounded autonomous logical-request
	 * budget extension capability.
	 *
	 * This is the REACHABILITY decision only. It does NOT delegate a larger
	 * resource ceiling: the absolute authorization and the permitted tranche
	 * size come from the OPERATOR's own resource limits, so a dogfood launch
	 * with no operator limits grants nothing at all.
	 */
	readonly autonomousExecutionResourceGrant: boolean
	/** The active profile the decisions were resolved against. */
	readonly profile: FeatureProfile
	/** The environment variables that would arm each shadow. */
	readonly overrideEnvVars: {
		readonly hepCompactionShadow: string
		readonly hepTwlAllocationShadow: string
	}
}

/**
 * The activation state, or `undefined` when the seam has NOT been resolved
 * yet.
 *
 * `undefined` means "the registry has not spoken yet", and every consumer
 * falls back to the legacy env-var opt-in. It never means "nothing is
 * enabled".
 */
let activationState: DogfoodFeatureActivationState | undefined

/**
 * The resolved activation state, or `undefined` when unresolved.
 */
export function getDogfoodFeatureActivationState(): DogfoodFeatureActivationState | undefined {
	return activationState
}

/**
 * Resolve the registry's activation decisions and publish them.
 *
 * Called ONCE from the extension activation seam, BEFORE any session is
 * created, so every session installs its shadows from the SAME resolved
 * decision.
 *
 * It is idempotent: calling it again with the same environment produces the
 * same state, and calling it again with a different environment replaces
 * the state (which is what a test that toggles the environment needs).
 *
 * The decisions are resolved from the registry, which applies the frozen
 * precedence: an EXPLICIT operator override (including an explicit
 * disabling) beats the profile default.
 */
export function applyDogfoodFeatureActivationProfile(env: NodeJS.ProcessEnv = process.env): DogfoodFeatureActivationState {
	const profile: FeatureProfile = resolveClineMmRuntimeProfile(env) === "dogfood" ? "dogfood" : "stable"
	const state: DogfoodFeatureActivationState = {
		hepCompactionShadowArmed: isDogfoodFeatureEnabled(HEP_COMPACTION_SHADOW_FEATURE_ID, env, profile),
		hepTwlAllocationShadowArmed: isDogfoodFeatureEnabled(HEP_TWL_ALLOCATION_SHADOW_FEATURE_ID, env, profile),
		// ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01: the delivered task-work-ledger
		// capabilities are resolved through the SAME registry, so the profile
		// is their single activation authority and an explicit operator
		// override still wins over the profile default.
		twl: {
			workPlaneAdmission: isDogfoodFeatureEnabled(TWL_WORK_PLANE_ADMISSION_FEATURE_ID, env, profile),
			controlPlaneBound: isDogfoodFeatureEnabled(TWL_CONTROL_PLANE_BOUND_FEATURE_ID, env, profile),
			completionHoldDeadEnd: isDogfoodFeatureEnabled(TWL_COMPLETION_HOLD_DEAD_END_FEATURE_ID, env, profile),
			progressSensitiveRenewal: isDogfoodFeatureEnabled(TWL_PROGRESS_SENSITIVE_RENEWAL_FEATURE_ID, env, profile),
		},
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02): the
		// delivered bounded autonomous logical-request budget extension
		// capability is resolved through the SAME registry, so the profile is
		// its single activation authority and an explicit operator override
		// still wins over the profile default.
		//
		// This bit is REACHABILITY only. It does not delegate a larger
		// resource ceiling: the operator's own resource limits remain the
		// authority for the absolute authorization and the tranche size.
		autonomousExecutionResourceGrant: isDogfoodFeatureEnabled(AUTONOMOUS_EXECUTION_RESOURCE_GRANT_FEATURE_ID, env, profile),
		profile,
		overrideEnvVars: {
			hepCompactionShadow: HEP_COMPACTION_SHADOW_ENV_VAR,
			hepTwlAllocationShadow: HEP_TWL_ALLOCATION_SHADOW_ENV_VAR,
		},
	}
	activationState = state
	return state
}

/**
 * Clear the published activation state.
 *
 * It exists so a test can restore the module to its pre-activation shape.
 * It is NOT part of the production activation path.
 */
export function resetDogfoodFeatureActivationProfile(): void {
	activationState = undefined
}

/**
 * Whether the HEP compaction shadow is armed, per the resolved registry.
 *
 * When the registry has NOT spoken, this returns `undefined` so the caller
 * falls back to the legacy env-var opt-in.
 */
export function resolveHepCompactionShadowArmedFromProfile(): boolean | undefined {
	return activationState?.hepCompactionShadowArmed
}

/**
 * Whether the HEP TWL allocation shadow is armed, per the resolved registry.
 *
 * When the registry has NOT spoken, this returns `undefined` so the caller
 * falls back to the legacy env-var opt-in.
 */
export function resolveHepTwlAllocationShadowArmedFromProfile(): boolean | undefined {
	return activationState?.hepTwlAllocationShadowArmed
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — the EFFECTIVE
 * activation bit of the delivered bounded autonomous logical-request budget
 * extension capability, per the resolved registry.
 *
 * When the registry has NOT spoken this returns `undefined`, so the caller
 * falls back to its OWN incumbent behaviour. That preserves the pre-ACT
 * behaviour exactly for any caller that runs before extension activation,
 * and it is why this function is a tri-state rather than a boolean: "the
 * profile has not spoken" is NOT "the capability is off".
 *
 * WHAT THIS BIT DOES NOT DO
 * -------------------------
 * It does NOT delegate a larger resource ceiling. The absolute operator
 * authorization and the permitted tranche size are the OPERATOR's facts and
 * are read from the operator's own resource limits. Activating this
 * capability therefore makes the delegated grant REACHABLE, and nothing
 * more: with no operator resource limits there is no envelope, no delegated
 * authority, and therefore no grant.
 *
 * The mechanism's own qualified operating mode — the fresh committed
 * evidence requirement, the veto precedence, the serialization and the
 * absolute-ceiling clamp — is untouched by it.
 */
export function resolveAutonomousExecutionResourceGrantEnabledFromProfile(): boolean | undefined {
	return activationState?.autonomousExecutionResourceGrant
}

/**
 * ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01 — the EFFECTIVE activation bit of a
 * delivered task-work-ledger capability, per the resolved registry.
 *
 * When the registry has NOT spoken this returns `undefined`, so the caller
 * falls back to its OWN incumbent env-var reading. That preserves the
 * pre-ACT behaviour exactly for any caller that runs before extension
 * activation, and it is why this function is a tri-state rather than a
 * boolean: "the profile has not spoken" is NOT "the capability is off".
 *
 * The returned bit is the ACTIVATION decision only. The mechanism's own
 * qualified operating mode, safety boundary and resource ceiling are
 * untouched by it.
 */
export function resolveTwlCapabilityEnabledFromProfile(featureId: string): boolean | undefined {
	const twl = activationState?.twl
	if (twl === undefined) return undefined
	switch (featureId) {
		case TWL_WORK_PLANE_ADMISSION_FEATURE_ID:
			return twl.workPlaneAdmission
		case TWL_CONTROL_PLANE_BOUND_FEATURE_ID:
			return twl.controlPlaneBound
		case TWL_COMPLETION_HOLD_DEAD_END_FEATURE_ID:
			return twl.completionHoldDeadEnd
		case TWL_PROGRESS_SENSITIVE_RENEWAL_FEATURE_ID:
			return twl.progressSensitiveRenewal
		default:
			return undefined
	}
}
