/**
 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 — the CENTRALIZED, TYPED
 * feature-default registry.
 *
 * PROBLEM
 * -------
 * Every independent experimental feature switch in ClineMM used to be its own
 * ad-hoc environment variable that the operator had to remember to export on
 * every dogfood launch. The live telemetry from the motivating run contained
 * successful compaction HEP observations but NO TWL allocation shadow
 * observations — not because the shadow failed, but because nobody had
 * configured `CLINEMM_EXPERIMENTAL_HEP_TWL_ALLOCATION_SHADOW=1`.
 *
 * WHAT THIS MODULE IS
 * -------------------
 * ONE authoritative, typed registry that maps every experimental feature
 * selector to its classification, its per-profile default (stable vs
 * dogfood), its operator-override environment variable, and whether it
 * OBSERVES or CHANGES production behaviour.
 *
 * WHAT THIS MODULE IS NOT
 * -----------------------
 * It is NOT a second configuration framework. It is a REGISTRY over the
 * selectors that already exist:
 *
 *   - the trusted dogfood profile identity comes from the EXISTING
 *     authority, `resolveClineMmRuntimeProfile()` in
 *     `./dogfood-runtime-profile.ts` (launcher-owned
 *     `CLINEMM_RUNTIME_PROFILE=dogfood`, exact match, fail-closed). This
 *     module never infers a profile from a workspace file, a directory name
 *     or any other heuristic;
 *   - the existing environment variables remain the EXPLICIT OPERATOR
 *     OVERRIDE, including explicit DISABLING. They are not renamed, not
 *     removed and not deprecated by this module;
 *   - the existing feature INSTALLATION and TEARDOWN paths are reused
 *     verbatim (see `./hep-compaction-shadow.ts` and
 *     `./hep-twl-allocation-shadow.ts`). No underlying feature algorithm is
 *     modified.
 *
 * `process.env` IS NEVER MUTATED. Activation is expressed by RESOLVING a
 * feature state and PASSING it to the existing installation path — the
 * registry never writes an environment variable to simulate activation.
 *
 * RESOLUTION PRECEDENCE (frozen; deterministic; fail-closed)
 * -------------------------------------------------------
 *   1. EXPLICIT OPERATOR OVERRIDE (the feature's own env var):
 *        a recognized truthy token  -> ON
 *        a recognized falsy token   -> OFF
 *        a MALFORMED token          -> falls through to (2)
 *   2. PROFILE DEFAULT:
 *        dogfood profile -> the feature's dogfood default
 *        stable profile -> the feature's stable default
 *
 * A MALFORMED override never fails open: it falls through to the profile
 * default and the reason is REPORTED in the resolution result. An UNKNOWN
 * profile never fails open either: `resolveClineMmRuntimeProfile()` is
 * fail-closed and returns "public" (the stable profile) for anything it does
 * not recognise.
 */
import { type ClineMmRuntimeProfile, resolveClineMmRuntimeProfile } from "./dogfood-runtime-profile"

/**
 * How an experimental feature may be activated.
 *
 * The union is CLOSED: adding a member is a durable API change requiring a
 * new ACT, exactly like the runtime-profile union.
 */
export type DogfoodFeatureClassification =
	/** Qualified observational functionality: ON by default in dogfood, OFF in stable. */
	| "DOGFOOD_DEFAULT_ON"
	/**
	 * A DELIVERED, QUALIFIED runtime capability: ON by default in dogfood,
	 * OFF in stable — but the mechanism's OWN qualified operating mode is
	 * preserved verbatim.
	 *
	 * ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01. This classification exists so the
	 * dogfood profile can activate a delivered capability WITHOUT erasing the
	 * boundary its own ACT drew. The rule it encodes is the ACT's own:
	 * "enabling a shadow does not authorize enforcement".
	 *
	 * Concretely, activating the capability here means the mechanism's
	 * PRODUCTION RESOLVER runs in dogfood with its own qualified mode: the
	 * mechanism still decides, on its own durable state, whether to observe,
	 * to shadow, or to enforce. What the profile changes is REACHABILITY —
	 * the mechanism is no longer unreachable behind an environment variable
	 * nobody sets — not the mechanism's decision.
	 *
	 * It is deliberately NOT `DOGFOOD_DEFAULT_ON`: that classification is
	 * reserved for features that OBSERVE and carry no authority, because
	 * only those can be enabled with no further qualification at all.
	 */
	| "DOGFOOD_DEFAULT_ON_QUALIFIED"
	/** Never activated by a profile default; an explicit operator override is required. */
	| "EXPLICIT_OPT_IN"
	/** Bounded diagnostic scaffolding with a removal trigger; never default-on. */
	| "TEMPORARY_FORENSIC"
	/** Graduated or withdrawn; the selector is a documented no-op. */
	| "RETIRED"

/**
 * Whether the feature OBSERVES production behaviour or CHANGES it.
 *
 * A feature that CHANGES production behaviour can never be classified
 * `DOGFOOD_DEFAULT_ON` without an individual classification against its
 * own existing approval scope.
 */
export type DogfoodFeatureBehaviour = "OBSERVES" | "CHANGES"

/**
 * Whether the feature touches security, privacy or execution authority.
 *
 * A feature that does is never `DOGFOOD_DEFAULT_ON`: selecting the dogfood
 * profile must never be sufficient to authorize a security-relevant or
 * authority-bearing change.
 */
export type DogfoodFeatureAuthorityImpact = "NONE" | "SECURITY_OR_AUTHORITY"

/**
 * The stable profile: the ordinary, public ClineMM install.
 *
 * Its defaults are the EXISTING production defaults, conserved exactly.
 */
export type StableFeatureProfile = "stable"

/**
 * The dogfood profile: the isolated ClineMM development install.
 */
export type DogfoodFeatureProfile = "dogfood"

/**
 * The two profiles the registry resolves defaults for.
 *
 * `stable` corresponds to the existing `ClineMmRuntimeProfile` value
 * `"public"`; the mapping is made ONCE, here, so the registry and the
 * runtime-profile authority cannot drift apart.
 */
export type FeatureProfile = StableFeatureProfile | DogfoodFeatureProfile

/**
 * Map the canonical runtime profile onto the registry's profile names.
 *
 * The runtime profile is the ONLY authority. `"public"` maps to `"stable"`;
 * `"dogfood"` maps to `"dogfood"`. Any other value falls back to
 * `"stable"` — fail-closed.
 */
export function toFeatureProfile(profile: ClineMmRuntimeProfile): FeatureProfile {
	return profile === "dogfood" ? "dogfood" : "stable"
}

/**
 * The identity of one registered feature.
 *
 * The identity is a STABLE STRING, not a display name: it is what a
 * diagnostic export records, so it must not change when a human-readable
 * label changes.
 */
export type DogfoodFeatureId = string

/**
 * The definition of one registered feature.
 */
export interface DogfoodFeatureDefinition {
	/** The stable identity of the feature. */
	readonly id: DogfoodFeatureId
	/** A short human-readable label, for diagnostics only. */
	readonly label: string
	/** How the feature may be activated. */
	readonly classification: DogfoodFeatureClassification
	/** Whether the feature observes or changes production behaviour. */
	readonly behaviour: DogfoodFeatureBehaviour
	/** Whether the feature touches security, privacy or execution authority. */
	readonly authorityImpact: DogfoodFeatureAuthorityImpact
	/**
	 * The feature's EXISTING operator-override environment variable.
	 *
	 * `null` when the feature has no operator override (a feature whose only
	 * activation is its own installation path).
	 */
	readonly overrideEnvVar: string | null
	/** The default in the STABLE profile. */
	readonly stableDefault: boolean
	/** The default in the DOGFOOD profile. */
	readonly dogfoodDefault: boolean
	/**
	 * Whether the feature's activation is CONFINED to the dogfood profile.
	 *
	 * A confined feature is OFF in the stable profile regardless of the
	 * stable default.
	 */
	readonly dogfoodOnly: boolean
	/**
	 * ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01 — WHY this feature is EXCLUDED
	 * from the dogfood profile, when it is.
	 *
	 * `null` for a feature that IS enabled in dogfood (there is nothing
	 * to justify) and for a feature that is not excluded for a stated
	 * reason.
	 *
	 * An EXCLUSION is one of the four outcomes the ACT permits: the
	 * mechanism is incompatible, unsafe, removed, or requires SEPARATE
	 * OPERATOR AUTHORITY. This field states which, so the exclusion is
	 * auditable and not a silent omission.
	 *
	 * The executable conservation check
	 * (`apps/vscode/scripts/check-dogfood-feature-conservation.ts`) reads
	 * this field and FAILS when an excluded capability carries no
	 * justification.
	 */
	readonly justification?: string
	/**
	 * ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01) — the
	 * TRI-VALUED mode of a feature whose activation is a MODE rather than a
	 * bit.
	 *
	 * The provider-request capture is not on/off: it is `"off"`,
	 * `"summary"` or `"full"`. A boolean `dogfoodDefault` cannot express
	 * that, and COLLAPSING it to a bit would LOSE the distinction that
	 * matters most — that the dogfood default is `"summary"` (no raw
	 * provider payload) and NOT `"full"` (raw provider payload retained).
	 *
	 * `null` for every ordinary bit-shaped feature, whose activation is
	 * fully described by `stableDefault` / `dogfoodDefault`.
	 *
	 * When a feature declares a mode, the mode IS its activation state:
	 * the resolved state exposes it as `mode`, and the feature's
	 * `enabled` bit is derived from it (`mode !== "off"`). The registry
	 * therefore never has two competing truths for one feature.
	 */
	readonly mode?: DogfoodFeatureModeProfile
}

/**
 * The tri-valued activation mode of a MODE-shaped feature.
 *
 * ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01). The values
 * mirror the incumbent provider-request capture vocabulary exactly
 * (`apps/vscode/src/sdk/dogfood-diagnostic-profile.ts`), so the registry
 * never invents a second vocabulary for the same mechanism.
 */
export type DogfoodFeatureMode = "off" | "summary" | "full"

/**
 * The PER-PROFILE modes of a MODE-shaped feature.
 *
 * The mode is resolved exactly like a boolean default: the ACTIVE
 * PROFILE selects the mode, and the `dogfoodOnly` confinement forces
 * `"off"` in the stable profile regardless of what `stable` says.
 */
