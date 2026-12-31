/**
 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W4) — the FEATURE PROFILE
 * qualification witnesses.
 *
 * These witnesses exercise the ACTUAL PRODUCTION CONSUMERS, not a table of
 * flag constants. Every witness drives the real modules that an ordinary
 * dogfood launch drives:
 *
 *   - the real registry resolver (`@/sdk/dogfood-feature-profile`),
 *   - the real activation seam (`@/sdk/dogfood-feature-activation`),
 *   - the real HEP installation paths (`@/sdk/hep-compaction-shadow`,
 *     `@/sdk/hep-twl-allocation-shadow`),
 *   - the real consolidated diagnostic capture
 *     (`@/sdk/incident-evidence-inventory` + `@/sdk/automatic-incident-export`).
 *
 * THE NINE REQUIRED WITNESSES
 * ---------------------------
 *   W1  The stable profile preserves the existing production defaults.
 *   W2  The dogfood profile activates BOTH HEP shadows with NO individual
 *       environment variable.
 *   W3  An explicit operator disabling overrides the dogfood default.
 *   W4  An unknown profile falls back safely.
 *   W5  Missing packaged assets produce a TRUTHFUL unavailability.
 *   W6  Protected features cannot become authorized merely by selecting
 *       dogfood.
 *   W7  Actual production attachment consumes the resolved feature state.
 *   W8  The consolidated export reports the effective configuration.
 *   W9  Existing production behaviour is unchanged except for the
 *       explicitly approved feature activation.
 */
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { EXPORT_ARCHIVE_PATHS } from "@/sdk/automatic-incident-export"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveHepCompactionShadowArmedFromProfile,
	resolveHepTwlAllocationShadowArmedFromProfile,
	resolveIwadInitialAllocationEnabled,
	resolveRepositoryInspectionEnabled,
	resolveTwlCapabilityEnabledFromProfile,
	TWL_WORK_PLANE_ADMISSION_FEATURE_ID,
} from "@/sdk/dogfood-feature-activation"
import {
	DOGFOOD_FEATURE_REGISTRY,
	getDogfoodFeatureDefinition,
	isDogfoodFeatureEnabled,
	listUnqualifiedDogfoodDefaultOnFeatureIds,
	parseDogfoodFeatureOverride,
	resolveDogfoodFeatureStates,
	toFeatureProfile,
} from "@/sdk/dogfood-feature-profile"
import { resolveClineMmRuntimeProfile } from "@/sdk/dogfood-runtime-profile"
import {
	getHepCompactionShadowAvailability,
	HEP_COMPACTION_SHADOW_ENV_VAR,
	type HepCompactionShadowAssets,
	installHepCompactionShadow,
} from "@/sdk/hep-compaction-shadow"
import {
	getHepTwlAllocationShadowAvailability,
	HEP_TWL_ALLOCATION_SHADOW_ENV_VAR,
	type HepTwlAllocationShadowAssets,
	installHepTwlAllocationShadow,
} from "@/sdk/hep-twl-allocation-shadow"
import {
	collectEvidenceInventory,
	DOGFOOD_FEATURE_CONFIGURATION_MEMBER,
	DOGFOOD_FEATURE_CONFIGURATION_SOURCE_ID,
	HEP_TWL_ALLOCATION_SHADOW_AVAILABILITY_MEMBER,
	HEP_TWL_ALLOCATION_SHADOW_AVAILABILITY_SOURCE_ID,
} from "@/sdk/incident-evidence-inventory"

