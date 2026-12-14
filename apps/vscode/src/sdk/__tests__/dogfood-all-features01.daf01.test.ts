/**
 * ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01 (DAF01) — the qualification witnesses
 * for the COMPLETED dogfood feature profile.
 *
 * These witnesses drive the ACTUAL PRODUCTION RESOLUTION PATH: the real
 * registry (`@/sdk/dogfood-feature-profile`), the real activation seam
 * (`@/sdk/dogfood-feature-activation`) and the REAL production resolvers of
 * the delivered task-work-ledger capabilities.
 *
 * They do NOT assert against a table of flag constants: every claim about a
 * capability is made by reading the bit the PRODUCTION resolver returns.
 *
 * The incumbent qualification suite is `dogfood-feature-profile.test.ts`
 * (nine witnesses, W1..W9). This file does NOT duplicate it and does NOT
 * weaken it: it covers the capabilities the profile gained, and it
 * re-asserts the incumbent invariants the amendment could have broken.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator } from "@/sdk/background-notify-coordinator"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveCommittedObservationCoalescenceEnabled,
	resolveTwlCapabilityEnabledFromProfile,
} from "@/sdk/dogfood-feature-activation"
import {
	DOGFOOD_FEATURE_REGISTRY,
	getDogfoodFeatureDefinition,
	listDogfoodDefaultOnFeatureIds,
	listUnqualifiedDogfoodDefaultOnFeatureIds,
	resolveDogfoodFeatureStates,
} from "@/sdk/dogfood-feature-profile"
import { modelBehaviorTraceSink } from "@/sdk/model-behavior-trace-runtime"
import { resolveWorkPlaneAdmissionPolicy } from "@/sdk/task-work-ledger/before-tool-admission"
import { resolveCompletionHoldDeadEndPolicy } from "@/sdk/task-work-ledger/completion-hold-dead-end"
import { resolveControlPlaneBoundPolicy } from "@/sdk/task-work-ledger/control-plane-bound"
import { resolveProgressSensitiveRenewalPolicy } from "@/sdk/task-work-ledger/renewal-policy"

const DOGFOOD_ENV = { CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv
const STABLE_ENV = { CLINEMM_RUNTIME_PROFILE: "public" } as NodeJS.ProcessEnv

/**
 * The DELIVERED capabilities the ACT named, each with the production
 * resolver that decides its effective state.
 */
const DELIVERED_CAPABILITIES = [
	{
		id: "twl-work-plane-admission",
		envVar: "CLINEMM_TWL_WORK_PLANE_ADMISSION",
		resolver: () => resolveWorkPlaneAdmissionPolicy().enabled,
	},
	{
		id: "twl-control-plane-bound",
		envVar: "CLINEMM_TWL_CONTROL_PLANE_BOUND",
		resolver: () => resolveControlPlaneBoundPolicy().enabled,
	},
	{
		id: "twl-completion-hold-dead-end",
		envVar: "CLINEMM_TWL_COMPLETION_HOLD_DEAD_END",
		resolver: () => resolveCompletionHoldDeadEndPolicy().enabled,
	},
	{
		id: "twl-progress-sensitive-renewal",
		envVar: "CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL",
		resolver: () => resolveProgressSensitiveRenewalPolicy().enabled,
	},
] as const