export interface DogfoodFeatureModeProfile {
	/** The mode in the STABLE profile. */
	readonly stable: DogfoodFeatureMode
	/** The mode in the DOGFOOD profile. */
	readonly dogfood: DogfoodFeatureMode
}

/**
 * The tokens that mean ON.
 *
 * Shared with the established dogfood diagnostic-profile vocabulary so the
 * two cannot drift: `1`, `true`, `yes`.
 */
export const FEATURE_TRUTHY_TOKENS: ReadonlySet<string> = new Set(["1", "true", "yes"])

/**
 * The tokens that mean OFF.
 *
 * Shared with the established dogfood diagnostic-profile vocabulary:
 * `0`, `off`, `false`.
 */
export const FEATURE_FALSY_TOKENS: ReadonlySet<string> = new Set(["0", "off", "false"])

/**
 * Where the EFFECTIVE state of a feature came from.
 */
export type DogfoodFeatureStateSource =
	/** The feature's own environment variable explicitly enabled it. */
	| "ENV_OVERRIDE_ON"
	/** The feature's own environment variable explicitly disabled it. */
	| "ENV_OVERRIDE_OFF"
	/** The active profile's default decided it. */
	| "PROFILE_DEFAULT"

/**
 * The RESOLVED state of one feature.
 */
export interface ResolvedDogfoodFeatureState {
	/** The feature's stable identity. */
	readonly id: DogfoodFeatureId
	/** The feature's human-readable label. */
	readonly label: string
	/** The feature's classification. */
	readonly classification: DogfoodFeatureClassification
	/** The feature's behaviour class. */
	readonly behaviour: DogfoodFeatureBehaviour
	/** The feature's authority impact. */
	readonly authorityImpact: DogfoodFeatureAuthorityImpact
	/** Whether the feature is EFFECTIVELY ENABLED. */
	readonly enabled: boolean
	/** Where the effective state came from. */
	readonly source: DogfoodFeatureStateSource
	/** The active profile the default was taken from. */
	readonly profile: FeatureProfile
	/**
	 * The feature's operator-override environment variable NAME, or `null`.
	 *
	 * The NAME is disclosed; the VALUE never is. No secret environment value
	 * is exported by this module.
	 */
	readonly overrideEnvVar: string | null
	/**
	 * Why a MALFORMED override was ignored, when that happened.
	 *
	 * `null` when the override was absent, well-formed, or not involved.
	 */
	readonly malformedOverrideReason: string | null
	/** Whether the feature is CONFINED to the dogfood profile. */
	readonly dogfoodOnly: boolean
	/**
	 * ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01) — the
	 * EFFECTIVE MODE of a MODE-shaped feature.
	 *
	 * `null` for every ordinary bit-shaped feature, whose activation is
	 * fully described by `enabled`.
	 *
	 * For a MODE-shaped feature this IS the activation state, and `enabled`
	 * is DERIVED from it (`mode !== "off"`). The registry therefore never
	 * carries two competing truths for one feature.
	 */
	readonly mode: DogfoodFeatureMode | null
}

/**
 * The registry of every experimental feature selector.
 *
 * THE SINGLE SOURCE OF TRUTH for feature activation defaults. A new
 * experimental feature MUST be added here with its classification at the
 * moment it is introduced, so that activation is never left as an
 * undocumented environment-variable requirement.
 *
 * CLASSIFICATION RULE: only a feature that is BOTH observational AND
 * free of security/authority impact may be `DOGFOOD_DEFAULT_ON`. Every
 * behaviour-changing experiment is classified `EXPLICIT_OPT_IN` against its
 * own existing approval scope.
 *
 * ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01 amends this rule with ONE additional
 * classification, `DOGFOOD_DEFAULT_ON_QUALIFIED`, and it is the amendment
 * that makes the profile complete:
 *
 *   - `DOGFOOD_DEFAULT_ON` is unchanged: observational, authority-free, and
 *     enabled with no further qualification at all.
 *   - `DOGFOOD_DEFAULT_ON_QUALIFIED` is for a DELIVERED capability whose own
 *     ACT already qualified its operating mode (typically a behaviour-changing
 *     mechanism that is only ever reachable through a durable-state decision).
 *     The profile makes it REACHABLE; it does NOT widen the mechanism's own
 *     decision, its own safety boundary, its own resource ceiling or its own
 *     authorization requirement.
 *   - Everything else stays `EXPLICIT_OPT_IN` / `TEMPORARY_FORENSIC` /
 *     `RETIRED`, i.e. NOT activated by a profile default.
 *
 * The registry therefore no longer leaves a delivered capability stranded
 * behind an environment variable that no ordinary dogfood launch sets.
 */