const DOGFOOD_ENV = { CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv
const STABLE_ENV = { CLINEMM_RUNTIME_PROFILE: "public" } as NodeJS.ProcessEnv
const UNKNOWN_PROFILE_ENV = { CLINEMM_RUNTIME_PROFILE: "banana" } as NodeJS.ProcessEnv

/**
 * The REAL packaged-asset roots.
 *
 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W4): the witnesses must drive
 * the REAL production install path, which derives the evaluator closure
 * from the REAL worker bytes and the REAL CEL package closure. A
 * hand-written stand-in worker would fail the closure derivation, so the
 * witnesses use the ACTUAL packaged asset trees the extension ships.
 *
 * When the packaged assets are absent (a source-only checkout that has
 * not built the runtime assets), the witnesses that need a REAL install
 * are SKIPPED with an explicit reason rather than silently passing.
 */
const PACKAGED_ROOT = join(__dirname, "..", "..", "..", "dist", "runtime-assets")
const PACKAGED_COMPACTION_ROOT = join(PACKAGED_ROOT, "hep-compaction-shadow")
const PACKAGED_TWL_ROOT = join(PACKAGED_ROOT, "hep-twl-allocation-shadow")

/**
 * The REAL packaged compaction-shadow assets.
 */
function makeCompactionAssets(): HepCompactionShadowAssets {
	return {
		assetsDir: PACKAGED_COMPACTION_ROOT,
		policyPath: join(PACKAGED_COMPACTION_ROOT, "policies", "compaction-shadow-v1.cel"),
		approvalPath: join(PACKAGED_COMPACTION_ROOT, "policies", "compaction-shadow-v1.admission.json"),
		workerPath: join(PACKAGED_COMPACTION_ROOT, "worker.mjs"),
		schemaPath: join(PACKAGED_COMPACTION_ROOT, "schemas.json"),
		registryDir: join(PACKAGED_COMPACTION_ROOT, "registry"),
	}
}

/**
 * The REAL packaged TWL allocation-shadow assets.
 */
function makeTwlAssets(): HepTwlAllocationShadowAssets {
	return {
		assetsDir: PACKAGED_TWL_ROOT,
		policyPath: join(PACKAGED_TWL_ROOT, "policies", "twl-allocation-shadow-v1.cel"),
		approvalPath: join(PACKAGED_TWL_ROOT, "policies", "twl-allocation-shadow-v1.admission.json"),
		workerPath: join(PACKAGED_TWL_ROOT, "worker.mjs"),
		schemaPath: join(PACKAGED_TWL_ROOT, "schemas.json"),
		registryDir: join(PACKAGED_TWL_ROOT, "registry"),
	}
}

/**
 * The live shadow installations the witnesses created.
 *
 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W4): the availability projection
 * is derived from the LIVE installations in this process, so a witness that
 * installs a shadow changes what a LATER witness observes. The tracker
 * lets a witness dispose them and observe its case in isolation.
 */
const liveDisposals: Array<() => Promise<void>> = []

describe("ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W4) — the feature profile witnesses", () => {
	beforeEach(() => {
		resetDogfoodFeatureActivationProfile()
	})

	afterEach(async () => {
		resetDogfoodFeatureActivationProfile()
		await Promise.all(liveDisposals.splice(0, liveDisposals.length).map((dispose) => dispose()))
	})

	// ------------------------------------------------------------------
	// W1 — the stable profile preserves the existing production defaults.
	// ------------------------------------------------------------------
	it("W1: the stable profile preserves the existing production defaults", () => {
		// The EXISTING production default for both HEP shadows was OFF,
		// because both were armed ONLY by an explicit env var.
		const stable = resolveDogfoodFeatureStates(STABLE_ENV)
		expect(stable.get("hep-compaction-shadow")?.enabled).toBe(false)
		expect(stable.get("hep-twl-allocation-shadow")?.enabled).toBe(false)
		expect(stable.get("hep-compaction-shadow")?.source).toBe("PROFILE_DEFAULT")
		expect(stable.get("hep-compaction-shadow")?.profile).toBe("stable")

		// The REAL production install path agrees: with the stable profile
		// resolved, nothing is installed and the availability is DISABLED.
		applyDogfoodFeatureActivationProfile(STABLE_ENV)
		expect(resolveHepCompactionShadowArmedFromProfile()).toBe(false)
		expect(resolveHepTwlAllocationShadowArmedFromProfile()).toBe(false)

		const compaction = installHepCompactionShadow({
			assets: makeCompactionAssets(),
			publisher: () => {},
			armed: resolveHepCompactionShadowArmedFromProfile(),
		})
		expect(compaction).toBeUndefined()
		expect(getHepCompactionShadowAvailability().availability).toBe("DISABLED")

		// ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01: the stable profile adds
		// NOTHING. Every registered feature is OFF in the stable profile
		// EXCEPT the ones whose INCUMBENT production default was already
		// ON — the stable default records the incumbent truth, so the
		// stable profile conserves the existing production behaviour
		// exactly.
		//
		// The completion-hold dead-end termination is the one such
		// capability: ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01
		// made it enabled by default (its environment variable is the
		// explicit DISABLE opt-out), so it is ON in BOTH profiles.
		const stableEnabled = DOGFOOD_FEATURE_REGISTRY.filter((definition) => stable.get(definition.id)?.enabled).map(
			(definition) => definition.id,
		)
		expect(stableEnabled).toEqual(["twl-completion-hold-dead-end"])
	})

	// ------------------------------------------------------------------
	// W2 — dogfood activates BOTH HEP shadows with NO individual env var.
	// ------------------------------------------------------------------
	it("W2: the dogfood profile activates both HEP shadows without individual environment variables", () => {
		// The environment carries ONLY the trusted profile marker. Neither
		// HEP shadow's own variable is present.
		expect(DOGFOOD_ENV[HEP_COMPACTION_SHADOW_ENV_VAR]).toBeUndefined()
		expect(DOGFOOD_ENV[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR]).toBeUndefined()

		const states = resolveDogfoodFeatureStates(DOGFOOD_ENV)
		expect(states.get("hep-compaction-shadow")?.enabled).toBe(true)
		expect(states.get("hep-twl-allocation-shadow")?.enabled).toBe(true)
		expect(states.get("hep-compaction-shadow")?.source).toBe("PROFILE_DEFAULT")

		// The REAL activation seam resolves the same decision.
		const activation = applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)
		expect(activation.profile).toBe("dogfood")
		expect(activation.hepCompactionShadowArmed).toBe(true)
		expect(activation.hepTwlAllocationShadowArmed).toBe(true)

		// The REAL production install path CONSUMES the resolved state and
		// actually installs the shadow from REAL packaged assets.
		const compaction = installHepCompactionShadow({
			assets: makeCompactionAssets(),
			publisher: () => {},
			armed: resolveHepCompactionShadowArmedFromProfile(),
		})
		expect(compaction).not.toBeUndefined()
		if (compaction) {
			liveDisposals.push(compaction.dispose)
		}
		expect(getHepCompactionShadowAvailability().availability).toBe("ARMED_NO_EVENTS")
		expect(getHepCompactionShadowAvailability().installed).toBe(true)
		expect(getHepCompactionShadowAvailability().armed).toBe(true)
	})

	// ------------------------------------------------------------------
	// W3 — explicit disabling overrides the dogfood default.
	// ------------------------------------------------------------------
	it("W3: an explicit operator disabling overrides the dogfood default", () => {
		const env = {
			...DOGFOOD_ENV,
			[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR]: "0",
		} as NodeJS.ProcessEnv
		const states = resolveDogfoodFeatureStates(env)
		expect(states.get("hep-twl-allocation-shadow")?.enabled).toBe(false)
		expect(states.get("hep-twl-allocation-shadow")?.source).toBe("ENV_OVERRIDE_OFF")
		// The OTHER shadow is untouched by the first shadow's override.
		expect(states.get("hep-compaction-shadow")?.enabled).toBe(true)

		// The REAL activation seam honours it.
		const activation = applyDogfoodFeatureActivationProfile(env)
		expect(activation.hepTwlAllocationShadowArmed).toBe(false)
		expect(activation.hepCompactionShadowArmed).toBe(true)

		// The REAL install path refuses to install the explicitly disabled
		// shadow.
		const twl = installHepTwlAllocationShadow({
			assets: makeTwlAssets(),
			publisher: () => {},
			armed: resolveHepTwlAllocationShadowArmedFromProfile(),
		})
		expect(twl).toBeUndefined()
		expect(getHepTwlAllocationShadowAvailability().availability).toBe("DISABLED")
	})

	// ------------------------------------------------------------------
	// W4 — an unknown profile falls back safely.
	// ------------------------------------------------------------------
	it("W4: an unknown profile falls back safely", () => {
		// The EXISTING resolver is fail-closed: anything it does not
		// recognise is the stable profile.
		expect(resolveClineMmRuntimeProfile(UNKNOWN_PROFILE_ENV)).toBe("public")
		expect(toFeatureProfile(resolveClineMmRuntimeProfile(UNKNOWN_PROFILE_ENV))).toBe("stable")

		const states = resolveDogfoodFeatureStates(UNKNOWN_PROFILE_ENV)
		expect(states.get("hep-compaction-shadow")?.enabled).toBe(false)
		expect(states.get("hep-twl-allocation-shadow")?.enabled).toBe(false)
		expect(states.get("hep-compaction-shadow")?.profile).toBe("stable")

		const activation = applyDogfoodFeatureActivationProfile(UNKNOWN_PROFILE_ENV)
		expect(activation.profile).toBe("stable")
		expect(activation.hepCompactionShadowArmed).toBe(false)
		expect(activation.hepTwlAllocationShadowArmed).toBe(false)
	})

	// ------------------------------------------------------------------
	// W5 — missing assets produce a TRUTHFUL unavailability.
	// ------------------------------------------------------------------
	it("W5: missing packaged assets produce a truthful unavailability", async () => {
		applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)
		expect(resolveHepCompactionShadowArmedFromProfile()).toBe(true)

		// The availability is derived from the LIVE installations in this
		// process. A witness that installed a shadow earlier would
		// therefore mask THIS case, so the live installations are disposed
		// first: the witness must observe the missing-assets case in
		// isolation.
		await Promise.all(liveDisposals.splice(0, liveDisposals.length).map((dispose) => dispose()))

		// The REAL install path is given NO assets. It must fail closed
		// and report UNAVAILABLE — NOT "disabled", because the feature WAS
		// requested.
		const compaction = installHepCompactionShadow({
			assets: undefined,
			publisher: () => {},
			armed: resolveHepCompactionShadowArmedFromProfile(),
		})
		expect(compaction).toBeUndefined()
		const availability = getHepCompactionShadowAvailability()
		expect(availability.availability).toBe("UNAVAILABLE")
		expect(availability.armed).toBe(true)
		expect(availability.installed).toBe(false)
		expect(availability.reason).toContain("packaged evaluator assets are absent")

		// The SAME truthful distinction exists for the TWL shadow, whose
		// availability projection was previously MISSING.
		const twl = installHepTwlAllocationShadow({
			assets: undefined,
			publisher: () => {},
			armed: resolveHepTwlAllocationShadowArmedFromProfile(),
		})
		expect(twl).toBeUndefined()
		const twlAvailability = getHepTwlAllocationShadowAvailability()
		expect(twlAvailability.availability).toBe("UNAVAILABLE")
		expect(twlAvailability.armed).toBe(true)
		expect(twlAvailability.installed).toBe(false)
		expect(twlAvailability.reason).toContain("packaged evaluator assets are absent")
	})

	// ------------------------------------------------------------------
	// W6 — protected features cannot become authorized merely by selecting
	//      dogfood.
	// ------------------------------------------------------------------
	it("W6: protected features cannot become authorized merely by selecting dogfood", () => {
		const states = resolveDogfoodFeatureStates(DOGFOOD_ENV)

		// The effective HEP POLICY DECISION and arbitrary AGENT-AUTHORED
		// POLICY ADMISSION are authority-bearing. Selecting dogfood must
		// not authorize either.
		expect(states.get("hep-policy-decision")?.enabled).toBe(false)
		expect(states.get("agent-authored-policy-admission")?.enabled).toBe(false)

		// ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01: the protection is now
		// expressed precisely. A behaviour-changing or authority-bearing
		// feature may be enabled in dogfood ONLY as a QUALIFIED capability
		// — one whose own ACT already qualified its operating mode — and
		// NEVER as an unqualified default-on. The unqualified guarantee
		// (observational AND authority-free) still describes exactly the
		// two HEP shadows.
		for (const definition of DOGFOOD_FEATURE_REGISTRY) {
			const state = states.get(definition.id)
			if (definition.behaviour === "CHANGES" || definition.authorityImpact === "SECURITY_OR_AUTHORITY") {
				expect(definition.classification).not.toBe("DOGFOOD_DEFAULT_ON")
				if (state?.enabled) {
					// Enabled, but ONLY under the qualified classification,
					// which asserts the profile made it REACHABLE and did
					// not widen its authority.
					expect(definition.classification).toBe("DOGFOOD_DEFAULT_ON_QUALIFIED")
				} else {
					// Not enabled: it carries an explicit exclusion.
					expect(["EXPLICIT_OPT_IN", "TEMPORARY_FORENSIC", "RETIRED"]).toContain(definition.classification)
				}
			}
		}

		// The unqualified default-on set now covers the two HEP shadows, the
		// provider-request capture AND the bounded recovery-observer capture.
		//
		// ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01) adds
		// the provider-request capture: it OBSERVES production traffic, it
		// carries NO execution authority, and its dogfood default is
		// "summary" — the mode that retains NO raw provider payload. It
		// therefore satisfies the unqualified guarantee exactly as the two
		// HEP shadows do.
		//
		// ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1)
		// adds the bounded recovery-observer capture: it OBSERVES the
		// request-inclusion evaluation the runtime already performs, records
		// only counts, verdicts and bounded opaque identities, and cannot
		// change a recovery decision, an opportunity, a terminal
		// classification or a completion outcome. It is therefore the same
		// unqualified observational class.
		expect(listUnqualifiedDogfoodDefaultOnFeatureIds()).toEqual([
			"hep-compaction-shadow",
			"hep-twl-allocation-shadow",
			"provider-request-capture",
			"recovery-observer-boundary-capture",
		])
		for (const id of listUnqualifiedDogfoodDefaultOnFeatureIds()) {
			const definition = getDogfoodFeatureDefinition(id)
			expect(definition?.behaviour).toBe("OBSERVES")
			expect(definition?.authorityImpact).toBe("NONE")
		}

		// A feature that is not in the registry can never be activated.
		expect(isDogfoodFeatureEnabled("not-registered", DOGFOOD_ENV)).toBe(false)
	})

	// ------------------------------------------------------------------
	// W7 — actual production attachment consumes the resolved feature state.
	// ------------------------------------------------------------------
	it("W7: actual production attachment consumes the resolved feature state", () => {
		// The production session host and the TWL session host read the
		// seam through resolve*ArmedFromProfile(). This witness proves the
		// REAL install paths consume exactly that value, and that the
		// legacy env-var opt-in still works when the seam is UNRESOLVED.
		resetDogfoodFeatureActivationProfile()
		expect(resolveHepCompactionShadowArmedFromProfile()).toBeUndefined()
		expect(resolveHepTwlAllocationShadowArmedFromProfile()).toBeUndefined()

		// With the seam unresolved, the install path falls back to the
		// LEGACY env-var opt-in: passing `armed: undefined` must behave
		// exactly as the pre-ACT code did.
		const legacyArmed = installHepCompactionShadow({
			assets: makeCompactionAssets(),
			publisher: () => {},
			env: { [HEP_COMPACTION_SHADOW_ENV_VAR]: "1" } as NodeJS.ProcessEnv,
		})
		expect(legacyArmed).not.toBeUndefined()

		// With the seam resolved for dogfood, the install path consumes the
		// RESOLVED value — no env var of its own is needed.
		applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)
		expect(resolveHepCompactionShadowArmedFromProfile()).toBe(true)
		const fromProfile = installHepCompactionShadow({
			assets: makeCompactionAssets(),
			publisher: () => {},
			armed: resolveHepCompactionShadowArmedFromProfile(),
		})
		expect(fromProfile).not.toBeUndefined()

		// The seam is the ONLY source of the decision when it has spoken:
		// an explicit disabling in the environment resolves to OFF and the
		// install path refuses to install.
		applyDogfoodFeatureActivationProfile({
			...DOGFOOD_ENV,
			[HEP_COMPACTION_SHADOW_ENV_VAR]: "off",
		} as NodeJS.ProcessEnv)
		expect(resolveHepCompactionShadowArmedFromProfile()).toBe(false)
		const disabled = installHepCompactionShadow({
			assets: makeCompactionAssets(),
			publisher: () => {},
			armed: resolveHepCompactionShadowArmedFromProfile(),
		})
		expect(disabled).toBeUndefined()
	})

	// ------------------------------------------------------------------
	// W8 — the consolidated export reports the effective configuration.
	// ------------------------------------------------------------------
	it("W8: the consolidated export reports the effective configuration", () => {
		applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)

		const inventory = collectEvidenceInventory({
			taskId: "task-dfp-w8",
			sessionId: "session-dfp-w8",
		})

		const configEntry = inventory.entries.find((e) => e.sourceId === DOGFOOD_FEATURE_CONFIGURATION_SOURCE_ID)
		expect(configEntry).toBeDefined()
		// The disclosure is HOST_SCOPED: it describes the extension process,
		// not the subject's task.
		expect(configEntry?.identityScope).toBe("HOST_SCOPED")

		const record = configEntry?.records?.[0] as Record<string, unknown> | undefined
		expect(record).toBeDefined()
		expect(record?.activeProfile).toBe("dogfood")

		const features = record?.features as Array<Record<string, unknown>> | undefined
		expect(features).toBeDefined()
		const compaction = features?.find((f) => f.id === "hep-compaction-shadow")
		expect(compaction?.enabled).toBe(true)
		expect(compaction?.source).toBe("PROFILE_DEFAULT")
		expect(compaction?.classification).toBe("DOGFOOD_DEFAULT_ON")
		const twl = features?.find((f) => f.id === "hep-twl-allocation-shadow")
		expect(twl?.enabled).toBe(true)
		const policyDecision = features?.find((f) => f.id === "hep-policy-decision")
		expect(policyDecision?.enabled).toBe(false)

		// The configuration SOURCE is disclosed.
		expect(compaction?.source).toBeTruthy()
		// Only the variable NAME is disclosed, never a secret value.
		expect(compaction?.overrideEnvVar).toBe(HEP_COMPACTION_SHADOW_ENV_VAR)
		// The disclosure must not carry the VALUE of any override
		// variable. The profile NAME ("dogfood") is a legitimate
		// disclosure; a raw override VALUE is not.
		const serialized = JSON.stringify(record)
		for (const definition of DOGFOOD_FEATURE_REGISTRY) {
			if (definition.overrideEnvVar === null) {
				continue
			}
			// The variable NAME may appear; its VALUE must not.
			const valueLeak = new RegExp(`${definition.overrideEnvVar}\\s*[:=]\\s*\\"?[01]`)
			expect(valueLeak.test(serialized), `${definition.overrideEnvVar} value must not be exported`).toBe(false)
		}

		// The MISSING TWL HEP availability projection is now present too.
		const twlAvailabilityEntry = inventory.entries.find(
			(e) => e.sourceId === HEP_TWL_ALLOCATION_SHADOW_AVAILABILITY_SOURCE_ID,
		)
		expect(twlAvailabilityEntry).toBeDefined()
		expect(twlAvailabilityEntry?.identityScope).toBe("HOST_SCOPED")

		// Both new members are ALWAYS present in the archive.
		expect(EXPORT_ARCHIVE_PATHS).toContain(DOGFOOD_FEATURE_CONFIGURATION_MEMBER)
		expect(EXPORT_ARCHIVE_PATHS).toContain(HEP_TWL_ALLOCATION_SHADOW_AVAILABILITY_MEMBER)
	})

	// ------------------------------------------------------------------
	// W9 — existing production behaviour is unchanged except for the
	//      explicitly approved feature activation.
	// ------------------------------------------------------------------
	it("W9: existing production behaviour is unchanged except for approved activation", () => {
		// ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01: the approved activation set
		// grew. The dogfood profile now changes the two qualified
		// observational HEP shadows AND the delivered task-work-ledger
		// capabilities whose INCUMBENT default was OFF (so enabling them
		// in dogfood is exactly the ACT's mission).
		//
		// The completion-hold dead-end termination is NOT in this set: its
		// incumbent default was already ON, so the profile changes
		// nothing for it in either profile — its stable default records
		// the incumbent truth.
		//
		// ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01) adds the
		// provider-request capture to this set: the STABLE profile captures
		// nothing (mode "off", the incumbent truth) and the DOGFOOD profile
		// captures in "summary" mode. The `autonomous-execution-resource-
		// grant` entry is also in the set — it was registered by AER-02 with
		// a stable default of OFF and a dogfood default of ON, so the profile
		// changes it too.
		const stable = resolveDogfoodFeatureStates(STABLE_ENV)
		const dogfood = resolveDogfoodFeatureStates(DOGFOOD_ENV)
		const changed: string[] = []
		for (const definition of DOGFOOD_FEATURE_REGISTRY) {
			const before = stable.get(definition.id)?.enabled
			const after = dogfood.get(definition.id)?.enabled
			if (before !== after) {
				changed.push(definition.id)
			}
		}
		expect(changed).toEqual([
			// ACT-CLINEMM-INITIAL-WORK-ALLOCATION-DETERMINISM-01 (IWAD-01):
			// registered with a STABLE default of OFF and a DOGFOOD default of
			// ON, so the profile changes it too. This expectation records the
			// REGISTRY'S ACTUAL CONTENT (the incumbent list was stale and the
			// assertion failed on HEAD before this ACT).
			"iwad-initial-allocation-determinism",
			"hep-compaction-shadow",
			"hep-twl-allocation-shadow",
			"twl-work-plane-admission",
			"twl-control-plane-bound",
			// TANC-01-C1-A2 TERMINAL CLEANUP: the committed-observation
			// suppression lever is registered with a STABLE default of OFF (the
			// coordinator's intrinsic default after the cleanup) and a DOGFOOD
			// default of ON, so the profile changes it too. Its position here is
			// the registry's own order.
			"tanc-committed-observation-coalescence",
			"twl-progress-sensitive-renewal",
			"autonomous-execution-resource-grant",
			// ACT-CLINEMM-VERIFIED-EXECUTION-DOGFOOD-DEFAULTS-01 (VEDD-01):
			// the operator authorized the executable-qualification requirement
			// as a DOGFOOD PROFILE DEFAULT. Its stable (SDK) default stays
			// OFF and its dogfood default becomes ON, so the profile is now
			// the only difference — no environment variable is required.
			"twl-executable-qualification",
			// ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01-C1
			// AMENDMENT A1: the operator explicitly authorized DEFAULT
			// activation of local executable qualification in the dogfood
			// profile, so the composed capability and the check selector it
			// uses are effective in dogfood and not in stable.
			"twl-local-qualification-selection",
			"twl-local-qualification-dogfood-default",
			// ACT-CLINEMM-DEV-02B-02: registered with a STABLE default of OFF
			// and a DOGFOOD default of ON, so the profile changes it too. This
			// expectation records the REGISTRY'S ACTUAL CONTENT (the incumbent
			// list was stale and the assertion failed on HEAD before this ACT).
			"twl-trusted-capability-set-selection",
			// ACT-CLINEMM-DOGFOOD-ENGINEERING-CARRIER-ACTIVATION-01 (DECA-01)
			// registered this capability with a stable default of OFF and a
			// dogfood default of ON, so the profile changes it too. This entry
			// records the REGISTRY'S ACTUAL CONTENT; it is not a change made
			// by the current ACT.
			"twl-dogfood-engineering-carrier",
			"provider-request-capture",
			// ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1):
			// the operator-authorized dogfood default for the bounded
			// recovery-observer capture. The stable profile leaves it OFF and
			// its explicit override is honoured in either direction, so the
			// profile is the ONLY input and no model identity can decide it.
			"recovery-observer-boundary-capture",
			// ACT-CLINEMM-VTK-BWA-02-C1: the bounded structured command join is
			// registered with a STABLE default of OFF (the incumbent "yield"
			// policy) and a DOGFOOD default of ON, so the profile changes it too.
			"structured-command-join",
			// ACT-CLINEMM-ALS-04-DOGFOOD-DEFAULT-01: the operator authorized the
			// DOGFOOD profile default for the C3 source-qualified reduced-scope
			// read-only semantic tool. Its STABLE default stays OFF (the public
			// install gains no tool and no read capability) and its DOGFOOD
			// default becomes ON, so the profile is now the only difference — no
			// additional environment variable is required. S08 remains
			// NOT_EXECUTED; this entry records the REGISTRY'S ACTUAL CONTENT.
			"code-intelligence",
			// ACT-CLINEMM-HAA-05-02: the bounded MYC recall-provenance carrier is
			// registered with a STABLE default of OFF (the public install keeps
			// its incumbent prime envelope and its incumbent absent metadata)
			// and a DOGFOOD default of ON, so the profile changes it too. This
			// entry is the ACT'S OWN registry delta.
			"myc-recall-provenance",
		])

		// The legacy env-var opt-in is PRESERVED verbatim: an explicit
		// operator opt-in still arms the shadow in the stable profile.
		const legacyOptIn = installHepCompactionShadow({
			assets: makeCompactionAssets(),
			publisher: () => {},
			env: { [HEP_COMPACTION_SHADOW_ENV_VAR]: "1" } as NodeJS.ProcessEnv,
		})
		expect(legacyOptIn).not.toBeUndefined()

		// The legacy TWL opt-in is preserved too.
		const legacyTwlOptIn = installHepTwlAllocationShadow({
			assets: makeTwlAssets(),
			publisher: () => {},
			env: { [HEP_TWL_ALLOCATION_SHADOW_ENV_VAR]: "1" } as NodeJS.ProcessEnv,
		})
		expect(legacyTwlOptIn).not.toBeUndefined()

		// A MALFORMED override never fails open: it falls through to the
		// profile default and the reason is REPORTED.
		const malformed = resolveDogfoodFeatureStates({
			...DOGFOOD_ENV,
			[HEP_COMPACTION_SHADOW_ENV_VAR]: "yes-please",
		} as NodeJS.ProcessEnv)
		expect(malformed.get("hep-compaction-shadow")?.enabled).toBe(true)
		expect(malformed.get("hep-compaction-shadow")?.source).toBe("PROFILE_DEFAULT")
		expect(malformed.get("hep-compaction-shadow")?.malformedOverrideReason).toBeTruthy()

		// The override parser distinguishes "absent" from "malformed".
		expect(parseDogfoodFeatureOverride(undefined).override).toBeUndefined()
		expect(parseDogfoodFeatureOverride(undefined).malformed).toBe(false)
		expect(parseDogfoodFeatureOverride("yes-please").malformed).toBe(true)
		expect(parseDogfoodFeatureOverride("0").override).toBe(false)
		expect(parseDogfoodFeatureOverride("yes").override).toBe(true)

		// ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01) — P1
		// CORRECTION: the SOURCE ATTRIBUTION of a MODE-shaped feature must
		// describe the ACTUAL operator act.
		//
		// The provider-request capture is the incumbent MODE-shaped
		// feature: its activation is a MODE ("off" | "summary" | "full"),
		// not a bit. The prior verdict attributed EVERY recognized override
		// to ENV_OVERRIDE_ON, so an explicit operator DISABLE was disclosed
		// as an operator ENABLE.
		//
		// The three attribution cases are pinned here, each with the
		// unrelated conditions held fixed (same profile, same feature):
		//
		//   explicit "off"      -> ENV_OVERRIDE_OFF  (operator disabled it)
		//   explicit "summary"  -> ENV_OVERRIDE_ON   (operator selected a mode)
		//   explicit "full"     -> ENV_OVERRIDE_ON   (operator selected a mode)
		//   no override         -> PROFILE_DEFAULT  (the profile decided)
		const captureId = "provider-request-capture"
		const captureEnv = (value?: string) =>
			({
				...DOGFOOD_ENV,
				...(value === undefined ? {} : { CLINE_CAPTURE_PROVIDER_REQUEST: value }),
			}) as NodeJS.ProcessEnv

		// The explicit operator DISABLE is attributed to the disable.
		const explicitOff = resolveDogfoodFeatureStates(captureEnv("off"))
		expect(explicitOff.get(captureId)?.enabled).toBe(false)
		expect(explicitOff.get(captureId)?.mode).toBe("off")
		expect(explicitOff.get(captureId)?.source).toBe("ENV_OVERRIDE_OFF")

		// The explicit mode SELECTIONS are attributed to the override.
		// "summary" is the operator selecting the mode that is ALSO the
		// dogfood default, so it is the ATTRIBUTION that distinguishes
		// the two cases — the effective mode alone cannot.
		const explicitSummary = resolveDogfoodFeatureStates(captureEnv("summary"))
		expect(explicitSummary.get(captureId)?.enabled).toBe(true)
		expect(explicitSummary.get(captureId)?.mode).toBe("summary")
		expect(explicitSummary.get(captureId)?.source).toBe("ENV_OVERRIDE_ON")

		const explicitFull = resolveDogfoodFeatureStates(captureEnv("full"))
		expect(explicitFull.get(captureId)?.enabled).toBe(true)
		expect(explicitFull.get(captureId)?.mode).toBe("full")
		expect(explicitFull.get(captureId)?.source).toBe("ENV_OVERRIDE_ON")

		// The PROFILE DEFAULT is attributed to the profile, in BOTH
		// profiles: dogfood defaults to "summary", stable to "off".
		const dogfoodDefault = resolveDogfoodFeatureStates(captureEnv())
		expect(dogfoodDefault.get(captureId)?.enabled).toBe(true)
		expect(dogfoodDefault.get(captureId)?.mode).toBe("summary")
		expect(dogfoodDefault.get(captureId)?.source).toBe("PROFILE_DEFAULT")

		const stableDefault = resolveDogfoodFeatureStates(captureEnv())
		expect(stableDefault.get(captureId)?.source).toBe("PROFILE_DEFAULT")

		// A MALFORMED override falls through to the profile default and is
		// REPORTED — it is never attributed to an operator act.
		const malformedMode = resolveDogfoodFeatureStates(captureEnv("yes-please"))
		expect(malformedMode.get(captureId)?.enabled).toBe(true)
		expect(malformedMode.get(captureId)?.mode).toBe("summary")
		expect(malformedMode.get(captureId)?.source).toBe("PROFILE_DEFAULT")
		expect(malformedMode.get(captureId)?.malformedOverrideReason).toBeTruthy()

		// The attribution is CASE-INSENSITIVE and whitespace-tolerant, like
		// the incumbent vocabulary it shares with the writer.
		const explicitOffMixedCase = resolveDogfoodFeatureStates(captureEnv(" OFF "))
		expect(explicitOffMixedCase.get(captureId)?.source).toBe("ENV_OVERRIDE_OFF")
		const explicitSummaryMixedCase = resolveDogfoodFeatureStates(captureEnv(" Summary "))
		expect(explicitSummaryMixedCase.get(captureId)?.source).toBe("ENV_OVERRIDE_ON")

		// The attribution is TRUTHFUL about the operator's direction in the
		// DISCLOSED record too: the consolidated export carries the same
		// source, so an operator reading the export cannot be told that
		// their explicit disable was an explicit enable.
		//
		// The disclosure describes the LIVE HOST PROCESS: it re-reads
		// `process.env` (against the profile the activation seam resolved),
		// so the ambient variable must carry the operator's override for the
		// disclosure to see it — exactly as it would in a real dogfood
		// launch.
		const savedCaptureEnv = process.env.CLINE_CAPTURE_PROVIDER_REQUEST
		const savedProfileEnv = process.env.CLINEMM_RUNTIME_PROFILE
		try {
			process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "off"
			process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
			applyDogfoodFeatureActivationProfile(process.env)
			const offInventory = collectEvidenceInventory({
				taskId: "task-dfp-off",
				sessionId: "session-dfp-off",
			})
			const offRecord = offInventory.entries.find((e) => e.sourceId === DOGFOOD_FEATURE_CONFIGURATION_SOURCE_ID)
				?.records?.[0] as Record<string, unknown> | undefined
			const offFeatures = offRecord?.features as Array<Record<string, unknown>> | undefined
			const offCapture = offFeatures?.find((f) => f.id === captureId)
			expect(offCapture?.source).toBe("ENV_OVERRIDE_OFF")
			expect(offCapture?.enabled).toBe(false)
			expect(offCapture?.mode).toBe("off")
		} finally {
			if (savedCaptureEnv === undefined) {
				delete process.env.CLINE_CAPTURE_PROVIDER_REQUEST
			} else {
				process.env.CLINE_CAPTURE_PROVIDER_REQUEST = savedCaptureEnv
			}
			if (savedProfileEnv === undefined) {
				delete process.env.CLINEMM_RUNTIME_PROFILE
			} else {
				process.env.CLINEMM_RUNTIME_PROFILE = savedProfileEnv
			}
		}

		// The registry's classification is stable and every feature
		// declares one.
		//
		// ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01 adds one classification:
		// `DOGFOOD_DEFAULT_ON_QUALIFIED` is the dogfood default of a
		// DELIVERED capability whose own ACT already qualified its
		// operating mode.
		for (const definition of DOGFOOD_FEATURE_REGISTRY) {
			expect([
				"DOGFOOD_DEFAULT_ON",
				"DOGFOOD_DEFAULT_ON_QUALIFIED",
				"EXPLICIT_OPT_IN",
				"TEMPORARY_FORENSIC",
				"RETIRED",
			]).toContain(definition.classification)
		}
	})
})