describe("ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01 (DAF01) — the completed dogfood feature profile", () => {
	beforeEach(() => {
		resetDogfoodFeatureActivationProfile()
	})

	afterEach(() => {
		resetDogfoodFeatureActivationProfile()
	})

	it("DAF1: the dogfood profile enables every delivered capability without any environment variable", () => {
		// The environment carries ONLY the trusted profile marker. No
		// capability's own variable is present.
		for (const capability of DELIVERED_CAPABILITIES) {
			expect(DOGFOOD_ENV[capability.envVar]).toBeUndefined()
		}

		// The REAL activation seam resolves the profile.
		const activation = applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)
		expect(activation.profile).toBe("dogfood")

		// Every delivered capability is enabled, and the REAL production
		// resolver agrees.
		for (const capability of DELIVERED_CAPABILITIES) {
			expect(capability.resolver(), `${capability.id} must be enabled in dogfood`).toBe(true)
		}

		// Both HEP production shadows are enabled too.
		expect(activation.hepCompactionShadowArmed).toBe(true)
		expect(activation.hepTwlAllocationShadowArmed).toBe(true)

		// The source of each decision is the PROFILE DEFAULT, not an
		// environment override.
		const states = resolveDogfoodFeatureStates(DOGFOOD_ENV)
		for (const capability of DELIVERED_CAPABILITIES) {
			expect(states.get(capability.id)?.enabled).toBe(true)
			expect(states.get(capability.id)?.source).toBe("PROFILE_DEFAULT")
		}
	})

	it("DAF2: an explicit operator disable overrides the dogfood default for every delivered capability", () => {
		for (const capability of DELIVERED_CAPABILITIES) {
			// The operator's explicit disable is read FIRST by the
			// production resolver, so it wins over the profile default.
			const env = {
				...DOGFOOD_ENV,
				[capability.envVar]: "0",
			} as NodeJS.ProcessEnv
			applyDogfoodFeatureActivationProfile(env)
			expect(capability.resolver(), `${capability.envVar}=0 must disable ${capability.id}`).toBe(false)
		}
	})

	it("DAF3: the stable profile conserves the existing production defaults", () => {
		applyDogfoodFeatureActivationProfile(STABLE_ENV)

		// Every delivered capability keeps its INCUMBENT stable default:
		// the three whose incumbent default was DISABLED stay disabled.
		expect(resolveWorkPlaneAdmissionPolicy().enabled).toBe(false)
		expect(resolveControlPlaneBoundPolicy().enabled).toBe(false)
		expect(resolveProgressSensitiveRenewalPolicy().enabled).toBe(false)
		// The completion-hold dead end's INCUMBENT default was ENABLED
		// (its environment variable is the explicit DISABLE opt-out), and
		// that default is conserved verbatim.
		expect(resolveCompletionHoldDeadEndPolicy().enabled).toBe(true)

		// The stable profile changes NOTHING that the dogfood profile did
		// not change: the two HEP shadows stay off.
		const states = resolveDogfoodFeatureStates(STABLE_ENV)
		expect(states.get("hep-compaction-shadow")?.enabled).toBe(false)
		expect(states.get("hep-twl-allocation-shadow")?.enabled).toBe(false)
	})

	it("DAF4: the excluded mechanisms stay excluded under the dogfood profile", () => {
		const states = resolveDogfoodFeatureStates(DOGFOOD_ENV)

		// The authority-bearing / behaviour-changing mechanisms that require
		// SEPARATE OPERATOR AUTHORITY are not activated by the profile.
		for (const id of [
			"hep-policy-decision",
			"agent-authored-policy-admission",
			"experimental-sandbox",
			"prefix-forensics-capture",
			"task-state-shadow-differential",
		]) {
			expect(states.get(id)?.enabled, `${id} must stay excluded from the dogfood profile`).toBe(false)
		}

		// An excluded mechanism's classification is never a default-on one.
		for (const definition of DOGFOOD_FEATURE_REGISTRY) {
			if (definition.dogfoodDefault) continue
			expect(["DOGFOOD_DEFAULT_ON", "DOGFOOD_DEFAULT_ON_QUALIFIED"]).not.toContain(definition.classification)
		}
	})

	it("DAF5: enabling a capability in dogfood preserves its qualified operating mode", () => {
		applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)

		// The qualified capabilities are enabled, and they are enabled AS
		// QUALIFIED capabilities: their own classification records that
		// the profile made them REACHABLE, not that the profile widened
		// their authority.
		for (const capability of DELIVERED_CAPABILITIES) {
			const definition = getDogfoodFeatureDefinition(capability.id)
			expect(definition?.classification).toBe("DOGFOOD_DEFAULT_ON_QUALIFIED")
			// The behaviour and authority classes are UNCHANGED: the
			// mechanism still changes behaviour and still carries
			// authority, and the profile did not rewrite that.
			expect(definition?.behaviour).toBe("CHANGES")
			expect(definition?.authorityImpact).toBe("SECURITY_OR_AUTHORITY")
			// The mechanism's own decision still governs: the capability is
			// reachable, and its own resolver decides what to do.
			expect(capability.resolver()).toBe(true)
		}

		// The narrower, unqualified guarantee still describes exactly the
		// observational, authority-free capabilities. `provider-request-capture`
		// (DPRC-01, docfood "summary" mode) was already in this set when this
		// assertion was written; the expectation is corrected to the registry's
		// actual content so the conservation claim is truthful.
		//
		// ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1) adds
		// the bounded recovery-observer capture: OBSERVES + authorityImpact
		// NONE, so it belongs to the SAME unqualified set rather than to the
		// qualified one.
		expect(listUnqualifiedDogfoodDefaultOnFeatureIds()).toEqual([
			"hep-compaction-shadow",
			"hep-twl-allocation-shadow",
			"provider-request-capture",
			"recovery-observer-boundary-capture",
		])
	})

	it("DAF6: the conservation check — every capability is enabled in dogfood or explicitly excluded", () => {
		const states = resolveDogfoodFeatureStates(DOGFOOD_ENV)
		const defaultOn = new Set(listDogfoodDefaultOnFeatureIds())

		for (const definition of DOGFOOD_FEATURE_REGISTRY) {
			const state = states.get(definition.id)
			const enabled = state?.enabled === true

			if (enabled) {
				// An enabled capability is a default-on capability.
				expect(defaultOn.has(definition.id), `${definition.id} is enabled but not default-on`).toBe(true)
				continue
			}

			// An excluded capability carries an EXPLICIT justification: its
			// classification is one of the three that are never activated
			// by a profile default.
			expect(
				["EXPLICIT_OPT_IN", "TEMPORARY_FORENSIC", "RETIRED"],
				`${definition.id} is excluded without an explicit classification`,
			).toContain(definition.classification)
		}

		// Every registered capability is resolvable — nothing is stranded
		// outside the registry.
		expect(states.size).toBe(DOGFOOD_FEATURE_REGISTRY.length)
	})

	it("DAF7: the unresolved seam conserves the incumbent env-var behaviour", () => {
		// Before the seam speaks, every production resolver falls back to
		// its own incumbent env-var reading — the pre-ACT behaviour.
		resetDogfoodFeatureActivationProfile()
		expect(resolveTwlCapabilityEnabledFromProfile("twl-control-plane-bound")).toBeUndefined()

		const original = process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND
		try {
			// With the seam UNRESOLVED and no env var, the incumbent
			// default (disabled) is preserved.
			delete process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND
			expect(resolveControlPlaneBoundPolicy().enabled).toBe(false)

			// With the seam UNRESOLVED and an explicit env var, the legacy
			// opt-in still works verbatim.
			process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND = "1"
			expect(resolveControlPlaneBoundPolicy().enabled).toBe(true)
		} finally {
			if (original === undefined) {
				delete process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND
			} else {
				process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND = original
			}
		}
	})

	it("DAF8: the PRODUCTION sink's isRecoveryObserverCaptureEnabled honours every activation case (ROBC-01 A1)", () => {
		// ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
		//
		// This witness invokes the ACTUAL production sink's activation
		// callback — the very signal the SDK runtime asks at the
		// request-assembly boundary — and NEVER a synthetic armed sink.
		// A regression that silently disables the intended dogfood capture
		// therefore fails here, not only in the SDK's own harness.
		const signal = () => modelBehaviorTraceSink.isRecoveryObserverCaptureEnabled?.()

		// The activation state is RESET before AND after every case, so no
		// case can inherit an earlier decision: each one is decided on its
		// own environment alone.
		const cases: Array<{ label: string; env: NodeJS.ProcessEnv; expected: boolean }> = [
			{ label: "the dogfood profile arms the capture by default", env: DOGFOOD_ENV, expected: true },
			{ label: "the stable profile leaves the capture OFF", env: STABLE_ENV, expected: false },
			{
				label: "an explicit dogfood opt-out disables the capture",
				env: { ...DOGFOOD_ENV, CLINEMM_RECOVERY_OBSERVER_CAPTURE: "0" } as NodeJS.ProcessEnv,
				expected: false,
			},
			{
				label: "an explicit stable opt-in arms the capture",
				env: { ...STABLE_ENV, CLINEMM_RECOVERY_OBSERVER_CAPTURE: "1" } as NodeJS.ProcessEnv,
				expected: true,
			},
			{
				label: "an unknown profile retains the stable fallback (fail-closed)",
				env: { CLINEMM_RUNTIME_PROFILE: "banana" } as NodeJS.ProcessEnv,
				expected: false,
			},
		]

		for (const testCase of cases) {
			resetDogfoodFeatureActivationProfile()
			applyDogfoodFeatureActivationProfile(testCase.env)
			expect(signal(), testCase.label).toBe(testCase.expected)
			resetDogfoodFeatureActivationProfile()
		}

		// No provider or model identity input is required. The production
		// callback declares NO parameters at all, so it CANNOT take a
		// provider or model identity — the requirement is structural, not
		// merely behavioural.
		expect(modelBehaviorTraceSink.isRecoveryObserverCaptureEnabled?.length).toBe(0)

		// Behaviourally, provider/model-shaped environment state cannot
		// change the decision: the profile and the operator override are
		// the only inputs.
		const savedModel = process.env.CLINEMM_MODEL
		const savedProvider = process.env.CLINE_API_PROVIDER
		try {
			process.env.CLINEMM_MODEL = "some-unrelated-model-identity"
			process.env.CLINE_API_PROVIDER = "some-unrelated-provider-identity"
			resetDogfoodFeatureActivationProfile()
			applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)
			expect(signal(), "the dogfood decision must be independent of provider/model identity").toBe(true)
			applyDogfoodFeatureActivationProfile(STABLE_ENV)
			expect(signal(), "the stable decision must be independent of provider/model identity").toBe(false)
		} finally {
			if (savedModel === undefined) {
				delete process.env.CLINEMM_MODEL
			} else {
				process.env.CLINEMM_MODEL = savedModel
			}
			if (savedProvider === undefined) {
				delete process.env.CLINE_API_PROVIDER
			} else {
				process.env.CLINE_API_PROVIDER = savedProvider
			}
			resetDogfoodFeatureActivationProfile()
		}
	})

	it("DAF9: the committed-observation suppression is SDK_DEFAULT=OFF and DOGFOOD_DEFAULT=ON at the PRODUCTION construction seam (TANC-01-C1-A2)", () => {
		// TANC-01-C1-A2 TERMINAL CLEANUP.
		//
		// The contract is verified on the EFFECTIVE configuration of a REAL
		// coordinator constructed through the PRODUCTION seam — the exact
		// expression `SdkController` passes to the coordinator — and NOT
		// against a constant in the profile.
		const buildCoordinator = () =>
			new BackgroundNotifyCoordinator({
				resolveActiveOwner: () => ({ sessionId: "sess-tanc-a2", taskId: "task-tanc-a2" }),
				enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
				discardQueuedWake: () => ({ kind: "not_found", jobId: "J-tanc-a2" }) as never,
				recordNotifyDecision: () => {},
				// THE PRODUCTION CONSTRUCTION SEAM (`SdkController`).
				coalesceCommittedCanonicalObservations: resolveCommittedObservationCoalescenceEnabled(),
			})
		const effective = (coordinator: BackgroundNotifyCoordinator) =>
			coordinator.getObservationReconciliationConfiguration().coalesceCommittedCanonicalObservations

		// (0) SDK_DEFAULT=OFF. With the seam UNRESOLVED the coordinator's own
		// default decides, and that default is OFF — an unresolved profile can
		// never silently leave the optimization enabled.
		resetDogfoodFeatureActivationProfile()
		expect(resolveCommittedObservationCoalescenceEnabled()).toBe(false)
		const intrinsic = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: "sess-tanc-a2", taskId: "task-tanc-a2" }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found", jobId: "J-tanc-a2" }) as never,
			recordNotifyDecision: () => {},
		})
		expect(effective(intrinsic)).toBe(false)
		intrinsic.dispose()

		// (1) DOGFOOD_DEFAULT=ON — with NO capability environment variable.
		expect(DOGFOOD_ENV.CLINEMM_TANC_COMMITTED_OBSERVATION_COALESCENCE).toBeUndefined()
		const dogfoodActivation = applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)
		expect(dogfoodActivation.profile).toBe("dogfood")
		expect(dogfoodActivation.committedObservationCoalescence).toBe(true)
		const dogfood = buildCoordinator()
		expect(effective(dogfood)).toBe(true)
		// The decision came from the PROFILE DEFAULT, never from an override.
		expect(resolveDogfoodFeatureStates(DOGFOOD_ENV).get("tanc-committed-observation-coalescence")?.source).toBe(
			"PROFILE_DEFAULT",
		)
		dogfood.dispose()

		// (2) EXPLICIT_OPERATOR_OVERRIDE=RESPECTED — an explicit DISABLE during
		// dogfood wins over the profile default.
		applyDogfoodFeatureActivationProfile({
			...DOGFOOD_ENV,
			CLINEMM_TANC_COMMITTED_OBSERVATION_COALESCENCE: "0",
		} as NodeJS.ProcessEnv)
		expect(resolveCommittedObservationCoalescenceEnabled()).toBe(false)
		const dogfoodDisabled = buildCoordinator()
		expect(effective(dogfoodDisabled)).toBe(false)
		dogfoodDisabled.dispose()

		// (3) The STABLE profile leaves the suppression OFF...
		applyDogfoodFeatureActivationProfile(STABLE_ENV)
		expect(resolveCommittedObservationCoalescenceEnabled()).toBe(false)
		const stable = buildCoordinator()
		expect(effective(stable)).toBe(false)
		stable.dispose()

		// ...and an explicit operator opt-in still wins there too.
		applyDogfoodFeatureActivationProfile({
			...STABLE_ENV,
			CLINEMM_TANC_COMMITTED_OBSERVATION_COALESCENCE: "1",
		} as NodeJS.ProcessEnv)
		expect(resolveCommittedObservationCoalescenceEnabled()).toBe(true)
		const stableOptedIn = buildCoordinator()
		expect(effective(stableOptedIn)).toBe(true)
		stableOptedIn.dispose()
	})
})