export const DOGFOOD_FEATURE_REGISTRY: readonly DogfoodFeatureDefinition[] = [
	{
		// ACT-CLINEMM-INITIAL-WORK-ALLOCATION-DETERMINISM-01 (IWAD-01, W6).
		//
		// THE CAPABILITY: at a GENUINE initialization boundary (never-allocated
		// ledger, zero accounting exercise) with EXACTLY ONE authoritatively
		// eligible candidate, the HOST commits that allocation through the
		// incumbent `select_item` kernel transition BEFORE the model is invited
		// to propose ordinary work. The kernel remains the sole eligibility and
		// allocation authority; the host only orchestrates the transition.
		//
		// WHY `DOGFOOD_DEFAULT_ON_QUALIFIED` AND NOT THE UNQUALIFIED SET: the
		// capability is BEHAVIOUR-CHANGING (it establishes committed ownership
		// the model did not request), so it is not observational/authority-free.
		// It is nevertheless reachable by default in dogfood because its own
		// qualified operating mode is narrow and fail-closed: it fires only when
		// committed state makes the outcome already determined (exactly one
		// eligible candidate), it never selects among alternatives, and it
		// commits through the SAME revision-checked transition the model uses.
		// Enabling it makes it REACHABLE, never authoritative.
		id: "iwad-initial-allocation-determinism",
		label: "IWAD deterministic initial work allocation (behaviour-changing, qualified)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		id: "hep-compaction-shadow",
		label: "HEP compaction shadow (observational)",
		classification: "DOGFOOD_DEFAULT_ON",
		behaviour: "OBSERVES",
		authorityImpact: "NONE",
		overrideEnvVar: "CLINEMM_EXPERIMENTAL_HEP_SHADOW",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		// ACT-CLINEMM-MPS-04-C3 (I4C).
		//
		// THE CAPABILITY: the host attaches a PER-SESSION skill-invocation
		// observer to the session runtime's own user-instruction extension, so a
		// skill attempt and the EXACT delivered material can be observed and a
		// bounded, optional terminal skill-exposure section can be published on
		// the existing completion row.
		//
		// WHY THE UNQUALIFIED DEFAULT-ON SET: the capability is OBSERVATIONAL and
		// authority-free. The observer never blocks, awaits, retries, delays or
		// changes a tool result, provider payload, outcome or ledger transition;
		// every fault is isolated and an absent observer leaves the incumbent
		// bytes identical. It makes the observation REACHABLE, never
		// authoritative.
		id: "skill-exposure-observation",
		label: "Skill-exposure observation (observational)",
		classification: "DOGFOOD_DEFAULT_ON",
		behaviour: "OBSERVES",
		authorityImpact: "NONE",
		overrideEnvVar: "CLINEMM_EXPERIMENTAL_SKILL_EXPOSURE",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		id: "hep-twl-allocation-shadow",
		label: "HEP TWL allocation shadow (observational)",
		classification: "DOGFOOD_DEFAULT_ON",
		behaviour: "OBSERVES",
		authorityImpact: "NONE",
		overrideEnvVar: "CLINEMM_EXPERIMENTAL_HEP_TWL_ALLOCATION_SHADOW",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		id: "hep-policy-decision",
		label: "HEP effective policy decision (behaviour-changing)",
		classification: "EXPLICIT_OPT_IN",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: null,
		stableDefault: false,
		dogfoodDefault: false,
		dogfoodOnly: false,
	},
	{
		id: "agent-authored-policy-admission",
		label: "Agent-authored policy admission (authority-bearing)",
		classification: "EXPLICIT_OPT_IN",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: null,
		stableDefault: false,
		dogfoodDefault: false,
		dogfoodOnly: false,
	},
	{
		id: "task-state-shadow-differential",
		label: "Task-state shadow differential (observational)",
		classification: "EXPLICIT_OPT_IN",
		behaviour: "OBSERVES",
		authorityImpact: "NONE",
		overrideEnvVar: "CLINEMM_TASK_STATE_SHADOW_DIFFERENTIAL",
		stableDefault: false,
		dogfoodDefault: false,
		dogfoodOnly: false,
	},
	{
		// ACT-CLINEMM-LRI-01-MULTI-INSTANCE-DISCOVERY-AND-INSPECTION-01.
		//
		// The fleet discovery/inspection surface: each enrolled ClineMM host
		// publishes a per-incarnation, READ-ONLY AF_UNIX endpoint under one
		// private user-local discovery root, and ONE local stdio MCP server
		// enumerates the changing fleet.
		//
		// REACHABILITY only. The profile removes the per-window environment
		// variable; it does NOT authorize a listener. A host publishes an
		// endpoint only when the operator's ONE-TIME fleet enrollment record
		// is present and valid (`<fleetRoot>/enrollment.json`), and an
		// explicit operator override — including an explicit DISABLE during
		// dogfood — still wins. The incumbent fixed-endpoint seam keeps its
		// own separate opt-in and its exclusive-owner guarantee.
		id: "control-seam-fleet-discovery",
		label: "Control-seam fleet discovery and read-only fleet inspection (reachable; enrollment-gated)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "OBSERVES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_CONTROL_SEAM_FLEET",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		id: "twl-work-plane-admission",
		label: "TWL work-plane admission enforcement (behaviour-changing)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_TWL_WORK_PLANE_ADMISSION",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		id: "twl-control-plane-bound",
		label: "TWL control-plane bound (behaviour-changing)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_TWL_CONTROL_PLANE_BOUND",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		id: "twl-completion-hold-dead-end",
		label: "TWL completion-hold dead-end termination (behaviour-changing)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_TWL_COMPLETION_HOLD_DEAD_END",
		// ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01: this capability's INCUMBENT
		// default is ENABLED (ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01
		// made the environment variable the explicit DISABLE opt-out), so the
		// stable default is TRUE. Recording it as false would have CHANGED
		// the non-dogfood behaviour — the exact conservation the ACT
		// forbids — so the profile records the incumbent truth.
		stableDefault: true,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		id: "tanc-committed-observation-coalescence",
		// TANC-01-C1-A2 TERMINAL CLEANUP (DEFERRED_NO_INCREMENTAL_BENEFIT_ESTABLISHED).
		//
		// This is the committed-canonical-observation SUPPRESSION lever
		// (`coalesceCommittedCanonicalObservations`) on the background-notify
		// coordinator. Its INTRINSIC SDK default is now OFF: the integrated
		// matched-pair witness established NO incremental benefit for the
		// suppression, because the authenticated committed-tool-result
		// settlement settles the terminal observation at the committed handoff
		// on its own — with or without this lever.
		//
		// The dogfood profile therefore ENABLES it explicitly, so the delivered
		// optimization stays REACHABLE and qualified instead of becoming an
		// environment-variable requirement. What the profile does NOT do is make
		// suppression authoritative: it only removes a redundant wake whose
		// equivalent canonical observation was already delivered, the
		// authenticated committed-tool-result settlement and every incumbent
		// settlement / discard authority stay enabled independently, and an
		// explicit operator override — INCLUDING an explicit disable during
		// dogfood — still wins over the profile default.
		label: "TANC committed-observation coalescence suppression (behaviour-changing)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "NONE",
		// The override is DISCLOSED for the operator's explicit disable and is
		// NOT required for ordinary dogfood activation.
		overrideEnvVar: "CLINEMM_TANC_COMMITTED_OBSERVATION_COALESCENCE",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		id: "twl-progress-sensitive-renewal",
		label: "TWL progress-sensitive renewal (behaviour-changing)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		id: "autonomous-execution-resource-grant",
		label: "Autonomous execution resource additive grant (behaviour-changing)",
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02). The
		// delivered capability is a DELIVERED, QUALIFIED mechanism whose own
		// operating mode is preserved verbatim: the mechanism still decides,
		// on its own durable committed state, whether a delegated additive
		// grant is justified.
		//
		// What the profile changes is REACHABILITY — the delegated grant is
		// no longer unreachable behind an environment variable nobody sets.
		// What the profile does NOT do is delegate a larger resource ceiling:
		// the ABSOLUTE authorization and the permitted tranche size come from
		// the OPERATOR's own resource limits, never from this profile. A
		// dogfood launch with no operator resource limits therefore grants
		// nothing at all, because no envelope and no delegated authority
		// exist.
		//
		// It is authority-bearing, so it is `DOGFOOD_DEFAULT_ON_QUALIFIED`
		// rather than the unqualified `DOGFOOD_DEFAULT_ON` (which is reserved
		// for observational, authority-free capabilities).
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		// The override is DISCLOSED for the operator's explicit disable, and
		// it is NOT required for ordinary dogfood activation: the profile
		// default already enables the capability.
		overrideEnvVar: "CLINEMM_AUTONOMOUS_EXECUTION_RESOURCE_GRANT",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		id: "task-work-ledger-enablement",
		label: "Task-work-ledger enablement (execution authority)",
		classification: "EXPLICIT_OPT_IN",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_TASK_WORK_LEDGER",
		stableDefault: false,
		dogfoodDefault: false,
		dogfoodOnly: false,
		justification:
			"REQUIRES SEPARATE OPERATOR AUTHORITY. This switch is the ledger's own execution enablement, and it is resolved per SESSION and per MODEL identity (see task-work-ledger/activation-policy.ts), not by a process-wide profile default. The profile has no business widening the authority that turns the whole ledger on for every model in the install; the incumbent model-scoped default table and the explicit operator override remain the authority. ACT-CLINEMM-DOGFOOD-ENGINEERING-CARRIER-ACTIVATION-01 (DECA-01) DELIVERS the authorized default by the SEPARATE composition `resolveDogfoodEngineeringScope` (registered below as `twl-dogfood-engineering-carrier`), which establishes the carrier ONLY for a qualified dogfood engineering scope — dogfood runtime profile AND an ACTUAL workspace that carries the host-owned engineering artifacts — and is disabled by this switch's explicit `0`. This switch's OWN semantics are therefore unchanged and it still resolves nothing by profile default.",
	},
	{
		id: "twl-semantic-attestation",
		label: "TWL semantic attestation authorization (model authority)",
		classification: "EXPLICIT_OPT_IN",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_TWL_SEMANTIC_ATTESTATION",
		stableDefault: false,
		dogfoodDefault: false,
		dogfoodOnly: false,
		justification:
			"REQUIRES SEPARATE OPERATOR AUTHORITY. This switch authorizes the MODEL to dispose of semantic obligations (attest them). It is deliberately INDEPENDENT of the ledger's enablement — enabling the ledger must never silently authorize the model to discharge obligations — so it is excluded from every profile default and stays an explicit operator act.",
	},
	{
		id: "twl-executable-qualification",
		label: "TWL executable-qualification requirement (task-level authority)",
		// ACT-CLINEMM-VERIFIED-EXECUTION-DOGFOOD-DEFAULTS-01 (VEDD-01, W1) —
		// OPERATOR-AUTHORIZED DOGFOOD DEFAULT.
		//
		// The operator has explicitly authorized routine dogfood exercise of
		// Verified Execution, so the SDK default is CONSERVED (OFF) while the
		// dogfood profile default becomes ON. The `_QUALIFIED` classification
		// is the honest one: enabling the requirement makes the mechanism
		// REACHABLE under its own qualified operating mode (host-owned
		// applicability, closed catalog, fail-closed provisioning) and never
		// widens what the mechanism decides. An explicit operator override —
		// including an explicit disable during dogfood — still wins.
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_TWL_EXECUTABLE_QUALIFICATION",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
		justification:
			"ACT-CLINEMM-VERIFIED-EXECUTION-DOGFOOD-DEFAULTS-01 (VEDD-01): ENABLED AS THE DOGFOOD PROFILE DEFAULT BY EXPLICIT OPERATOR AUTHORITY. The operator has authorized routine dogfood exercise of Verified Execution, so this switch is ON for the dogfood profile and OFF for the SDK/stable default; both intrinsic defaults and the operator's own override precedence are conserved. Enabling it makes the HOST-OWNED task-level executable-qualification requirement REACHABLE in dogfood; it does not widen what the mechanism decides. The qualified operating mode is preserved verbatim: the requirement is still INDEPENDENT of ledger enablement and of semantic-attestation authorization (collapsing them would let one operator switch silently grant another authority); the requirement is only committed for an ELIGIBLE ClineMM engineering task whose ACTUAL workspace carries a host-authorized applicable check, so an unrelated repository never receives a ClineMM-specific predicate; a mandatory obligation that cannot be provisioned (no readable oracle, no executable route) REFUSES activation instead of silently downgrading mandatory work into no work; and an explicit operator override — `=1` to mandate it outside dogfood, `=0` to disable it during dogfood — always wins over the profile default.",
	},
	{
		id: "twl-local-qualification-selection",
		label: "TWL operator-selected local qualification check (task-level authority)",
		// ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01-C1
		// AMENDMENT A1 — EXPLICIT OPERATOR AUTHORIZATION.
		//
		// The earlier requirement made local qualification selection
		// EXCLUSIVELY opt-in. The operator has now explicitly authorized
		// DEFAULT activation in the dogfood profile, so this capability is
		// `DOGFOOD_DEFAULT_ON_QUALIFIED`: ON in dogfood, OFF in stable. The
		// `_QUALIFIED` classification is the honest one, because enabling it
		// makes the mechanism REACHABLE under its own qualified operating
		// mode — it does not widen what the mechanism decides. The check
		// definition stays host data, the workspace must still carry the
		// host-owned applicable artifacts, and an explicit operator opt-out
		// or selection still wins.
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_TWL_LOCAL_QUALIFICATION",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
		justification:
			"EXPLICITLY AUTHORIZED FOR DOGFOOD DEFAULT ACTIVATION by the operator (LQRA-01-C1 amendment A1). This switch selects ONE host-declared LOCAL engineering check (a closed catalog identity, resolved by `resolveLocalQualificationSelection` in task-work-ledger/activation-policy.ts) as the evidence for a task's mandatory qualification. Selecting it authorizes the HOST to execute that check in the existing working copy and to record its pass as qualification authority. A1 supersedes the earlier exclusively-opt-in requirement: an ordinary dogfood launch now binds the check for an ELIGIBLE ClineMM engineering task with NO environment configuration. The qualified operating mode is preserved: the requirement is separate (QAS-01), the check definition is host data the environment can never supply, a generic truthy token resolves to `none`, applicability comes from the host-owned catalog over the ACTUAL workspace, and an explicit operator selection or opt-out still wins over the profile default. See LQRA-01/W4 and LQRA-01-C1/A1.",
	},
	{
		id: "twl-local-qualification-dogfood-default",
		label: "TWL default local executable qualification for eligible ClineMM engineering tasks (behaviour-changing)",
		// ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01-C1
		// AMENDMENT A1 — the DELIVERED capability itself.
		//
		// `resolveLocalQualificationActivation` is the production composition
		// that commits the REQUIREMENT and binds the AUTHORIZED CHECK as one
		// decision. It carries no environment variable of its own on purpose:
		// it is NOT a second configuration framework, it is the composition
		// over the incumbent switches, and its two opt-outs are the
		// operator's own `CLINEMM_TWL_EXECUTABLE_QUALIFICATION` and
		// `CLINEMM_TWL_LOCAL_QUALIFICATION`.
		//
		// It is authority-bearing (it can hold a task's completion until the
		// host-authorized check passes), so it is
		// `DOGFOOD_DEFAULT_ON_QUALIFIED` rather than the unqualified
		// observational class, and it keeps its own qualified mode: only an
		// ELIGIBLE (ledger-carried) engineering task in a workspace that
		// actually carries the host-owned check artifacts is affected, a
		// non-applicable repository imposes nothing, and a check that cannot
		// be declared imposes nothing.
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: null,
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		/**
		 * ACT-CLINEMM-DEV-02B-02 (W3.2/W3.4/W4) — THE DELIVERED capability itself:
		 * TRUSTED CAPABILITY-SET SELECTION for product executable obligations.
		 *
		 * WHAT IT IS. `resolveProductExecutableObligationsActivation` is the
		 * production composition that turns the operator's EXPLICIT capability
		 * selection (`CLINEMM_TWL_LOCAL_QUALIFICATION=<id>[,<id>]`, closed catalog
		 * identities only) plus the incumbent mandate into the authorized
		 * executable-obligation SET the real `VscodeSessionHost.create` caller
		 * supplies to the incumbent plural attach ingress
		 * (`executableObligations`).
		 *
		 * WHY `DOGFOOD_DEFAULT_ON_QUALIFIED` AND NOT `DOGFOOD_DEFAULT_ON`. It is
		 * authority-bearing: a committed executable obligation holds completion
		 * until an independently produced receipt settles it. So it is ON in
		 * dogfood and OFF in stable, and it keeps its OWN qualified operating
		 * mode:
		 *
		 *   - REACHABLE, NEVER AUTHORITATIVE. `DOGFOOD_PROFILE` activates the
		 *     RESOLVER; it never selects a capability. With NO explicit selection
		 *     the composition delegates to the incumbent SINGULAR producer, so an
		 *     ordinary dogfood launch still provisions exactly the one incumbent
		 *     obligation and the new `extension-typecheck` capability stays
		 *     OPT-IN. That is the `EXPLICIT_TRUSTED_CAPABILITY_SELECTION` policy
		 *     this ACT requires, and it is why the new capability never lands on
		 *     an unrelated task or an unsupported repository.
		 *   - The mandate is still separate (VEDD-01): a selection alone imposes
		 *     nothing, and an explicit `=0` still wins.
		 *   - The set is conserved COMPLETELY or refused: a malformed selection,
		 *     an unknown or duplicate identity, or a selected capability this
		 *     workspace does not carry refuses activation instead of silently
		 *     contracting the mandatory set.
		 *   - The stable/SDK default is UNCHANGED: no new mandatory capability
		 *     (`SDK_DEFAULT=NO_NEW_MANDATORY_CAPABILITY`).
		 */
		id: "twl-trusted-capability-set-selection",
		label: "TWL trusted capability-set selection for executable obligations (execution authority)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		// The SELECTION channel is the incumbent operator switch, shared with
		// `twl-local-qualification-selection` on purpose: it is ONE closed
		// catalog selector, not a second environment-variable family.
		overrideEnvVar: "CLINEMM_TWL_LOCAL_QUALIFICATION",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
		justification:
			"ACT-CLINEMM-DEV-02B-02 (W3.2/W3.4): ENABLED AS THE DOGFOOD PROFILE DEFAULT, and QUALIFIED. Enabling it makes the RESOLVER reachable in dogfood; it does NOT select a capability and does NOT impose one. The qualified operating mode is preserved verbatim: (1) the mandate is a separate decision, so a selection alone imposes no obligation; (2) the catalog is CLOSED host data — the operator may only NAME entries, never supply an executable, argument vector, working directory or deadline; (3) with no explicit selection the composition delegates to the incumbent SINGULAR producer, so the stable/SDK default gains NO new mandatory capability and an ordinary dogfood launch is unchanged; (4) the authorized set is conserved COMPLETELY or the activation is refused, so a malformed, unknown, duplicate or inapplicable member can never silently contract the mandatory set; (5) an explicit operator override still wins over the profile default.",
	},
	{
		// ACT-CLINEMM-DOGFOOD-ENGINEERING-CARRIER-ACTIVATION-01 (DECA-01) — the
		// DELIVERED capability itself.
		//
		// `resolveDogfoodEngineeringScope` is the production composition that
		// decides whether an activation is inside the QUALIFIED DOGFOOD
		// ENGINEERING SCOPE, and the effective execution policy consumes that
		// decision to establish the ledger CARRIER. It carries no environment
		// variable of its own on purpose: it is NOT a second configuration
		// framework, it is a composition over the launcher-owned runtime profile
		// and the incumbent host-owned check catalog, and its opt-outs are the
		// operator's own `CLINEMM_TASK_WORK_LEDGER` and `CLINEMM_RUNTIME_PROFILE`.
		//
		// WHAT IT FIXES: before DECA-01 the carrier could only be established by
		// an explicit switch or by a MODEL-SPECIFIC default, so an ordinary
		// dogfood launch obtained the qualified engineering control plane only
		// when the operator happened to run one hard-coded model identity. An
		// incidental provider/model identity no longer decides whether the
		// control plane exists.
		//
		// It is authority-bearing (the carrier is the only place a task
		// qualification requirement can live, EQI-03), so it is
		// `DOGFOOD_DEFAULT_ON_QUALIFIED` rather than the unqualified
		// observational class, and it keeps its own qualified mode: only the
		// dogfood runtime profile, only an ACTUAL workspace carrying the
		// host-owned engineering artifacts, never an unrelated repository and
		// never a stable install. It grants the CARRIER and nothing else — not
		// semantic attestation, not the qualification requirement, not a check
		// selection, not a sandbox permission and not a resource grant.
		id: "twl-dogfood-engineering-carrier",
		label: "TWL dogfood engineering carrier activation (execution authority)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: null,
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
		justification:
			"EXPLICITLY AUTHORIZED FOR DOGFOOD DEFAULT ACTIVATION by the operator (DECA-01 C1: 'GO following operator authorization of model-independent dogfood carrier activation'). The composition is `resolveDogfoodEngineeringScope` in task-work-ledger/local-qualification-selection.ts, consumed by `resolveEffectiveExecutionPolicy` at the host-composition precedence level. The qualified operating mode is preserved: the scope is dogfood-profile-gated and workspace-artifact-gated, an explicit `CLINEMM_TASK_WORK_LEDGER` override still wins in either direction, an incumbent established binding is conserved, the model-specific default table keeps precedence for the identities it configures, and the carrier is separated from semantic-attestation authorization, from the executable qualification requirement, from local check selection and from sandbox/resource authority.",
	},
	{
		id: "twl-executable-qualification-profile",
		label: "TWL executable-qualification experimental profile selector",
		classification: "EXPLICIT_OPT_IN",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION",
		stableDefault: false,
		dogfoodDefault: false,
		dogfoodOnly: false,
		justification:
			"REQUIRES SEPARATE OPERATOR AUTHORITY. This switch is NOT a capability switch: it is the IDENTITY selector for the ONE dedicated EXPERIMENTAL qualification profile (`experimental-demonstration`), resolved by `resolveExecutableQualificationProfile` in task-work-ledger/activation-policy.ts. Selecting it authorizes the experimental demonstration predicate for one exact task and one exact subject root, so it is an authority-bearing operator act and never a profile default. A generic truthy token resolves to `none`, and the selection grants nothing without a committed task qualification requirement (see ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 F12). QAS-01 classifies it here WITHOUT activating it: no default changes, no implicit profile selection and no new demonstration-credit authority.",
	},
	{
		id: "twl-operator-task-scope",
		// ACT-CLINEMM-TWL-TAC-01-C4 (R01a) — the operator's EXPLICIT per-task
		// applicability scope choice, read as the preserved operator
		// environment override.
		//
		// WHAT IT IS. `CLINEMM_TWL_TASK_SCOPE` carries ONE closed operator
		// scope token (`answer-only` | `read-only` | `engineering`, resolved
		// by `readOperatorTaskScopeToken` in
		// task-work-ledger/task-applicability.ts). It is an AUTHORITY INPUT
		// for ONE task occurrence, not a capability bit: the positive ingress
		// is the per-request trusted scope that travels with the accepted
		// start (`Controller.initTask` -> `SdkTaskStartCoordinator.initTask`
		// -> `resolveAndBindTaskApplicabilityForStart`), and this environment
		// variable is the PRESERVED explicit operator override over the same
		// closed vocabulary.
		//
		// WHY `EXPLICIT_OPT_IN` (an exclusion WITH justification). A profile
		// default must NEVER manufacture a per-task scope: defaulting
		// `ENGINEERING` would impose automatic engineering obligations on
		// every dogfood task with NO operator or host act, and defaulting
		// `ANSWER_ONLY` would silently erase a lawful operator choice.
		// ABSENT is the neutral state — the resolver then falls through to a
		// trusted host engineering task authorization and otherwise resolves
		// UNESTABLISHED — and an uninterpretable token resolves
		// UNESTABLISHED, never an engineering grant.
		label: "TWL operator per-task applicability scope choice (task-level authority)",
		classification: "EXPLICIT_OPT_IN",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_TWL_TASK_SCOPE",
		stableDefault: false,
		dogfoodDefault: false,
		dogfoodOnly: false,
		justification:
			"REQUIRES SEPARATE OPERATOR AUTHORITY. This switch is NOT a capability bit: it is the operator's explicit per-task applicability scope token (`answer-only` | `read-only` | `engineering`), the preserved operator environment override over the SAME closed vocabulary as the per-request trusted scope carried with the exact accepted start request (`Controller.initTask` -> `SdkTaskStartCoordinator.initTask`). It is therefore an authority-bearing operator act and never a profile default: a dogfood default of `ENGINEERING` would grant automatic engineering applicability (and commit mandatory executable-qualification obligations) to every task in the install with no operator or host act, and a default of `ANSWER_ONLY` would silently erase a lawful operator choice. The neutral state is ABSENT — the shared resolver `resolveTaskApplicability` then consults a trusted host engineering task authorization and otherwise resolves UNESTABLISHED — and an uninterpretable token resolves UNESTABLISHED, never an engineering grant. Scope is not a tool permission, a capability bit or a repository heuristic: it is one operator decision for one exact task occurrence, conserved on restore and never re-read from a drifted environment.",
	},
	{
		id: "experimental-sandbox",
		label: "Experimental sandbox backend (behaviour-changing)",
		classification: "EXPLICIT_OPT_IN",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_EXPERIMENTAL_SANDBOX",
		stableDefault: false,
		dogfoodDefault: false,
		dogfoodOnly: false,
	},
	{
		id: "prefix-forensics-capture",
		label: "Prefix forensics capture (forensic, private-reasoning adjacent)",
		classification: "TEMPORARY_FORENSIC",
		behaviour: "OBSERVES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_PREFIX_FORENSICS_DIR",
		stableDefault: false,
		dogfoodDefault: false,
		dogfoodOnly: false,
	},
	{
		id: "provider-request-capture",
		label: "Provider-request capture (observational, summary mode by default in dogfood)",
		classification: "DOGFOOD_DEFAULT_ON",
		behaviour: "OBSERVES",
		// ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01): the
		// capture READS a provider request that the model would receive
		// anyway and writes it to the extension's own writable data root.
		// It never changes what the provider is sent, so it does not
		// CHANGE production behaviour and it carries no execution
		// authority.
		//
		// It DOES touch privacy: the incumbent `"full"` mode retains the raw
		// provider payload. The dogfood default is therefore `"summary"`,
		// which retains the correlation, the AG-04 instruction provenance
		// and the payload SUMMARIES, but NO raw payload. The `"full"` mode
		// remains an EXPLICIT OPERATOR SELECTION only.
		authorityImpact: "NONE",
		overrideEnvVar: "CLINE_CAPTURE_PROVIDER_REQUEST",
		// The STABLE profile default is the INCUMBENT truth: the public
		// install has always captured nothing unless the operator asked.
		stableDefault: false,
		// The DOGFOOD profile default is ON — and its MODE is "summary",
		// never "full".
		dogfoodDefault: true,
		dogfoodOnly: false,
		// ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01): the
		// per-profile MODES. The registry never invents a second
		// vocabulary for the capture: the mode values are exactly the
		// incumbent capture vocabulary.
		mode: {
			stable: "off",
			dogfood: "summary",
		},
	},
	{
		// ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01 (RAO-01).
		id: "logical-admission-receipt",
		label: "Logical admission receipt (diagnostic, explicit operator opt-in)",
		// The receipt OBSERVES a decision the envelope already took: it cannot
		// change an admission outcome, an entitlement, a grant evaluation, a
		// recovery policy, a terminal authority or a provider dispatch.
		classification: "EXPLICIT_OPT_IN",
		behaviour: "OBSERVES",
		authorityImpact: "NONE",
		overrideEnvVar: "CLINEMM_LOGICAL_ADMISSION_RECEIPT",
		stableDefault: false,
		// EXCLUDED FROM THE PROFILE DEFAULTS, DELIBERATELY. The ACT that
		// introduced this diagnostic requires it to be DEFAULT_OFF,
		// explicitly opt-in and removable: it exists to close ONE live
		// observation gap (LCAQ-01's authoritative envelope state), and it is
		// removed as soon as that evidence is obtained, the capture is shown
		// insufficient, or a successor observation supersedes it. Enabling it
		// by profile default would contradict the operator's own activation
		// contract for this capture.
		dogfoodDefault: false,
		dogfoodOnly: false,
		justification:
			"ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01 requires this diagnostic to be DEFAULT_OFF and explicitly opt-in (CLINEMM_LOGICAL_ADMISSION_RECEIPT) so that it is removable once LCAQ-01 has its decisive evidence; the operator arms it per qualification launch, never by profile default.",
	},
	{
		// ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
		id: "recovery-observer-boundary-capture",
		label: "Recovery observer boundary capture (bounded diagnostic, dogfood default)",
		// It OBSERVES an evaluation the request-inclusion observer already
		// performs: it appends bounded facts (the inspected request identity,
		// the metadata-independent instruction-content match count, the
		// attribution counts and the readable-text verdict) to the incumbent
		// bounded decision history. It cannot change a recovery decision, an
		// accounting charge, an opportunity, a terminal classification, an
		// invocation, a scheduling decision or a completion outcome, so it is
		// the unqualified observational class.
		classification: "DOGFOOD_DEFAULT_ON",
		behaviour: "OBSERVES",
		authorityImpact: "NONE",
		// The operator override is SUPPORTED in both directions: an explicit
		// truthy token arms the capture and an explicit falsy token disables
		// it, in either profile, because an explicit operator act outranks a
		// profile default.
		overrideEnvVar: "CLINEMM_RECOVERY_OBSERVER_CAPTURE",
		// STABLE DEFAULT OFF: the public install gains no new capture.
		stableDefault: false,
		// DOGFOOD DEFAULT ON: selecting the dogfood profile IS the
		// authorization for this bounded capture (ROBC-01 amendment A1), so
		// the operator needs no environment variable, changes no provider
		// capture mode and predicts no stagnation occurrence. Activation is
		// INDEPENDENT of provider and model identity: the profile is the only
		// input, and no model-scoped table decides it.
		dogfoodDefault: true,
		// An UNKNOWN profile resolves fail-closed to `public` -> `stable`, so
		// UNKNOWN_PROFILE_DEFAULT is OFF without a second rule.
		dogfoodOnly: false,
	},
	{
		// ACT-CLINEMM-VTK-BWA-02-C1 — bounded structured command join.
		//
		// THE CAPABILITY: when the host wires `backgroundJoinMode: "join"`, an
		// ordinary managed `backgroundExec` invocation
		// (`notifyOnCompletion !== true`) JOINS its own job's terminal outcome
		// across the soft wait budget via the incumbent HOBA terminal-await
		// machinery (`CommandJobManager.awaitTerminal`) and returns the
		// terminal result inline instead of returning a running envelope.
		//
		// WHY `DOGFOOD_DEFAULT_ON_QUALIFIED`: it is BEHAVIOUR-CHANGING (an
		// ordinary invocation no longer yields at the soft wait budget) and it
		// is authority-bearing (the host decides when a command's terminal
		// outcome is joined). Its OWN qualified operating mode is preserved
		// verbatim: one authoritative job identity, no relaunch, the command's
		// OWN original execution deadline (no extension), retained abort
		// ownership, an explicit await-failure disposition that never falls
		// through into the running envelope, and explicit detached invocations
		// (`notifyOnCompletion: true`) keep the incumbent running-envelope
		// semantics. The profile changes REACHABILITY, never authority.
		//
		// STABLE DEFAULT OFF: the public install keeps the incumbent `"yield"`
		// policy byte-for-byte, so non-dogfood behaviour is conserved exactly.
		// DOGFOOD DEFAULT ON: the operator-authorized dogfood launch reaches
		// the join with NO environment variable of its own.
		id: "structured-command-join",
		label: "Structured command join (behaviour-changing, qualified)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_STRUCTURED_COMMAND_JOIN",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		id: "code-intelligence",
		// ACT-CLINEMM-ALS-04 — read-only semantic code-intelligence tool.
		//
		// REACHABILITY, not authority: when enabled the host registers the ONE
		// read-only `code_intelligence` tool over the editor's EXISTING language
		// providers.
		//
		// ACT-CLINEMM-ALS-04-C1 (W0 immediate precaution) held this capability at
		// `EXPLICIT_OPT_IN` while the C1 review's P0 read-authority (F01) and
		// publication-continuity (F02) gaps were open. ACT-CLINEMM-ALS-04-C3
		// (F13/F14/F15/F16) closed those gates at the source seam: a coherent
		// synchronous source + disclosed-target authority check now runs at BOTH
		// the dispatch and the publication boundary, session authority
		// revocation/identity is monotonic, and the unsafe `hover` operation is
		// REFUSED before any provider dispatch (`unavailable` /
		// `hover_not_authorized`, no payload, no hidden route).
		//
		// ACT-CLINEMM-ALS-04-DOGFOOD-DEFAULT-01 — OPERATOR-AUTHORIZED DOGFOOD
		// DEFAULT. The operator has explicitly authorized routine dogfood
		// exercise of the C3 source-qualified REDUCED operation set
		// (`definition` / `references`) so that the still-missing actual
		// built-in provider witness (S08) can be acquired under ordinary dogfood
		// selection. The honest classification is `DOGFOOD_DEFAULT_ON_QUALIFIED`:
		// the profile makes the mechanism REACHABLE and does NOT widen what it
		// decides or can read. This is NOT a claim that S08 passed — S08 remains
		// NOT_EXECUTED — and the stable profile stays OFF.
		//
		// STABLE DEFAULT OFF: the public install keeps its incumbent tool set
		// byte-for-byte. DOGFOOD DEFAULT ON: `CLINEMM_RUNTIME_PROFILE=dogfood`
		// alone reaches the tool with no feature override. The existing operator
		// override `CLINEMM_CODE_INTELLIGENCE` still wins in either direction
		// (`=0` is the immediate disable override, `=1` the explicit enable).
		label: "Read-only semantic code intelligence tool (behaviour-changing, reduced scope, source-qualified)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_CODE_INTELLIGENCE",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
		justification:
			"ACT-CLINEMM-ALS-04-DOGFOOD-DEFAULT-01 — ENABLED AS THE DOGFOOD PROFILE DEFAULT BY EXPLICIT OPERATOR AUTHORITY, AS A QUALIFIED CAPABILITY. Basis: the C3 source qualification (ACT-CLINEMM-ALS-04-C3, RED/GREEN) closed F13/F14/F15/F16 at the production seam and left a REDUCED operation set only — `definition` and `references` are retained, while `hover` is refused (`unavailable` / `hover_not_authorized`) before any provider dispatch with zero dispatch and no payload. The operator explicitly authorizes dogfood activation of that reduced set so that the actual built-in TS/JS provider witness (S08) can be acquired under ordinary dogfood selection without a second environment variable; S08 remains NOT_EXECUTED until real evidence arrives, and this classification asserts no S08 qualification. The qualified operating mode is preserved verbatim and NOTHING in it is widened by the profile: `authorityImpact` stays SECURITY_OR_AUTHORITY; the tool still answers only inside an explicitly task/session-authorized workspace under the incumbent read/ignore/deny policy, under editor workspace trust, under realpath containment for the source and EVERY disclosed target, with bounded results, the 5 s deadline and the one in-flight lane; a missing read policy still fails closed (`read_authority_unavailable`, zero dispatch); the coherent dispatch/publication authority gate, session authority identity/revocation and cancellation are untouched; and the operator override still wins in either direction (`CLINEMM_CODE_INTELLIGENCE=0` is the immediate disable override during dogfood, `=1` the explicit enable). The stable profile remains OFF, so the public install gains no new tool and no new read capability.",
	},
	{
		id: "format-document",
		// ACT-CLINEMM-SDT-02-C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01
		// — the ONE model-facing native single-document formatter tool.
		//
		// REACHABILITY, not authority: when enabled the host registers the
		// explicit `format_document` tool that requests the editor's own
		// formatting provider for ONE already-open ordinary document and applies
		// its proposal ONLY through the ALREADY QUALIFIED revision-conditional
		// guarded editor-mutation adapter.
		//
		// CLASSIFICATION: `DOGFOOD_DEFAULT_ON_QUALIFIED`, behaviour CHANGES,
		// authorityImpact SECURITY_OR_AUTHORITY. The capability is never
		// `DOGFOOD_DEFAULT_ON` — it can change a buffer — so the profile makes it
		// REACHABLE and does NOT widen its qualified operating mode: every
		// formatting still requires the incumbent repository-scope authority
		// (`evaluateEditMutationScope`), the incumbent per-operation approval, the
		// editor workspace trust and the provider route; the immutable baseline is
		// bound BEFORE the asynchronous provider call and applied with its ORIGINAL
		// expected revision (a newer live revision is refused, never re-based); the
		// proposal is validated against the frozen baseline's exact UTF-16 line
		// lengths before any effect; and a provider no-result / empty edit list is
		// NEVER reported as a committed change. It is a single-document EXPLICIT
		// action: no format-on-save, no save, no workspace-wide formatting, no
		// provider/executable/arguments/config selected by the model.
		//
		// STABLE DEFAULT OFF: the public install keeps its incumbent tool set
		// byte-for-byte. DOGFOOD DEFAULT ON: `CLINEMM_RUNTIME_PROFILE=dogfood`
		// alone reaches the tool. The operator override `CLINEMM_FORMAT_DOCUMENT`
		// still wins in either direction.
		label: "Native single-document formatter tool (behaviour-changing, revision-conditional, source-qualified)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_FORMAT_DOCUMENT",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
		justification:
			"ACT-CLINEMM-SDT-02-C2 — ENABLED AS THE DOGFOOD PROFILE DEFAULT BY DOGFOOD ACTIVATION POLICY, AS A QUALIFIED CAPABILITY. The delivered runtime capability composes an already-qualified guarded mutation adapter; the profile makes it REACHABLE and does NOT widen what it decides. The qualified operating mode is preserved verbatim: authorityImpact stays SECURITY_OR_AUTHORITY; the tool still requires the incumbent scope authority, per-operation approval, workspace trust and the provider route; it admits only ONE already-open ordinary file document; the baseline is captured BEFORE the provider await and applied with its ORIGINAL expected revision (no silent re-base); the proposal is validated against the frozen baseline before any effect; and a provider no-result/empty edit list is never reported as a formatted effect. The stable profile stays OFF. Native/LIVE provider-runtime observation remains NOT_EXECUTED; this classification asserts no native provider qualification.",
	},
	{
		id: "twl-baseline-relative-admission",
		label: "TWL host-owned baseline-relative obligation admission + settlement (authority-bearing, C3)",
		// ACT-CLINEMM-VE-BRQ-04-C3-C2 — DOGFOOD-ONLY DEFAULT RESTORED AFTER THE
		// COMPOSED SETTLEMENT SOURCE QUALIFICATION CLOSED (D1).
		//
		// This is the activation switch for the NARROW host-owned baseline-relative
		// route that commits ONE pending baseline-relative obligation AND settles
		// it with a typed relative verification receipt through the real compiled
		// Elm kernel. It is AUTHORITY-BEARING.
		//
		// BRQ-04-C3 promoted this to the dogfood default on the C3 slice; C3-C1
		// contained it to OFF while the settlement authority integrity repair was
		// open (authority-owned repeat consistency + exact canonical pair identity,
		// pre-evaluation obligation binding, effect-time currentness). C3-C1 closed
		// those repairs at the actual owner, and C3-C2 closed the remaining COMPOSED
		// controls at the consuming boundary (S01-S07 / Q01-Q12) plus the mandatory
		// final executable gates on the committed subject. With the composed
		// settlement source qualification complete, the dogfood-only default is
		// restored through this registry; the stable, default, unset and other
		// profiles remain OFF.
		//
		// The qualified operating mode is unchanged and NOTHING is widened by the
		// default: a relative settlement still requires separate host-owned
		// obligation authorization, the authority-owned bounded repeat-consistency
		// policy, the explicit assurance mapping and the consuming-effect re-check,
		// and an absolute obligation is never converted. ENABLING makes the
		// capability REACHABLE, never AUTHORITATIVE.
		//
		// An explicit operator override wins in either direction
		// (`CLINEMM_TWL_BASELINE_RELATIVE_ADMISSION=0` is the immediate disable,
		// `=1` the explicit opt-in used by disposable qualification fixtures).
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_TWL_BASELINE_RELATIVE_ADMISSION",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
		justification:
			"ACT-CLINEMM-VE-BRQ-04-C3-C2: DOGFOOD-ONLY DEFAULT ON, AS A QUALIFIED AUTHORITY-BEARING CAPABILITY. Basis: C3-C1 repaired the settlement authority at the actual owner (authority-owned repeat consistency and exact canonical pair identity resolved from owned records; the complete obligation association bound BEFORE the candidate evaluation; effect-time re-resolution and re-derivation inside the serialized consuming pre-check) and C3-C2 closed the remaining COMPOSED settlement controls through the real compiled-kernel + durable ledder route (S01 eligible PASS / BASELINE_PRESERVED with absolute independence, S02 bounded host-observation assurance fail-closed on unsupported requirements and repeat-consistency/retained-evidence compatibility, S03 at-most-one committed relative receipt with a separate valid request still eligible, S04 pre-evaluation obligation association, S05 consuming-effect ordering, S06 authoritative inventory + authorized additive coverage, S07 roster Q01-Q12), with the mandatory final gates executed on the committed subject (canonical formal+c correspondence target, compiled Elm suite, TS suites, CSQ02A absolute conservation, repository hygiene, extension typecheck). ENABLING makes the capability REACHABLE, never AUTHORITATIVE: a relative obligation still requires separate host-owned obligation authorization, the authority-owned bounded repeat-consistency policy (two independently executed agreeing observations per side), the explicit assurance mapping (only the bounded local host-observation class satisfies host_verification; executable_verification and semantic_attestation refuse) and the consuming-effect re-check, and an absolute obligation is never converted or satisfied by a relative receipt. The stable, default, unset and other profiles stay OFF. An explicit operator override still wins in either direction. The guarantee remains bounded, in-process local host-owned committed-subject qualification; report provenance, OS isolation, continuous integrity and durable cross-restart BRQ evidence authority remain NOT_ESTABLISHED.",
	},
	{
		id: "task-evidence-view",
		label: "Task-scoped evidence inspection view (read-only, explicit operator grant)",
		classification: "EXPLICIT_OPT_IN",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_TASK_EVIDENCE_VIEW",
		stableDefault: false,
		dogfoodDefault: false,
		dogfoodOnly: false,
		justification:
			"REQUIRES SEPARATE OPERATOR AUTHORITY. ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01: the task-scoped evidence view is DEFAULT_OFF by explicit operator decision. Enabling this switch alone discloses NOTHING: the capability is reachable only when this switch AND a host-recorded, task-bound, view-scoped operator grant are BOTH present, and every read revalidates the current binding, the committed task identity, the live grant lifecycle and the admitted view category at the disclosure boundary. The stable and dogfood profiles both leave it OFF, because the disclosure of task evidence is authority-bearing and requires an explicit per-task operator act; an explicit operator override still wins in either direction.",
	},
	{
		// ACT-CLINEMM-AA-05-10-REPOSITORY-INSPECTION-WORKFLOW-QUALIFICATION-01 —
		// the DELIVERED read-only, pure, bounded structured-data inspection
		// operation (`inspect_json`).
		//
		// REACHABILITY ONLY, AND AUTHORITY-FREE: when this bit is ON the host
		// registers the `inspect_json` tool. The operation opens NO path,
		// resolves NO reference, discovers NO resource, spawns NO subprocess,
		// invokes NO program, contacts NO network and mutates NOTHING; it is a
		// bounded deterministic transformation of the JSON TEXT the caller
		// supplies. It therefore confers no new authority, reads no new
		// resource and changes no incumbent shell or approval decision.
		//
		// WHY `DOGFOOD_DEFAULT_ON_QUALIFIED`: it is a DELIVERED runtime
		// capability with a schema that refuses anything but bounded
		// caller-supplied data, so the dogfood profile must reach it without an
		// environment variable of its own (the protected dogfood invariant),
		// while its qualified operating mode — strict schema, closed mode
		// union, exact (never expression) selectors, explicit
		// truncated/malformed/missing/ambiguous/unsupported states, input and
		// output budgets, no digest, no resource access — is preserved
		// verbatim: the profile changes REACHABILITY, never authority.
		//
		// STABLE DEFAULT OFF: the public install keeps its incumbent tool set
		// byte-for-byte. The operator override `CLINEMM_STRUCTURED_DATA_INSPECTION`
		// still wins in either direction.
		id: "structured-data-inspection",
		label: "Read-only pure structured JSON inspection tool (bounded, authority-free)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "NONE",
		overrideEnvVar: "CLINEMM_STRUCTURED_DATA_INSPECTION",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		// ACT-CLINEMM-AA-05-21-MODEL-CALLABLE-REPOSITORY-INSPECTION-01 — the
		// DELIVERED read-only, independently-authorized repository inspection
		// tools (`list_repository_files`, `inspect_git`).
		//
		// REACHABILITY ONLY: when this bit is ON the host registers the two
		// tools. Neither tool carries any authority of its own — every call
		// requires the incumbent session read authority, active owner identity,
		// editor trust and the per-path `.clineignore` disclosure boundary
		// supplied by the host seam; an absent fact fails closed. The capability
		// preserves its qualified operating mode verbatim: bounded inventories,
		// a fixed read-only Git fact set, real authorization before disclosure
		// and no mutation.
		//
		// WHY `EXPLICIT_OPT_IN` (EXCLUDED from the dogfood default) — CORRECTED
		// BY ACT-CLINEMM-AA-05-21-C1:
		//
		// AA-05-21 registered this capability as `DOGFOOD_DEFAULT_ON_QUALIFIED`
		// with `dogfoodDefault: true`, but the MANDATORY qualification that the
		// `_QUALIFIED` class promises — the fresh Dafny F1–F8 formal successor
		// and the source-admission gates on the exact final source — had NOT
		// executed. The profile LABEL is not a receipt. A capability that
		// carries `SECURITY_OR_AUTHORITY` may not become a dogfood DEFAULT
		// before that qualification exists, so it is honestly recorded here as
		// the excluded class the incumbent governance already provides: an
		// explicit operator act is required, and the profile default never
		// enables it.
		//
		// WHAT DOES NOT CHANGE: enabling it (by the explicit operator override
		// `CLINEMM_REPOSITORY_INSPECTION`) is still REACHABILITY only. Every
		// call requires the incumbent session read authority, active owner
		// identity, editor trust and the per-path `.clineignore` disclosure
		// boundary supplied by the host seam; an absent fact fails closed.
		// Independent consent and resource authority for both tools are
		// preserved under every activation state.
		//
		// STABLE DEFAULT OFF: the public install keeps its incumbent tool set
		// byte-for-byte. The operator override `CLINEMM_REPOSITORY_INSPECTION`
		// remains the explicit opt-in (in either direction) and is the ONLY
		// way to make the two tools reachable until the mandatory qualification
		// is complete.
		id: "repository-inspection",
		label: "Read-only repository inspection tools (list_repository_files, inspect_git)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: "CLINEMM_REPOSITORY_INSPECTION",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
		justification:
			"ACT-CLINEMM-AA-05-21-C1: EXCLUDED from the dogfood default because the mandatory qualification (fresh Dafny F1–F8 formal successor and source-admission gates on the exact final source) had not executed when AA-05-21 registered it as DOGFOOD_DEFAULT_ON_QUALIFIED. The capability is authority-bearing (SECURITY_OR_AUTHORITY), so an unqualified default activation is not permitted; it is honestly recorded as EXPLICIT_OPT_IN with dogfoodDefault false. The explicit operator override CLINEMM_REPOSITORY_INSPECTION remains the single, separate consent that makes the two tools reachable, and enabling the flag stays REACHABILITY only — every call still requires incumbent session read authority, active owner identity, editor trust and the per-path disclosure boundary, and an absent fact fails closed. Default activation may be re-qualified only by an ACT that runs the mandatory formal and source-admission gates on the exact final candidate source.",
	},
	{
		// ACT-CLINEMM-HAA-04-03-C3 — the DELIVERED content-free context-economics
		// preparation-attribution capture.
		//
		// THE CAPABILITY: the bounded RETAINED seam that observes ONE actual
		// provider-message preparation (`prepareProviderMessagesForApi`) and
		// retains content-free counts, scoped identities, enum classifications
		// and the kernel-derived E2 signed stage net / E3 series class. Its
		// records reach the INCUMBENT incident export through the incumbent
		// fixed archive member; no new store, no new protocol, no new upload.
		//
		// WHY THE UNQUALIFIED `DOGFOOD_DEFAULT_ON`: the capture is OBSERVATIONAL
		// and carries NO execution authority — it changes no request, no
		// admission outcome, no scheduling, no provider dispatch, no cache and
		// no recovery decision, and it retains NO raw prompt, message, tool
		// payload, path, header or credential (counts, opaque ids and enums
		// only). The registry's rule for the unqualified class is therefore met
		// exactly: observational AND free of security/authority impact.
		//
		// WHY `dogfoodOnly` AND WHY THE ACTIVATION SEAM ALSO GATES ON PROFILE:
		// the operator's decision for ACT-CLINEMM-HAA-04-03-C3 is
		// DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF — the trusted launcher-owned
		// `CLINEMM_RUNTIME_PROFILE=dogfood` marker is the ONLY authority that
		// may reach this capture. `dogfoodOnly` makes the STABLE PROFILE
		// default OFF; the activation seam applies the further restriction
		// that NO override may enable this new capture outside the dogfood
		// profile in this ACT, so public/stable/unset/unknown/malformed
		// profiles stay OFF even under an apparent enable.
		//
		// The explicit operator override is supported in BOTH directions inside
		// dogfood: `=0` is the immediate disable, and a disabled capture is
		// never re-armed by a later profile default.
		id: "haa0403-context-economics-attribution-capture",
		label: "HAA-04-03 content-free preparation attribution capture (observational, dogfood default)",
		classification: "DOGFOOD_DEFAULT_ON",
		behaviour: "OBSERVES",
		authorityImpact: "NONE",
		overrideEnvVar: "CLINEMM_HAA_CONTEXT_ATTRIBUTION_CAPTURE",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: true,
		justification:
			"ACT-CLINEMM-HAA-04-03-C3: OPERATOR-AUTHORIZED DOGFOOD DEFAULT (operator decision 2026-12-21: 'approved default ON for dogfood'). The capture is content-free and observational (counts, signed deltas, scoped opaque ids, enums, bounded retention accounting) and carries no execution authority, so it is the unqualified DOGFOOD_DEFAULT_ON class. The stable/public/other profiles remain OFF and this ACT allows no override to enable the new capture outside dogfood; inside dogfood an explicit operator disable wins and is never re-armed by a later default. Activation happens ONCE at the extension activation seam (`applyDogfoodFeatureActivationProfile`) before any SDK session is created.",
	},
	{
		// ACT-CLINEMM-HAA-05-02-MYC-RECALL-PROVENANCE-AND-AUTHORITY-CONSERVATION-01
		// — the DELIVERED bounded RECALL-PROVENANCE carrier on the
		// acquisition -> first-request route.
		//
		// THE CAPABILITY: the session-start `myc prime` acquisition mints a
		// typed, privacy-preserving provenance record (host-owned occurrence,
		// host-requested scope as a digest, source identity, consumed-content
		// SHA-256 and a derived availability), and the first `beforeModel`
		// contribution that CONSUMES that recall attaches it to the existing
		// request-metadata bag under a key DISTINCT from the AG-04 instruction
		// provenance and states the data-only source class in the model-facing
		// envelope.
		//
		// WHY `DOGFOOD_DEFAULT_ON_QUALIFIED` AND NOT THE UNQUALIFIED CLASS: the
		// capability is authority-free (recalled data is `authorization: none`
		// and the host's own authorization remains sole authority), but it
		// CHANGES the model-facing envelope of the existing prime packet by
		// making the data-only source class explicit. The registry's rule is
		// that a behaviour-changing capability is enabled in dogfood only as a
		// QUALIFIED capability — the profile makes it REACHABLE, it never
		// widens what it decides. The mechanism keeps its own qualified
		// operating mode: an incomplete or inconsistently bound observation is
		// never promoted to a complete scoped record.
		//
		// STABLE DEFAULT OFF: the public install keeps its incumbent envelope
		// and its incumbent (absent) metadata byte-for-byte — the OFF path is
		// conserved exactly. The operator override `CLINEMM_MYC_RECALL_PROVENANCE`
		// wins in either direction (including an explicit disable in dogfood).
		id: "myc-recall-provenance",
		label: "MYC recall provenance carrier (observational metadata + data-only source class, dogfood default)",
		classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		behaviour: "CHANGES",
		authorityImpact: "NONE",
		overrideEnvVar: "CLINEMM_MYC_RECALL_PROVENANCE",
		stableDefault: false,
		dogfoodDefault: true,
		dogfoodOnly: false,
	},
	{
		// ACT-CLINEMM-HAA-05-03-HOST-MEDIATED-EXTENSION-CAPABILITY-CONTRACT-01
		// — the bounded OPERATOR-ADMITTED extension hook contribution route.
		//
		// THE CAPABILITY: when the host is given an operator-owned
		// `extensionHookAdmission` policy, the session-runtime composition
		// boundary admits an extension's `afterTool` result-transformation
		// contribution ONLY on an explicit operator grant (a manifest
		// declaration alone never admits); every other hook stage and the
		// host's own `config.hooks` are conserved, and the bounded decision is
		// observable. With no policy the incumbent composition route is
		// conserved byte-for-byte (LEGACY, outside the qualified domain).
		//
		// WHY `EXPLICIT_OPT_IN` (EXCLUDED from dogfood): the route is
		// AUTHORITY-BEARING — enabling it decides THAT an extension's
		// contribution takes effect. A profile default must NEVER manufacture
		// a capability grant from plugin metadata or from selecting dogfood;
		// the grant is SEPARATE OPERATOR AUTHORITY supplied as host
		// configuration. Activation makes the route REACHABLE, never
		// authoritative: without an explicit operator grant nothing is
		// admitted.
		id: "host-mediated-extension-hook-admission",
		label: "Host-mediated extension hook contribution admission (operator-granted, afterTool result transformation)",
		classification: "EXPLICIT_OPT_IN",
		behaviour: "CHANGES",
		authorityImpact: "SECURITY_OR_AUTHORITY",
		overrideEnvVar: null,
		stableDefault: false,
		dogfoodDefault: false,
		dogfoodOnly: false,
		justification:
			"ACT-CLINEMM-HAA-05-03: EXCLUDED from the dogfood profile because the route is authority-bearing and REQUIRES SEPARATE OPERATOR AUTHORITY. Enabling the route only makes it reachable; an extension's contribution is admitted ONLY by an explicit operator-owned `extensionHookAdmission` grant supplied as host configuration. A profile default must not manufacture a capability grant, so no dogfood default is set and no generic permission engine or self-granted privilege is introduced.",
	},
] as const