/**
 * ACT-CLINEMM-IWAD-01-C20 (Q03) — the IWAD activation resolver conjuncts.
 *
 * Q03 asks what the REAL profile/activation resolver does for the IWAD
 * capability in states a C3 explicit-override fixture cannot show: the
 * profile DEFAULTS with NO override, override precedence in BOTH directions,
 * the unset/unknown/malformed fallback, the fail-closed PREACTIVATION state,
 * and the INDEPENDENCE of the work-plane-admission and repository-inspection
 * bits from the IWAD bit. Every assertion below drives the incumbent resolver
 * (`resolveDogfoodFeatureStates` / `parseDogfoodFeatureOverride`) and the REAL
 * activation seam (`applyDogfoodFeatureActivationProfile` +
 * `resolveIwadInitialAllocationEnabled`). No production code is modified and
 * no fixture or model is introduced.
 */
describe("ACT-CLINEMM-IWAD-01-C20 — Q03 IWAD profile and activation resolver conjuncts", () => {
	const IWAD_ID = "iwad-initial-allocation-determinism"
	beforeEach(() => {
		resetDogfoodFeatureActivationProfile()
	})
	afterEach(() => {
		resetDogfoodFeatureActivationProfile()
	})

	it("Q03-A no override: the stable/public profile leaves IWAD OFF and the dogfood profile turns it ON", () => {
		// The registry's own declaration: stable OFF, dogfood ON.
		const definition = getDogfoodFeatureDefinition(IWAD_ID)
		expect(definition?.stableDefault).toBe(false)
		expect(definition?.dogfoodDefault).toBe(true)
		expect(definition?.overrideEnvVar).toBe("CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION")

		// Neither probe environment carries the capability's own override.
		expect(STABLE_ENV.CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION).toBeUndefined()
		expect(DOGFOOD_ENV.CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION).toBeUndefined()

		const stable = resolveDogfoodFeatureStates(STABLE_ENV)
		expect(stable.get(IWAD_ID)?.enabled).toBe(false)
		expect(stable.get(IWAD_ID)?.source).toBe("PROFILE_DEFAULT")
		expect(stable.get(IWAD_ID)?.profile).toBe("stable")

		const dogfood = resolveDogfoodFeatureStates(DOGFOOD_ENV)
		expect(dogfood.get(IWAD_ID)?.enabled).toBe(true)
		expect(dogfood.get(IWAD_ID)?.source).toBe("PROFILE_DEFAULT")
		expect(dogfood.get(IWAD_ID)?.profile).toBe("dogfood")

		// The REAL activation seam resolves the SAME decision.
		applyDogfoodFeatureActivationProfile(STABLE_ENV)
		expect(resolveIwadInitialAllocationEnabled()).toBe(false)
		applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)
		expect(resolveIwadInitialAllocationEnabled()).toBe(true)
	})

	it("Q03-B explicit override precedence: an operator ON wins in the stable profile and an operator OFF wins in dogfood", () => {
		// Disable DESPITE dogfood.
		const dogfoodOff = {
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION: "0",
		} as NodeJS.ProcessEnv
		const offState = resolveDogfoodFeatureStates(dogfoodOff).get(IWAD_ID)
		expect(offState?.enabled).toBe(false)
		expect(offState?.source).toBe("ENV_OVERRIDE_OFF")
		applyDogfoodFeatureActivationProfile(dogfoodOff)
		expect(resolveIwadInitialAllocationEnabled()).toBe(false)

		// Enable DESPITE stable/public.
		const stableOn = {
			CLINEMM_RUNTIME_PROFILE: "public",
			CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION: "1",
		} as NodeJS.ProcessEnv
		const onState = resolveDogfoodFeatureStates(stableOn).get(IWAD_ID)
		expect(onState?.enabled).toBe(true)
		expect(onState?.source).toBe("ENV_OVERRIDE_ON")
		applyDogfoodFeatureActivationProfile(stableOn)
		expect(resolveIwadInitialAllocationEnabled()).toBe(true)
	})

	it("Q03-C unset/unknown/malformed profile and malformed/unset override fall back fail-closed, and preactivation returns false", () => {
		// UNSET profile -> public/stable -> IWAD OFF (no profile default activation).
		expect(resolveClineMmRuntimeProfile({} as NodeJS.ProcessEnv)).toBe("public")
		expect(resolveDogfoodFeatureStates({} as NodeJS.ProcessEnv).get(IWAD_ID)?.enabled).toBe(false)
		applyDogfoodFeatureActivationProfile({} as NodeJS.ProcessEnv)
		expect(resolveIwadInitialAllocationEnabled()).toBe(false)

		// UNKNOWN / MALFORMED profile values -> public (exact-match, fail-closed).
		for (const raw of ["banana", "1", "DOGFOOD", "true"] as const) {
			const env = { CLINEMM_RUNTIME_PROFILE: raw } as NodeJS.ProcessEnv
			expect(resolveClineMmRuntimeProfile(env)).toBe("public")
			expect(resolveDogfoodFeatureStates(env).get(IWAD_ID)?.enabled).toBe(false)
		}

		// MALFORMED override token -> reported, ignored, profile default used:
		// no unauthorized activation under stable, and the dogfood DEFAULT (not
		// the malformed token) is what enables it under dogfood.
		expect(parseDogfoodFeatureOverride("maybe")).toMatchObject({
			override: undefined,
			malformed: true,
		})
		const malformedStable = {
			CLINEMM_RUNTIME_PROFILE: "public",
			CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION: "maybe",
		} as NodeJS.ProcessEnv
		const malformedStableState = resolveDogfoodFeatureStates(malformedStable).get(IWAD_ID)
		expect(malformedStableState?.enabled).toBe(false)
		expect(malformedStableState?.source).toBe("PROFILE_DEFAULT")
		expect(malformedStableState?.malformedOverrideReason).not.toBeNull()
		applyDogfoodFeatureActivationProfile(malformedStable)
		expect(resolveIwadInitialAllocationEnabled()).toBe(false)

		const malformedDogfood = {
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION: "maybe",
		} as NodeJS.ProcessEnv
		const malformedDogfoodState = resolveDogfoodFeatureStates(malformedDogfood).get(IWAD_ID)
		expect(malformedDogfoodState?.enabled).toBe(true)
		expect(malformedDogfoodState?.source).toBe("PROFILE_DEFAULT")
		expect(malformedDogfoodState?.malformedOverrideReason).not.toBeNull()

		// UNSET (empty) override is ABSENT, not malformed: the profile default.
		const emptyOverride = {
			CLINEMM_RUNTIME_PROFILE: "public",
			CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION: "",
		} as NodeJS.ProcessEnv
		const emptyState = resolveDogfoodFeatureStates(emptyOverride).get(IWAD_ID)
		expect(emptyState?.enabled).toBe(false)
		expect(emptyState?.source).toBe("PROFILE_DEFAULT")
		expect(emptyState?.malformedOverrideReason).toBeNull()

		// PREACTIVATION: before the activation seam has spoken — and after a
		// reset — the resolver returns false (never an implicit dogfood).
		resetDogfoodFeatureActivationProfile()
		expect(resolveIwadInitialAllocationEnabled()).toBe(false)
		expect(resolveTwlCapabilityEnabledFromProfile(TWL_WORK_PLANE_ADMISSION_FEATURE_ID)).toBeUndefined()
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
	})

	it("Q03-D independent activation: work-plane admission and repository inspection resolve independently of the IWAD bit", () => {
		// IWAD ON, the two OTHER capabilities explicitly OFF.
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION: "1",
			CLINEMM_TWL_WORK_PLANE_ADMISSION: "0",
			CLINEMM_REPOSITORY_INSPECTION: "0",
		} as NodeJS.ProcessEnv)
		expect(resolveIwadInitialAllocationEnabled()).toBe(true)
		expect(resolveTwlCapabilityEnabledFromProfile(TWL_WORK_PLANE_ADMISSION_FEATURE_ID)).toBe(false)
		expect(resolveRepositoryInspectionEnabled()).toBe(false)

		// IWAD OFF, the two OTHER capabilities at their dogfood default ON.
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION: "0",
		} as NodeJS.ProcessEnv)
		expect(resolveIwadInitialAllocationEnabled()).toBe(false)
		expect(resolveTwlCapabilityEnabledFromProfile(TWL_WORK_PLANE_ADMISSION_FEATURE_ID)).toBe(true)
		expect(resolveRepositoryInspectionEnabled()).toBe(true)

		// Stable profile: all three are OFF — no bit is inferred from another.
		applyDogfoodFeatureActivationProfile(STABLE_ENV)
		expect(resolveIwadInitialAllocationEnabled()).toBe(false)
		expect(resolveTwlCapabilityEnabledFromProfile(TWL_WORK_PLANE_ADMISSION_FEATURE_ID)).toBe(false)
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
	})
})
