/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — the DOGFOOD
 * REGISTRATION witness.
 *
 * It proves the delivered AER capability is registered in the CENTRALIZED,
 * TYPED dogfood feature registry and is enabled in the dogfood profile
 * WITHOUT any feature-specific environment variable, while the feature's
 * activation does NOT itself delegate a larger resource ceiling.
 */

import { describe, expect, it } from "vitest"
import {
	AUTONOMOUS_EXECUTION_RESOURCE_GRANT_FEATURE_ID,
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveAutonomousExecutionResourceGrantEnabledFromProfile,
} from "./dogfood-feature-activation"
import {
	DOGFOOD_FEATURE_REGISTRY,
	getDogfoodFeatureDefinition,
	isDogfoodFeatureEnabled,
	listDogfoodDefaultOnFeatureIds,
} from "./dogfood-feature-profile"

const DOGFOOD_ENV = { CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv

describe("AER-02 — the dogfood registration of the bounded additive grant", () => {
	it("is REGISTERED in the centralized typed registry", () => {
		const definition = getDogfoodFeatureDefinition(AUTONOMOUS_EXECUTION_RESOURCE_GRANT_FEATURE_ID)
		expect(definition).toBeDefined()
		// It is a DELIVERED, QUALIFIED capability: it CHANGES behaviour and
		// carries authority, so it is NOT the unqualified default-on class.
		expect(definition?.classification).toBe("DOGFOOD_DEFAULT_ON_QUALIFIED")
		expect(definition?.behaviour).toBe("CHANGES")
		expect(definition?.authorityImpact).toBe("SECURITY_OR_AUTHORITY")
		expect(definition?.dogfoodDefault).toBe(true)
		expect(definition?.stableDefault).toBe(false)
		// The identity is unique in the registry.
		expect(
			DOGFOOD_FEATURE_REGISTRY.filter((entry) => entry.id === AUTONOMOUS_EXECUTION_RESOURCE_GRANT_FEATURE_ID),
		).toHaveLength(1)
	})

	it("is enabled in the dogfood profile WITHOUT any feature-specific env var", () => {
		// No CLINEMM_AUTONOMOUS_EXECUTION_RESOURCE_GRANT is set at all.
		expect(DOGFOOD_ENV.CLINEMM_AUTONOMOUS_EXECUTION_RESOURCE_GRANT).toBeUndefined()
		expect(isDogfoodFeatureEnabled(AUTONOMOUS_EXECUTION_RESOURCE_GRANT_FEATURE_ID, DOGFOOD_ENV, "dogfood")).toBe(true)
		// It is in the authoritative default-on list.
		expect(listDogfoodDefaultOnFeatureIds()).toContain(AUTONOMOUS_EXECUTION_RESOURCE_GRANT_FEATURE_ID)
	})

	it("the activation seam publishes the bit, and the stable profile stays off", () => {
		resetDogfoodFeatureActivationProfile()
		const dogfood = applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)
		expect(dogfood.autonomousExecutionResourceGrant).toBe(true)
		expect(resolveAutonomousExecutionResourceGrantEnabledFromProfile()).toBe(true)

		resetDogfoodFeatureActivationProfile()
		const stable = applyDogfoodFeatureActivationProfile({} as NodeJS.ProcessEnv)
		expect(stable.autonomousExecutionResourceGrant).toBe(false)
		expect(resolveAutonomousExecutionResourceGrantEnabledFromProfile()).toBe(false)
		resetDogfoodFeatureActivationProfile()
	})

	it("an EXPLICIT operator override still wins over the profile default", () => {
		resetDogfoodFeatureActivationProfile()
		const disabled = applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_AUTONOMOUS_EXECUTION_RESOURCE_GRANT: "0",
		} as NodeJS.ProcessEnv)
		expect(disabled.autonomousExecutionResourceGrant).toBe(false)
		resetDogfoodFeatureActivationProfile()
	})

	it("the activation does NOT delegate a larger resource ceiling", () => {
		// The registry entry carries NO resource figures at all: the absolute
		// authorization and the permitted tranche size are the OPERATOR's
		// facts, read from the operator's own resource limits.
		const definition = getDogfoodFeatureDefinition(AUTONOMOUS_EXECUTION_RESOURCE_GRANT_FEATURE_ID)
		const serialized = JSON.stringify(definition)
		expect(serialized).not.toContain("512")
		expect(serialized).not.toContain("1024")
		expect(serialized).not.toContain("128")
		expect(serialized).not.toContain("maxLogicalRequests")
		expect(serialized).not.toContain("trancheSize")
	})
})