/**
 * The registry indexed by feature identity.
 *
 * A duplicate identity is a programming error: the LAST definition would
 * silently win, so the map is built with an explicit guard that throws at
 * module load rather than letting a shadowed entry drift.
 */
const REGISTRY_BY_ID: ReadonlyMap<DogfoodFeatureId, DogfoodFeatureDefinition> = (() => {
	const map = new Map<DogfoodFeatureId, DogfoodFeatureDefinition>()
	for (const definition of DOGFOOD_FEATURE_REGISTRY) {
		if (map.has(definition.id)) {
			throw new Error(`DOGFOOD_FEATURE_REGISTRY contains a duplicate feature identity: ${definition.id}`)
		}
		map.set(definition.id, definition)
	}
	return map
})()

/**
 * The definition of one feature, or `undefined` when it is not registered.
 */
export function getDogfoodFeatureDefinition(id: DogfoodFeatureId): DogfoodFeatureDefinition | undefined {
	return REGISTRY_BY_ID.get(id)
}

/**
 * The registry's feature identities, in declaration order.
 */
export function listDogfoodFeatureIds(): readonly DogfoodFeatureId[] {
	return DOGFOOD_FEATURE_REGISTRY.map((definition) => definition.id)
}

/**
 * Parse ONE operator override value.
 *
 * The parsing vocabulary is shared with the established dogfood
 * diagnostic-profile resolver, so an operator who learned one knob has
 * learned them all:
 *
 *   - `1` / `true` / `yes`  (case-insensitive, whitespace-tolerant) -> ON
 *   - `0` / `off` / `false`                                   -> OFF
 *   - anything else, or an ABSENT value                       -> no override
 *
 * The return distinguishes "no override" from "malformed override", because
 * the two have different disclosure consequences: a malformed override is
 * REPORTED, an absent one is silent.
 */
