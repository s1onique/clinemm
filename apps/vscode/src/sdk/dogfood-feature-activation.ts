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