export function parseDogfoodFeatureOverride(raw: string | undefined): {
	readonly override: boolean | undefined
	readonly malformed: boolean
	readonly malformedReason: string | null
} {
	if (raw === undefined) {
		return { override: undefined, malformed: false, malformedReason: null }
	}
	const normalized = raw.trim().toLowerCase()
	if (normalized.length === 0) {
		// An EMPTY value is treated as ABSENT (it is how an operator clears a
		// value in a shell profile), not as malformed.
		return { override: undefined, malformed: false, malformedReason: null }
	}
	if (FEATURE_FALSY_TOKENS.has(normalized)) {
		return { override: false, malformed: false, malformedReason: null }
	}
	if (FEATURE_TRUTHY_TOKENS.has(normalized)) {
		return { override: true, malformed: false, malformedReason: null }
	}
	return {
		override: undefined,
		malformed: true,
		malformedReason: "the override value is not a recognized boolean token; it was ignored and the profile default was used",
	}
}

/**
 * Resolve ONE feature's effective state.
 *
 * Pure / synchronous / no I/O / no side effects. `process.env` is READ,
 * never written.
 *
 * Precedence (frozen):
 *
 *   1. Explicit operator override (the feature's own env var):
 *        truthy token -> ON
 *        falsy token  -> OFF
 *        malformed    -> fall through to (2), with the reason reported
 *   2. Profile default:
 *        dogfood -> the feature's dogfood default
 *        stable  -> the feature's stable default
 *
 * The `dogfoodOnly` confinement is applied to the PROFILE DEFAULT: a
 * dogfood-confined feature is OFF in the stable profile whatever its stable
 * default says. An operator override is still honoured in either profile,
 * because the override is an explicit operator act, not a profile default.
 *
 * ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01) — MODE-SHAPED
 * FEATURES
 * ------------------------------------------------------
 * A feature that declares a `mode` is not on/off: its activation is a MODE
 * (`"off" | "summary" | "full"`). Such a feature is resolved with the
 * INCUMBENT vocabulary of that mechanism, NOT the boolean vocabulary:
 *
 *   - the operator override is read with the MODE's own parser, so the
 *     operator's exact selection ("off" / "summary" / "full") is honoured
 *     and a MALFORMED value falls through to the profile default with the
 *     reason reported;
 *   - the profile default is the profile's MODE;
 *   - `enabled` is DERIVED from the mode (`mode !== "off"`), so the
 *     registry never carries two competing truths for one feature.
 */
export function resolveDogfoodFeatureState(
	definition: DogfoodFeatureDefinition,
	env: NodeJS.ProcessEnv,
	profile: FeatureProfile,
): ResolvedDogfoodFeatureState {
	const raw = definition.overrideEnvVar === null ? undefined : env[definition.overrideEnvVar]
	if (definition.mode !== undefined) {
		return resolveModeShapedFeatureState(definition, raw, env, profile)
	}
	const parsed = parseDogfoodFeatureOverride(raw)
	if (parsed.override !== undefined) {
		return {
			id: definition.id,
			label: definition.label,
			classification: definition.classification,
			behaviour: definition.behaviour,
			authorityImpact: definition.authorityImpact,
			enabled: parsed.override,
			source: parsed.override ? "ENV_OVERRIDE_ON" : "ENV_OVERRIDE_OFF",
			profile,
			overrideEnvVar: definition.overrideEnvVar,
			malformedOverrideReason: null,
			dogfoodOnly: definition.dogfoodOnly,
			mode: null,
		}
	}
	// The profile default.
	const profileDefault =
		profile === "dogfood" ? definition.dogfoodDefault : definition.dogfoodOnly ? false : definition.stableDefault
	return {
		id: definition.id,
		label: definition.label,
		classification: definition.classification,
		behaviour: definition.behaviour,
		authorityImpact: definition.authorityImpact,
		enabled: profileDefault,
		source: "PROFILE_DEFAULT",
		profile,
		overrideEnvVar: definition.overrideEnvVar,
		malformedOverrideReason: parsed.malformedReason,
		dogfoodOnly: definition.dogfoodOnly,
		mode: null,
	}
}

/**
 * The recognized MODE tokens of a MODE-shaped feature.
 *
 * ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01). The tokens
 * are the incumbent capture vocabulary, EXACTLY as the incumbent resolver
 * accepts them: case-insensitive and whitespace-tolerant.
 */
const FEATURE_MODE_TOKENS: ReadonlySet<string> = new Set(["off", "summary", "full"])

/**
 * Resolve a MODE-SHAPED feature's effective state.
 *
 * The operator override is parsed with the MODE's own vocabulary, so the
 * operator's exact selection is honoured. A MALFORMED value never fails
 * open: it falls through to the profile default and the reason is
 * REPORTED, exactly as the boolean path does.
 */
function resolveModeShapedFeatureState(
	definition: DogfoodFeatureDefinition,
	raw: string | undefined,
	env: NodeJS.ProcessEnv,
	profile: FeatureProfile,
): ResolvedDogfoodFeatureState {
	const modes = definition.mode as DogfoodFeatureModeProfile
	const normalized = typeof raw === "string" ? raw.trim().toLowerCase() : ""
	const hasOverride = normalized.length > 0 && FEATURE_MODE_TOKENS.has(normalized)
	const malformedReason =
		normalized.length > 0 && !FEATURE_MODE_TOKENS.has(normalized)
			? "the override value is not a recognized mode token; it was ignored and the profile default was used"
			: null
	const profileMode: DogfoodFeatureMode = profile === "dogfood" ? modes.dogfood : definition.dogfoodOnly ? "off" : modes.stable
	const mode: DogfoodFeatureMode = hasOverride ? (normalized as DogfoodFeatureMode) : profileMode
	// ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01) — P1
	// CORRECTION: the attribution must describe the ACTUAL override.
	//
	// A MODE-shaped feature is not on/off, so a single "ENV_OVERRIDE_ON"
	// verdict cannot describe every override:
	//
	//   - an explicit `"off"`   -> the operator DISABLED the feature:
	//                              ENV_OVERRIDE_OFF.
	//   - an explicit `"summary"`
	//     or `"full"`           -> the operator SELECTED a mode: the
	//                              feature is active, so ENV_OVERRIDE_ON.
	//   - the profile default   -> PROFILE_DEFAULT.
	//
	// The prior verdict attributed EVERY recognized override to
	// ENV_OVERRIDE_ON, which reported an explicit operator DISABLE as an
	// operator ENABLE. The disclosure is now truthful about the direction
	// of the operator's act, and the profile default is still distinct
	// from an operator override.
	return {
		id: definition.id,
		label: definition.label,
		classification: definition.classification,
		behaviour: definition.behaviour,
		authorityImpact: definition.authorityImpact,
		enabled: mode !== "off",
		source: hasOverride ? (mode === "off" ? "ENV_OVERRIDE_OFF" : "ENV_OVERRIDE_ON") : "PROFILE_DEFAULT",
		profile,
		overrideEnvVar: definition.overrideEnvVar,
		malformedOverrideReason: malformedReason,
		dogfoodOnly: definition.dogfoodOnly,
		mode,
	}
}

/**
 * Resolve EVERY registered feature's effective state.
 *
 * The result is a MAP keyed by the feature identity, so a consumer reads
 * `states.get("hep-compaction-shadow")` rather than depending on the
 * registry's declaration order.
 */
export function resolveDogfoodFeatureStates(
	env: NodeJS.ProcessEnv = process.env,
	profile: FeatureProfile = toFeatureProfile(resolveClineMmRuntimeProfile(env)),
): ReadonlyMap<DogfoodFeatureId, ResolvedDogfoodFeatureState> {
	const states = new Map<DogfoodFeatureId, ResolvedDogfoodFeatureState>()
	for (const definition of DOGFOOD_FEATURE_REGISTRY) {
		states.set(definition.id, resolveDogfoodFeatureState(definition, env, profile))
	}
	return states
}

/**
 * Resolve ONE feature's effective ENABLED bit.
 *
 * This is the function production activation paths call. It is the ONLY
 * place a feature's activation decision is read from the registry.
 */
export function isDogfoodFeatureEnabled(
	id: DogfoodFeatureId,
	env: NodeJS.ProcessEnv = process.env,
	profile: FeatureProfile = toFeatureProfile(resolveClineMmRuntimeProfile(env)),
): boolean {
	const definition = REGISTRY_BY_ID.get(id)
	if (definition === undefined) {
		// An UNREGISTERED feature is OFF: fail closed. A selector that is
		// not in the registry cannot be activated by a profile default.
		return false
	}
	return resolveDogfoodFeatureState(definition, env, profile).enabled
}

/**
 * The feature identities whose dogfood default is ON.
 *
 * This is the authoritative list of features that an ordinary dogfood
 * launch activates WITHOUT any individual environment variable.
 *
 * ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01: the list now covers BOTH
 * default-on classifications — `DOGFOOD_DEFAULT_ON` (observational,
 * authority-free) and `DOGFOOD_DEFAULT_ON_QUALIFIED` (a delivered
 * capability whose own ACT already qualified its operating mode).
 *
 * The two lists are kept SEPARATE as well, so a consumer that requires
 * the stricter guarantee (observational, authority-free, enabled with no
 * further qualification at all) can still ask for exactly that set.
 */
export function listDogfoodDefaultOnFeatureIds(): readonly DogfoodFeatureId[] {
	return DOGFOOD_FEATURE_REGISTRY.filter(
		(definition) =>
			(definition.classification === "DOGFOOD_DEFAULT_ON" ||
				definition.classification === "DOGFOOD_DEFAULT_ON_QUALIFIED") &&
			definition.dogfoodDefault,
	).map((definition) => definition.id)
}

/**
 * The feature identities that are default-on in dogfood AND carry no
 * security/authority impact — i.e. the ones that are enabled with NO
 * further qualification at all.
 *
 * ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01: this is the narrower set that the
 * unqualified guarantee applies to. The `DOGFOOD_DEFAULT_ON_QUALIFIED`
 * members are deliberately NOT in it: they are enabled in dogfood, but each
 * one keeps its own mechanism's qualified operating mode, its own safety
 * boundary and its own authorization requirement.
 */
export function listUnqualifiedDogfoodDefaultOnFeatureIds(): readonly DogfoodFeatureId[] {
	return DOGFOOD_FEATURE_REGISTRY.filter(
		(definition) =>
			definition.classification === "DOGFOOD_DEFAULT_ON" &&
			definition.dogfoodDefault &&
			definition.authorityImpact === "NONE" &&
			definition.behaviour === "OBSERVES",
	).map((definition) => definition.id)
}
