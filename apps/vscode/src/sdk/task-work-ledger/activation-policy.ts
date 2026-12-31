/**
 * ACT-CLINEMM-TWL-MODEL-DEFAULTS-01 — EFFECTIVE EXECUTION POLICY.
 *
 * One typed resolution authority for the two independent activation settings the
 * Task Work Ledger host owns:
 *
 *   - TWL enablement (historically `isTaskWorkLedgerEnabled`, environment only);
 *   - semantic-attestation authorization
 *     (historically `isSemanticAttestationAuthorized`, environment only).
 *
 * Before this module both were `process.env`-only booleans, so an execution
 * activation could not carry a MODEL-SPECIFIC default: every caller had to set a
 * process-wide environment variable, and the ledger was either on for every
 * model or off for every model.
 *
 * This module is deliberately NOT a model registry and NOT a new configuration
 * file. Model METADATA (capabilities, context windows, pricing, resolution
 * order) continues to live in the SDK model catalog and in `models.json`. What is
 * declared here is one thing only: the BUILT-IN execution-activation default for
 * the exact provider/model identities the host has deliberately configured. It is
 * keyed by exact identity — never by display-name substring — and every other
 * identity falls through to the pre-existing disabled behaviour.
 *
 * Precedence for a NEW execution activation (highest first):
 *
 *   1. explicit environment override  — `CLINEMM_TASK_WORK_LEDGER`,
 *      `CLINEMM_TWL_SEMANTIC_ATTESTATION`;
 *   2. explicit model-profile preference (where the profile surface exposes one);
 *   3. effective model configuration default (this module's table);
 *   4. existing disabled fallback.
 *
 * Two invariants matter for correctness:
 *
 *   - ABSENT is not FALSE. An unset (or blank) environment switch falls through
 *     to the next precedence level; an explicitly FALSE one does not. Both are
 *     represented, never collapsed into a boolean.
 *   - A value the host cannot interpret is treated as an explicit DISABLE, so a
 *     typo can never silently turn an experimental execution architecture on.
 *
 * `process.env` is only ever READ here. Model-specific activation is carried
 * through `bindSessionExecutionPolicy` / `peekSessionExecutionPolicy`, which is
 * the same in-memory, session-keyed handoff discipline the objective handoff and
 * the model-behavior config binding already use — never by mutating the
 * environment.
 */

import { isDogfoodFeatureEnabled } from "../dogfood-feature-profile"
import { resolveClineMmRuntimeProfile } from "../dogfood-runtime-profile"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE, type TWLQualificationRequirement } from "./contracts"

/** Where an effective setting came from. */
export type ExecutionPolicySource =
	| "environment"
	| "model_profile"
	| "model_configuration_default"
	| "host_composition"
	/**
	 * ACT-CLINEMM-VERIFIED-EXECUTION-DOGFOOD-DEFAULTS-01 (VEDD-01): the
	 * DOGFOOD PROFILE DEFAULT.
	 *
	 * This level exists because the dogfood profile is now an
	 * operator-authorized ACTIVATION SOURCE in its own right for Verified
	 * Execution: the requirement is reachable in an ordinary dogfood launch
	 * with NO environment variable set. It is deliberately DISTINCT from
	 * `environment` (the operator's own explicit act, including an explicit
	 * disable) and from `disabled_default` (the intrinsic SDK default).
	 *
	 * Provenance is not decoration: capability availability, the task-level
	 * requirement and the provisioning boundary all have to be able to say
	 * WHICH of the three sources established the decision, because they grant
	 * different things.
	 */
	| "dogfood_profile_default"
	| "disabled_default"

/** One resolved setting. `enabled` and its provenance travel together. */
export interface ExecutionPolicySetting {
	readonly enabled: boolean
	readonly source: ExecutionPolicySource
}

/**
 * The effective policy for one execution activation.
 *
 * The two settings are INDEPENDENT: enabling the ledger must never silently
 * authorize the model to dispose of semantic obligations, and a model default for
 * one never implies the other.
 */
export interface EffectiveExecutionPolicy {
	readonly taskWorkLedger: ExecutionPolicySetting
	readonly semanticAttestation: ExecutionPolicySetting
	/**
	 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	 * -CORRECTION-01 (W2): the HOST-OWNED task-level executable-qualification
	 * REQUIREMENT.
	 *
	 * It is INDEPENDENT of the two settings above: it says the TASK must be
	 * qualified by EXECUTABLE evidence, independently of whether the ledger is
	 * enabled and independently of how the task's obligations may settle.
	 *
	 * `enabled` is false for the LEGACY default, which preserves every
	 * incumbent behaviour exactly.
	 */
	readonly executableQualification: ExecutionPolicySetting
	/**
	 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
	 * TERMINAL CONTAINMENT AMENDMENT): the EXPLICITLY DEDICATED EXPERIMENTAL
	 * PROFILE the demonstration predicate may run under.
	 *
	 * The requirement above says the TASK must be qualified by executable
	 * evidence. It does NOT say that the experimental demonstration predicate
	 * is applicable to the task: the predicate evaluates ONE exact subject with
	 * a host-owned oracle, and inferring its applicability from the presence of
	 * a directory in the workspace is an authority substitution.
	 *
	 * A BOOLEAN IS NOT A PROFILE. The predecessor authorized the predicate from
	 * a bare truthy switch, so ANY activation that set it — in any runtime
	 * profile, against any subject — obtained demonstration credit. That is not
	 * a dedicated profile: nothing about it was dedicated to the experiment.
	 *
	 * So the authorization is the IDENTITY of one dedicated experimental
	 * profile, selected by the operator with its exact name. The resolution is
	 * fail-closed in the strong sense: an ABSENT selector is `none`, and a
	 * selector that names anything other than the dedicated profile — including
	 * a generic truthy token such as `1` or `true` — is an EXPLICIT `none`. A
	 * generic request therefore keeps its REQUIREMENT and obtains NO
	 * demonstration credit.
	 *
	 * It is deliberately inactive unless the requirement is ALSO in force: a
	 * profile selection with no requirement grants nothing.
	 */
	readonly executableQualificationProfile: TWLExecutableQualificationProfileSetting
	/**
	 * ACT-CLINEMM-QUALIFICATION-AUTHORITY-SEPARATION-01 (QAS-01, W2): the
	 * HOST-OWNED TASK-LEVEL QUALIFICATION REQUIREMENT, SEPARATE from the
	 * capability decision above.
	 *
	 * This field answers exactly one question: does THIS activation's task have
	 * to be qualified by EXECUTED evidence? Its LEGACY case is `none`, which
	 * preserves every incumbent behaviour exactly. It is never derived from
	 * availability: an available capability does not create a requirement here,
	 * and a missing one does not erase it.
	 *
	 * It is established at task admission from the operator's own mandate or
	 * from a trusted host task authorization — never from a model turn.
	 *
	 * OPTIONAL on purpose: `resolveEffectiveExecutionPolicy` ALWAYS sets it, so
	 * every production policy carries the decision; a hand-built policy literal
	 * (a test fixture, a legacy caller) may omit it, and an ABSENT value resolves
	 * to the LEGACY default (`none`) rather than to an implicit requirement.
	 */
	readonly taskQualificationRequirement?: TaskQualificationRequirementSetting
	/** The normalized provider identity the policy was resolved against. */
	readonly providerId: string | null
	/** The normalized model identity the policy was resolved against. */
	readonly modelId: string | null
}

/**
 * An explicit per-profile preference.
 *
 * The existing model-profile surface carries provider/model configuration and does
 * not yet author execution preferences, so production wiring supplies
 * `undefined` today. The seam is typed and honoured so that the day the profile
 * surface exposes the preference, precedence already works — and so a caller that
 * DOES have an explicit preference never has to reach for `process.env`.
 */
export interface ExecutionPolicyProfilePreference {
	readonly taskWorkLedger?: boolean
	readonly semanticAttestation?: boolean
}

/**
 * ACT-CLINEMM-QUALIFICATION-AUTHORITY-SEPARATION-01 (QAS-01, W2) — THE
 * SEPARATED AUTHORITY DIMENSIONS.
 *
 * DQDA-01 established that ONE bit carried TWO independent propositions:
 *
 *     "qualification capability is available for this runtime"
 *     "THIS task must be qualified by executed evidence"
 *
 * Because both were derived from `CLINEMM_TWL_EXECUTABLE_QUALIFICATION`, making
 * the machinery reachable also made executable qualification MANDATORY for every
 * affected task. The two propositions are now separate decisions:
 *
 *   - CAPABILITY AVAILABILITY is a host-owned CONFIGURATION and
 *     RUNTIME-COMPOSITION decision (`resolveQualificationCapability`): the
 *     incumbent machinery CAN be used when an authorized task requires it. It
 *     NEVER creates a requirement.
 *   - TASK QUALIFICATION REQUIREMENT is a host-owned TASK-LEVEL decision
 *     (`resolveTaskQualificationRequirement`): THIS task is subject to mandatory
 *     executable qualification, committed into its own ledger at admission.
 *
 * Independently:
 *
 *     capability available   != qualification required
 *     capability unavailable != existing requirement removed
 *
 * The LEGACY operator contract is preserved EXACTLY: an explicit
 * `CLINEMM_TWL_EXECUTABLE_QUALIFICATION=1` still means "available AND every
 * affected task mandatory" (it is the operator's own mandate), `0` still means
 * "no capability and no requirement", and an unset switch still means the
 * legacy default: neither.
 */

/**
 * Where a task qualification requirement came from.
 *
 * An `operator_requirement` is a session-wide mandate no task-specific decision
 * may weaken; a `host_task_authorization` is the host's decision for ONE task.
 */
export type TWLQualificationRequirementSource = "operator_requirement" | "host_task_authorization" | "legacy_default"

/** The resolved TASK QUALIFICATION REQUIREMENT decision, with its provenance. */
export interface TaskQualificationRequirementSetting {
	readonly requirement: TWLQualificationRequirement
	readonly source: TWLQualificationRequirementSource
}

/**
 * The TRUSTED host composition inputs for the two separated decisions.
 *
 * They originate in host-owned task composition — the authoritative identity
 * boundary of an ACT activation — and NEVER from model-authored arguments, a
 * model proposal, an attestation account or a repository layout. Both are
 * optional: omitted means the LEGACY composition, so every production default is
 * unchanged.
 */
export interface HostQualificationComposition {
	/**
	 * The host composed the AUTHORIZED QUALIFICATION PRODUCER FACILITY for this
	 * activation (the incumbent `CommandJobManager` route). Besides the
	 * operator's own mandate this is the only source of capability availability.
	 */
	readonly producerComposed?: boolean
	/**
	 * The host established that THIS task requires executable qualification.
	 * Task-scoped, host-owned, established before model execution.
	 */
	readonly taskRequirement?: TWLQualificationRequirement
}

/**
 * RUNTIME CAPABILITY AVAILABILITY of the qualification machinery.
 *
 * A closed union rather than a bare boolean: "unavailable because the operator
 * disabled it" and "unavailable because no authorized producer is composed" are
 * DIFFERENT truths, and neither may be reported as the other.
 */
export type QualificationCapabilityAvailability =
	| { readonly kind: "unavailable"; readonly cause: "operator_disabled" | "no_authorized_producer" }
	| {
			readonly kind: "available"
			/**
			 * Which authority made the capability available.
			 *
			 * `profile_default` is the DOGFOOD PROFILE DEFAULT — a contextual
			 * activation, deliberately distinct from the operator's own
			 * session-wide mandate (`operator_requirement`) and from an
			 * authorized producer composition (`authorized_producer`).
			 */
			readonly source: "operator_requirement" | "authorized_producer" | "profile_default"
	  }

/** The two separated decisions for one activation. */
export interface QualificationAuthorityDecision {
	readonly capability: QualificationCapabilityAvailability
	readonly requirement: TaskQualificationRequirementSetting
}

/** The identity an activation is resolved against. */
export interface ExecutionPolicyIdentity {
	/** The EFFECTIVE selected provider id (not a display name). */
	readonly providerId?: string | null
	/** The EFFECTIVE selected model id (not a display name). */
	readonly modelId?: string | null
	readonly profilePreference?: ExecutionPolicyProfilePreference | null
	/**
	 * ACT-CLINEMM-DOGFOOD-ENGINEERING-CARRIER-ACTIVATION-01 (DECA-01, W2) — THE
	 * HOST-COMPOSED, MODEL-INDEPENDENT DOGFOOD ENGINEERING SCOPE.
	 *
	 * It answers exactly one question: is THIS activation inside the QUALIFIED
	 * DOGFOOD ENGINEERING SCOPE that the operator authorized for default
	 * carrier activation?
	 *
	 * It is decided from HOST data only — the launcher-owned runtime profile
	 * (`CLINEMM_RUNTIME_PROFILE`) and the ACTUAL workspace's host-owned
	 * engineering artifacts (`resolveDogfoodEngineeringScope` over the closed
	 * check catalog). It carries NO provider identity and NO model identity,
	 * which is the entire point: before DECA-01 the ledger carrier could only be
	 * established by an explicit switch or by a model-specific default, so the
	 * qualified control plane existed or did not exist depending on which model
	 * the operator happened to be running.
	 *
	 * ABSENT (`undefined` / `null`) is the LEGACY case and preserves every
	 * incumbent behaviour EXACTLY: a caller that does not compose the scope
	 * resolves precisely as before (no model identity, no workspace, no dogfood
	 * carrier default). That is why this is an INPUT rather than a workspace
	 * probe inside this module — policy stays pure and free of filesystem
	 * knowledge, and no existing caller changes meaning.
	 */
	readonly dogfoodEngineeringScope?: boolean | null
}

/** One built-in execution-activation default. */
export interface ModelExecutionDefault {
	/**
	 * Exact provider identities this default applies to.
	 *
	 * Spelled out rather than prefix-matched so that a new provider with a similar
	 * id can never inherit an execution default by accident, and so the table is
	 * auditable in one place.
	 */
	readonly providerIds: readonly string[]
	/** Exact model identity. */
	readonly modelId: string
	readonly taskWorkLedger: boolean
	readonly semanticAttestation: boolean
}

/**
 * ACT-CLINEMM-TWL-MODEL-DEFAULTS-01 (W1): MiniMax M3.1 Flash.
 *
 * The four MiniMax provider routings (`minimax`, `minimax-cn`,
 * `minimax-coding-plan`, `minimax-cn-coding-plan`) all ship `MiniMax-M3.1-Flash`
 * as their default model, so the model identity — not the routing — is what this
 * default is about.
 *
 * Bounded on purpose: full `MiniMax-M3` and every other model keep the
 * pre-existing disabled fallback.
 */
export const MODEL_EXECUTION_DEFAULTS: readonly ModelExecutionDefault[] = [
	{
		providerIds: ["minimax", "minimax-cn", "minimax-coding-plan", "minimax-cn-coding-plan"],
		modelId: "MiniMax-M3.1-Flash",
		taskWorkLedger: true,
		semanticAttestation: true,
	},
]

const TRUE_TOKENS: readonly string[] = ["1", "true"]
const FALSE_TOKENS: readonly string[] = ["0", "false"]

/**
 * Read a boolean override switch as a TRI-state.
 *
 *   - `undefined` — absent (unset or blank): fall through to lower precedence;
 *   - `true` / `false` — an EXPLICIT operator decision, including a value the
 *     host cannot interpret (which is an explicit disable, never an implicit
 *     enable).
 *
 * The accepted spellings are exactly the ones the historical switches honoured
 * (`1` / `true`, case-insensitively), so every value that meant "off" before still
 * means "off".
 */
function readBooleanOverride(raw: string | undefined): boolean | undefined {
	if (typeof raw !== "string") return undefined
	const value = raw.trim().toLowerCase()
	if (value.length === 0) return undefined
	if (TRUE_TOKENS.includes(value)) return true
	if (FALSE_TOKENS.includes(value)) return false
	return false
}

/**
 * The explicit environment override for TWL enablement.
 *
 * `CLINEMM_TASK_WORK_LEDGER` — preserved exactly: `1` / `true` enables and every
 * other non-blank value disables.
 */
export function readTaskWorkLedgerEnvironmentOverride(): boolean | undefined {
	return readBooleanOverride(process.env.CLINEMM_TASK_WORK_LEDGER)
}

/**
 * The explicit environment override for semantic-attestation authorization.
 *
 * `CLINEMM_TWL_SEMANTIC_ATTESTATION` — preserved exactly.
 */
export function readSemanticAttestationEnvironmentOverride(): boolean | undefined {
	return readBooleanOverride(process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION)
}

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
 * -CORRECTION-01 (W2): the explicit environment override for the HOST-OWNED
 * task-level executable-qualification REQUIREMENT.
 *
 * `CLINEMM_TWL_EXECUTABLE_QUALIFICATION` — the operator-facing activation
 * channel for the qualification requirement.
 *
 * This switch is deliberately SEPARATE from ledger enablement and from
 * semantic-attestation authorization:
 *
 *   - enabling the ledger says the ledger owns the task's engineering state;
 *   - semantic attestation says the MODEL may dispose of semantic obligations;
 *   - the qualification requirement says the TASK must be qualified by
 *     EXECUTABLE evidence, independently of how its obligations settle.
 *
 * Collapsing them would let one operator switch silently grant another
 * authority, so they stay independent switches.
 *
 * ABSENT is not FALSE: an unset (or blank) switch falls through to the next
 * precedence level, which is the LEGACY default (no requirement). An
 * explicitly FALSE one is an explicit "no qualification requirement".
 */
export function readExecutableQualificationEnvironmentOverride(env: NodeJS.ProcessEnv = process.env): boolean | undefined {
	return readBooleanOverride(env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION)
}

/**
 * ACT-CLINEMM-VE-BRQ-04-C2 — THE HOST-OWNED RELATIVE-ADMISSION ACTIVATION
 * GATE.
 *
 * This is a SEPARATE operator switch from ledger enablement, semantic
 * attestation and the executable-qualification requirement. It gates ONE
 * narrow thing: whether the host coordinator may commit a pending
 * BASELINE-RELATIVE obligation through the compiled kernel's
 * `admit_relative_obligation` operation.
 *
 * DEFAULT OFF IN EVERY PROFILE, INCLUDING DOGFOOD, during C2. The registry
 * entry (`twl-baseline-relative-admission`, classification EXPLICIT_OPT_IN)
 * carries the same declaration, so there is exactly ONE authority for the
 * default and this resolver consults it rather than duplicating a boolean.
 * Dogfood-default ON is authorized only for a later, separately qualified
 * settlement slice.
 *
 * Reaching the route therefore requires the operator's OWN explicit act
 * (`CLINEMM_TWL_BASELINE_RELATIVE_ADMISSION=1`). An explicit `=0` (or any
 * uninterpretable value) is an explicit DISABLE, exactly as the incumbent
 * switches read it.
 */
export const TWL_BASELINE_RELATIVE_ADMISSION_FEATURE_ID = "twl-baseline-relative-admission"

/** The explicit environment override for host-owned relative admission. */
export function readBaselineRelativeAdmissionEnvironmentOverride(env: NodeJS.ProcessEnv = process.env): boolean | undefined {
	return readBooleanOverride(env.CLINEMM_TWL_BASELINE_RELATIVE_ADMISSION)
}

/** Where a relative-admission decision came from. */
export type TWLRelativeAdmissionActivationAuthority = "EXPLICIT_ENVIRONMENT_OVERRIDE" | "DOGFOOD_PROFILE_DEFAULT" | "SDK_DEFAULT"

/** The resolved relative-admission mandate for one activation. */
export interface TWLRelativeAdmissionMandate {
	/** Whether host-owned relative admission is reachable for this activation. */
	readonly enabled: boolean
	/** WHICH source established that. */
	readonly authority: TWLRelativeAdmissionActivationAuthority
	/** A disclosure of the decision, for logs and refusals. */
	readonly detail: string
}

/**
 * Resolve whether host-owned relative admission is reachable, and from which
 * source. PRECEDENCE (frozen): an explicit operator override wins over any
 * profile default in either direction; the profile default then comes from the
 * registry (OFF in both stable and dogfood during C2).
 */
export function resolveBaselineRelativeAdmissionMandate(env: NodeJS.ProcessEnv = process.env): TWLRelativeAdmissionMandate {
	const override = readBaselineRelativeAdmissionEnvironmentOverride(env)
	if (override === true) {
		return {
			enabled: true,
			authority: "EXPLICIT_ENVIRONMENT_OVERRIDE",
			detail: "the operator explicitly enabled host-owned baseline-relative obligation admission",
		}
	}
	if (override === false) {
		return {
			enabled: false,
			authority: "EXPLICIT_ENVIRONMENT_OVERRIDE",
			detail: "the operator explicitly disabled host-owned baseline-relative obligation admission",
		}
	}
	// The registered default is OFF for BOTH profiles during C2. It is still
	// read THROUGH the registry so a future, separately authorized default
	// change happens in exactly one place and never as an inline boolean here.
	const profileDefault =
		resolveClineMmRuntimeProfile(env) === "dogfood"
			? isDogfoodFeatureEnabled(TWL_BASELINE_RELATIVE_ADMISSION_FEATURE_ID, env, "dogfood")
			: isDogfoodFeatureEnabled(TWL_BASELINE_RELATIVE_ADMISSION_FEATURE_ID, env, "stable")
	if (profileDefault === true) {
		return {
			enabled: true,
			authority: "DOGFOOD_PROFILE_DEFAULT",
			detail: "the active runtime profile default enabled host-owned baseline-relative obligation admission",
		}
	}
	return {
		enabled: false,
		authority: "SDK_DEFAULT",
		detail: "host-owned baseline-relative obligation admission is OFF in every profile; an explicit operator opt-in is required",
	}
}

/**
 * ACT-CLINEMM-VERIFIED-EXECUTION-DOGFOOD-DEFAULTS-01 (VEDD-01) — THE THREE
 * ACTIVATION SOURCES, AS A CLOSED UNION.
 *
 * The operator's directive is that the resolver distinguish CONTEXTUAL
 * activation from INTRINSIC feature defaults:
 *
 *   - `EXPLICIT_ENVIRONMENT_OVERRIDE` — the operator's own act, in either
 *     direction (`=1` mandates it, `=0` disables it);
 *   - `DOGFOOD_PROFILE_DEFAULT` — the launcher-owned dogfood profile selected
 *     the capability with NO environment variable set;
 *   - `SDK_DEFAULT` — neither applied: the intrinsic default, which is OFF.
 *
 * These are NOT interchangeable. An operator mandate is a session-wide
 * requirement no task-specific decision may weaken, while a profile default is
 * a contextual activation that still passes through the mechanism's own
 * eligibility and applicability gates. Reporting one as the other would make
 * the configuration indistinguishable from the behaviour.
 */
export type TWLExecutableQualificationActivationAuthority =
	| "EXPLICIT_ENVIRONMENT_OVERRIDE"
	| "DOGFOOD_PROFILE_DEFAULT"
	| "SDK_DEFAULT"

/**
 * The registry identity of the executable-qualification capability.
 *
 * It names the entry in `DOGFOOD_FEATURE_REGISTRY`. The registry remains the
 * single authority for the per-profile default; this module never re-declares
 * one.
 */
export const TWL_EXECUTABLE_QUALIFICATION_FEATURE_ID = "twl-executable-qualification"

/**
 * The DOGFOOD PROFILE DEFAULT for executable qualification, or `undefined`
 * when the dogfood profile did not apply.
 *
 * `undefined` is NOT `false`: it means the profile level did not speak, so the
 * caller falls through to the intrinsic SDK default. In the stable profile the
 * level never speaks at all, which is what conserves `SDK_DEFAULTS_CONSERVED`.
 */
export function resolveExecutableQualificationProfileDefault(env: NodeJS.ProcessEnv = process.env): boolean | undefined {
	if (resolveClineMmRuntimeProfile(env) !== "dogfood") return undefined
	return isDogfoodFeatureEnabled(TWL_EXECUTABLE_QUALIFICATION_FEATURE_ID, env, "dogfood")
}

/** The resolved mandate for one activation, with its provenance. */
export interface TWLExecutableQualificationMandate {
	/** Whether an executable-qualification mandate is IN FORCE for this activation. */
	readonly mandated: boolean
	/** WHICH of the three sources established that. */
	readonly authority: TWLExecutableQualificationActivationAuthority
	/** A disclosure of the decision, for logs and refusals. */
	readonly detail: string
}

/**
 * Resolve whether an executable-qualification mandate is in force, and from
 * which source.
 *
 * PRECEDENCE (frozen): an EXPLICIT operator override wins over the dogfood
 * profile default in either direction, and the profile default wins over the
 * intrinsic SDK default. An uninterpretable override is an explicit DISABLE
 * (fail closed), exactly as the incumbent switch reads it.
 */
export function resolveExecutableQualificationMandate(env: NodeJS.ProcessEnv = process.env): TWLExecutableQualificationMandate {
	const override = readExecutableQualificationEnvironmentOverride(env)
	if (override === true) {
		return {
			mandated: true,
			authority: "EXPLICIT_ENVIRONMENT_OVERRIDE",
			detail: "the operator explicitly mandated executable qualification",
		}
	}
	if (override === false) {
		return {
			mandated: false,
			authority: "EXPLICIT_ENVIRONMENT_OVERRIDE",
			detail: "the operator explicitly disabled executable qualification",
		}
	}
	const profileDefault = resolveExecutableQualificationProfileDefault(env)
	if (profileDefault === true) {
		return {
			mandated: true,
			authority: "DOGFOOD_PROFILE_DEFAULT",
			detail: "the dogfood profile default activated executable qualification for this activation",
		}
	}
	return {
		mandated: false,
		authority: "SDK_DEFAULT",
		detail: "no executable-qualification mandate is in force: the intrinsic SDK default is off",
	}
}

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
 * TERMINAL CONTAINMENT AMENDMENT): THE ONE EXPLICITLY DEDICATED EXPERIMENTAL
 * PROFILE.
 *
 * It is an IDENTITY, not a flag. The demonstration predicate is an experimental
 * architectural capability, so the operator must select THIS profile by name to
 * make it reachable at all. There is no other way to obtain it: not a model
 * default, not a workspace layout, not a provider/model routing and not a
 * generic "enabled" token.
 */
export const TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE = "experimental-demonstration"

/**
 * The selected executable-qualification profile.
 *
 * The union is CLOSED. `none` is the ordinary state of every activation: the
 * requirement may be in force, but no experimental predicate is authorized.
 */
export type TWLExecutableQualificationProfile = "none" | typeof TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE

/** One resolved profile selection. The identity and its provenance travel together. */
export interface TWLExecutableQualificationProfileSetting {
	readonly profile: TWLExecutableQualificationProfile
	readonly source: ExecutionPolicySource
}

/**
 * Resolve the profile selector as a TRI-state profile decision.
 *
 *   - `undefined` — ABSENT (unset or blank): no profile was selected;
 *   - the dedicated profile identity — the operator explicitly selected the
 *     dedicated experimental profile;
 *   - anything else — an EXPLICIT `none`. A generic truthy token (`1`, `true`)
 *     is NOT the dedicated profile, so it selects nothing: a request that did
 *     not name the experiment never obtains demonstration credit, and a typo
 *     can never silently select an experimental profile.
 *
 * `CLINEMM_TWL_QUALIFICATION_DEMONSTRATION` is the operator-facing channel. It
 * is a SEPARATE channel on purpose: the requirement switch asks for executable
 * qualification in general, while this one selects ONE experimental profile for
 * ONE exact subject.
 */
export function readExecutableQualificationProfileOverride(): TWLExecutableQualificationProfile | undefined {
	const raw = process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION
	if (typeof raw !== "string") return undefined
	const value = raw.trim().toLowerCase()
	if (value.length === 0) return undefined
	return value === TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE
		? TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE
		: "none"
}

/**
 * Resolve a profile setting from the environment alone.
 *
 * There is deliberately NO profile-preference and NO model-scoped level: an
 * experimental profile is never inherited from a model routing or from a
 * generic preference surface. Absent resolves to `none` with the disabled
 * provenance.
 */
export function resolveExecutableQualificationProfile(): TWLExecutableQualificationProfileSetting {
	const selected = readExecutableQualificationProfileOverride()
	if (selected === undefined) return { profile: "none", source: "disabled_default" }
	return { profile: selected, source: "environment" }
}

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, W4) —
 * THE MINIMUM OPERATOR-OWNED LOCAL QUALIFICATION SELECTION.
 *
 * The host seam could consume a local qualification contract, but NOTHING in
 * production supplied one: the operator's only qualification channel asked for
 * executable qualification in general. This adds the smallest honest selection:
 * the operator names ONE host-declared local check, and the HOST declares it.
 *
 * WHY A CATALOG AND NOT A CALLER-SUPPLIED COMMAND: an operator must not be able
 * to inject an arbitrary executable, argv or working directory through an
 * environment string, and a model must never reach this at all. The catalog is
 * closed and every entry is host data; the selector only chooses among entries.
 *
 * WHY IT CANNOT BECOME THE REQUIREMENT FOR AN ORDINARY TASK: this selection
 * changes NOTHING about the task requirement. The requirement stays the
 * operator's own mandate (`CLINEMM_TWL_EXECUTABLE_QUALIFICATION`). A selected
 * check with no requirement in force is never consumed — the binding seam
 * refuses it and the completion path does not reach it.
 */
export const TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR = "repository-hygiene"

/**
 * ACT-CLINEMM-DEV-02B-02 (W1.2) — THE SECOND TRUSTED CATALOG IDENTITY: the
 * canonical extension TYPESCRIPT qualification contract (`cd apps/vscode &&
 * bun run check-types`), declared by the closed host catalog in
 * `local-qualification-selection.ts`.
 *
 * It is a CATALOG IDENTITY, not a command: the operator can only NAME it. The
 * executable, the argument vector, the working directory, the deadline and the
 * trusted oracle all stay host data in the catalog entry, exactly as they do
 * for `repository-hygiene`.
 */
export const TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR = "extension-typecheck"

/** The closed selection union. `none` is the ordinary state. */
export type TWLLocalQualificationSelection = "none" | typeof TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR

/** One resolved selection. The identity and its provenance travel together. */
export interface TWLLocalQualificationSelectionSetting {
	readonly selection: TWLLocalQualificationSelection
	readonly source: ExecutionPolicySource
}

/**
 * Resolve the selection as a TRI-state decision.
 *
 *   - `undefined` — ABSENT (unset or blank): nothing was selected;
 *   - the catalog identity — the operator explicitly selected that check;
 *   - anything else — an EXPLICIT `none`. A generic truthy token (`1`, `true`)
 *     selects nothing, so a typo or a bare "enabled" can never start running an
 *     engineering check.
 */
export function readLocalQualificationSelectionOverride(
	env: NodeJS.ProcessEnv = process.env,
): TWLLocalQualificationSelection | undefined {
	const raw = env.CLINEMM_TWL_LOCAL_QUALIFICATION
	if (typeof raw !== "string") return undefined
	const value = raw.trim().toLowerCase()
	if (value.length === 0) return undefined
	return value === TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR ? TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR : "none"
}

/** Resolve the selection setting from the environment alone. */
export function resolveLocalQualificationSelection(env: NodeJS.ProcessEnv = process.env): TWLLocalQualificationSelectionSetting {
	const selected = readLocalQualificationSelectionOverride(env)
	if (selected === undefined) return { selection: "none", source: "disabled_default" }
	return { selection: selected, source: "environment" }
}

function normalizeIdentityPart(value: string | null | undefined): string | null {
	if (typeof value !== "string") return null
	const trimmed = value.trim()
	return trimmed.length === 0 ? null : trimmed.toLowerCase()
}

/** The built-in execution default for an exact identity, if one is configured. */
export function findModelExecutionDefault(
	providerId: string | null | undefined,
	modelId: string | null | undefined,
): ModelExecutionDefault | null {
	const provider = normalizeIdentityPart(providerId)
	const model = normalizeIdentityPart(modelId)
	if (provider === null || model === null) return null
	for (const entry of MODEL_EXECUTION_DEFAULTS) {
		if (normalizeIdentityPart(entry.modelId) !== model) continue
		if (entry.providerIds.some((candidate) => normalizeIdentityPart(candidate) === provider)) return entry
	}
	return null
}

function resolveSetting(
	environment: boolean | undefined,
	profilePreference: boolean | undefined,
	modelDefault: boolean | undefined,
	hostComposition?: boolean | undefined,
	/**
	 * ACT-CLINEMM-VERIFIED-EXECUTION-DOGFOOD-DEFAULTS-01 (VEDD-01): the
	 * DOGFOOD PROFILE DEFAULT level.
	 *
	 * It sits BELOW every explicit and host-composed level and ABOVE the
	 * intrinsic disabled default, so a profile default can activate a
	 * capability without ever outvoting an operator decision.
	 */
	profileDefault?: boolean | undefined,
): ExecutionPolicySetting {
	if (environment !== undefined) return { enabled: environment, source: "environment" }
	if (profilePreference !== undefined) return { enabled: profilePreference, source: "model_profile" }
	if (modelDefault !== undefined) return { enabled: modelDefault, source: "model_configuration_default" }
	// ACT-CLINEMM-DOGFOOD-ENGINEERING-CARRIER-ACTIVATION-01 (DECA-01, W2): the
	// HOST-COMPOSED level. It sits BELOW the model-configuration default on
	// purpose, so an identity the host has deliberately configured keeps exactly
	// the behaviour it already had; only identities with no model default reach
	// this level, and only when the host composed a scope for them.
	if (hostComposition !== undefined) return { enabled: hostComposition, source: "host_composition" }
	// ACT-CLINEMM-VERIFIED-EXECUTION-DOGFOOD-DEFAULTS-01 (VEDD-01): the
	// operator-authorized DOGFOOD PROFILE DEFAULT, reported as its OWN source
	// so a contextual activation is never mistaken for an operator mandate or
	// for the intrinsic SDK default.
	if (profileDefault !== undefined) return { enabled: profileDefault, source: "dogfood_profile_default" }
	return { enabled: false, source: "disabled_default" }
}

/**
 * Resolve the EFFECTIVE execution policy for one activation.
 *
 * Total apart from reading the (read-only) environment. A malformed or unknown
 * identity resolves to the disabled fallback.
 */
/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W0):
 * THE INCOMPATIBLE-ADMISSION COMPOSITION.
 *
 * The executable-qualification REQUIREMENT is carried by the task work ledger:
 * the ledger's committed model owns `qualificationRequirement`, and the
 * completion gate reads the qualification status from that committed model.
 * So a qualification requirement WITHOUT an enabled ledger has NO carrier and
 * NO enforcement mechanism at all.
 *
 * The two operator switches stay INDEPENDENT (the operator may legitimately
 * require qualification for a session whose ledger is off — the ledger is what
 * OWNS the engineering state, while qualification is a separate authority), so
 * the composition must NOT silently enable the ledger on the operator's behalf
 * and must NOT silently drop the qualification request.
 *
 * Instead the composition is EXPLICITLY REFUSED through the incumbent host
 * mechanism: the session is not admitted as a qualified task, and the reason
 * names the missing prerequisite.
 *
 * The reason vocabulary follows the incumbent `TWLAttachmentRequirement.reason`
 * convention (a lower_snake_case identifier recorded at the attachment seam).
 */
export const TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER = "executable_qualification_requires_twl"

/**
 * ACT-CLINEMM-TWL-TL01-C1-ADMISSION-CONSISTENCY-AND-NATIVE-EXECUTABLE-CLOSURE-01
 * (TL01-C1, A1) — FRESH ADMISSION OF A REQUIRED TASK THAT HAS NO APPLICABLE
 * AUTHORIZED QUALIFICATION ROUTE.
 *
 * THE DEFECT THIS RECORDED REFUSAL REPLACES
 * -----------------------------------------
 * A FRESH task could be admitted with `executable_qualification_required`
 * committed while NO applicable authorized qualification route existed for it:
 * the host therefore dispatched ordinary model/work rounds for a task it had
 * itself established as impossible to qualify. Route applicability was only
 * observed LATE, at the completion-rejection boundary (TL01's
 * `hasApplicableAuthorizedQualificationRoute`), so the truthful dead-end stop
 * arrived only after the impossible task had already run.
 *
 * THE CONTRACT (A1)
 * -----------------
 * A fresh required activation must either commit the required lawful,
 * applicable, reachable route and then admit ordinary engineering dispatch, or
 * REFUSE admission explicitly and truthfully BEFORE model/work rounds —
 * conserving the requirement and granting nothing. This reason names that
 * refusal. It is the SAME vocabulary the incumbent attachment-requirement
 * mechanism already uses (`required: true` plus a lower_snake_case reason), so
 * an observer of the attachment requirement distinguishes the refusal from
 * "TWL was not requested".
 *
 * It is NOT a downgrade: the requirement is never erased, nothing is granted,
 * and a RESTORED session (or a route lost after admission) keeps its incumbent
 * truthful completion-rejection dead-end stop untouched.
 */
export const TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE =
	"executable_qualification_required_without_applicable_authorized_route"

/**
 * Whether the resolved policy asks for a qualification requirement that has NO
 * carrier.
 *
 * True exactly when the qualification requirement is requested AND the ledger
 * that would carry it is not enabled. It is a pure function of the EFFECTIVE
 * policy, so the admission seam and any observer reach the same conclusion.
 */
export function isQualificationAdmissionIncompatible(policy: EffectiveExecutionPolicy): boolean {
	return isTaskQualificationAdmissionIncompatible(policy)
}

/**
 * ACT-CLINEMM-QUALIFICATION-AUTHORITY-SEPARATION-01 (QAS-01, W2.5) — THE
 * CORRECTED ADMISSION COMPATIBILITY PREDICATE.
 *
 * DQDA-01 showed the predicate conflated CAPABILITY AVAILABILITY with a
 * MANDATORY REQUIREMENT: it was `executableQualification.enabled &&
 * !taskWorkLedger.enabled`, so merely making the machinery available (which is
 * the precondition of any activation-by-default) refused admission for every
 * task whenever the ledger was off — including ordinary tasks that were never
 * meant to be qualified.
 *
 * The capability is IRRELEVANT to admission: an unused, available capability
 * imposes nothing. What needs a carrier is the REQUIREMENT, because the ledger's
 * committed model is the only place a task qualification requirement can live.
 * So:
 *
 *     no mandatory requirement      → ordinary admission preserved;
 *     mandatory requirement, no ledger → truthful refusal (the incumbent
 *                                        `executable_qualification_requires_twl`).
 *
 * A resolved-policy observation and a late-bound host task authorization reach
 * the SAME conclusion through the same function.
 */
export function isTaskQualificationAdmissionIncompatible(
	policy: EffectiveExecutionPolicy,
	host: HostQualificationComposition = {},
): boolean {
	if (!policy.taskWorkLedger.enabled) {
		return resolveTaskQualificationRequirement(policy, host).requirement === TWL_QUALIFICATION_EXECUTABLE_REQUIRED
	}
	return false
}

/**
 * CAPABILITY AVAILABILITY — can the qualification machinery be USED?
 *
 * Precedence, frozen:
 *
 *   1. an EXPLICIT operator disablement wins: `CLINEMM_TWL_EXECUTABLE_QUALIFICATION=0`
 *      means the machinery is NOT available whatever else is composed, so an
 *      independently required task then meets the incumbent truthful blocked
 *      behaviour instead of an impossible admission;
 *   2. the operator's explicit mandate (`=1`) makes it available;
 *   3. an AUTHORIZED PRODUCER COMPOSITION makes it available — this is the
 *      decisive separation: the machinery is reachable for a runtime that
 *      composed the incumbent producer facility, WITHOUT any task becoming
 *      mandatory;
 *   4. otherwise it is unavailable (the LEGACY default).
 */
export function resolveQualificationCapability(
	policy: EffectiveExecutionPolicy,
	host: HostQualificationComposition = {},
): QualificationCapabilityAvailability {
	if (policy.executableQualification.source === "environment" && !policy.executableQualification.enabled) {
		return { kind: "unavailable", cause: "operator_disabled" }
	}
	if (policy.executableQualification.enabled) {
		return {
			kind: "available",
			source:
				policy.executableQualification.source === "dogfood_profile_default" ? "profile_default" : "operator_requirement",
		}
	}
	if (host.producerComposed === true) return { kind: "available", source: "authorized_producer" }
	return { kind: "unavailable", cause: "no_authorized_producer" }
}

/**
 * TASK QUALIFICATION REQUIREMENT — must THIS task be qualified executably?
 *
 * Precedence, frozen:
 *
 *   1. the operator's EXPLICIT mandate (`=1`) — a session-wide requirement no
 *      task-specific classification may weaken (I3);
 *   2. the host's TASK authorization for this task;
 *   3. otherwise NOT REQUIRED (the LEGACY default, I5).
 *
 * Capability availability is deliberately ABSENT from this derivation: an
 * available capability never imposes a requirement (I1), and a missing capability
 * never erases one (I4).
 */
export function resolveTaskQualificationRequirement(
	policy: EffectiveExecutionPolicy,
	host: HostQualificationComposition = {},
): TaskQualificationRequirementSetting {
	if (policy.executableQualification.enabled && policy.executableQualification.source === "environment") {
		return { requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED, source: "operator_requirement" }
	}
	if (host.taskRequirement === TWL_QUALIFICATION_EXECUTABLE_REQUIRED) {
		return { requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED, source: "host_task_authorization" }
	}
	// A durable/committed requirement is CARRIED by the resolved policy when the
	// identity already established one; it is never downgraded here.
	if (policy.taskQualificationRequirement?.requirement === TWL_QUALIFICATION_EXECUTABLE_REQUIRED) {
		return policy.taskQualificationRequirement
	}
	return { requirement: TWL_QUALIFICATION_NONE, source: "legacy_default" }
}

/**
 * The ONE shared host composition decision.
 *
 * Both production task-initialization paths consume THIS function, so the
 * requirement derivation exists exactly once.
 */
export function resolveQualificationAuthority(
	policy: EffectiveExecutionPolicy,
	host: HostQualificationComposition = {},
): QualificationAuthorityDecision {
	return {
		capability: resolveQualificationCapability(policy, host),
		requirement: resolveTaskQualificationRequirement(policy, host),
	}
}

export function resolveEffectiveExecutionPolicy(identity: ExecutionPolicyIdentity = {}): EffectiveExecutionPolicy {
	const providerId = normalizeIdentityPart(identity.providerId)
	const modelId = normalizeIdentityPart(identity.modelId)
	const modelDefault = findModelExecutionDefault(providerId, modelId)
	const profile = identity.profilePreference ?? null
	// ACT-CLINEMM-QUALIFICATION-AUTHORITY-SEPARATION-01 (QAS-01, W2). The
	// operator's own qualification channel is read ONCE, and it feeds TWO
	// independent decisions:
	//
	//   - the LEGACY coupling is preserved EXACTLY for the operator's mandate:
	//     `=1` still means "available AND every affected task mandatory";
	//   - an UNSET switch no longer has to choose between "capability off" and
	//     "everything mandatory" — capability availability is now also
	//     established by an AUTHORIZED PRODUCER COMPOSITION
	//     (`resolveQualificationCapability`), so an ordinary task can run with
	//     the machinery reachable and NO requirement (`none`), which the
	//     overloaded field could not express at all.
	const operatorQualification = readExecutableQualificationEnvironmentOverride()
	// ACT-CLINEMM-VERIFIED-EXECUTION-DOGFOOD-DEFAULTS-01 (VEDD-01): the
	// EFFECTIVE qualification activation is resolved from the THREE distinct
	// sources — the operator's explicit override, the operator-authorized
	// dogfood PROFILE DEFAULT, and the intrinsic SDK default — through ONE
	// mandate resolution, so the effective policy can never report a
	// contextual activation as an operator mandate (or the reverse).
	const qualificationMandate = resolveExecutableQualificationMandate()
	const executableQualification = resolveSetting(
		operatorQualification,
		undefined,
		undefined,
		undefined,
		qualificationMandate.authority === "DOGFOOD_PROFILE_DEFAULT" ? true : undefined,
	)
	// The requirement at RESOLUTION time is the operator's own mandate, or the
	// LEGACY default. A host task authorization is a TASK-LEVEL decision applied
	// at the authoritative identity boundary, where the task identity exists; it
	// is never inferred from a repository layout, a model turn or availability.
	const taskQualificationRequirement: TaskQualificationRequirementSetting =
		operatorQualification === true
			? { requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED, source: "operator_requirement" }
			: { requirement: TWL_QUALIFICATION_NONE, source: "legacy_default" }
	// ACT-CLINEMM-DOGFOOD-ENGINEERING-CARRIER-ACTIVATION-01 (DECA-01, W2) — THE
	// MODEL-INDEPENDENT DOGFOOD CARRIER.
	//
	// The host composed, from its OWN data (the launcher-owned runtime profile and
	// the ACTUAL workspace's host-owned engineering artifacts), that this
	// activation is inside the qualified dogfood engineering scope. That decision
	// is about SCOPE, so it may establish the CARRIER — and nothing else.
	//
	// SEPARATION IS THE POINT (W2 "Enabling one must not silently grant another"):
	//
	//   - `taskWorkLedger`     — established here, by scope;
	//   - `semanticAttestation`— NOT passed a host-composition level at all, so a
	//                            dogfood launch NEVER authorizes the model to
	//                            dispose of semantic obligations;
	//   - the qualification REQUIREMENT, the local CHECK selection, sandbox
	//     permissions and resource grants are DIFFERENT channels and are not
	//     touched by this value (see `resolveQualificationAuthority`,
	//     `resolveLocalQualificationActivation` and their own switches).
	//
	// A scope of `false` is NOT the same as an absent scope: `false` is an
	// explicit host statement ("this activation is outside the scope") and is
	// carried at the host-composition level, while `undefined` means no
	// composition happened at all and falls through to the legacy disabled
	// default. Neither can override an explicit operator switch, because the
	// environment level is consumed first.
	const dogfoodEngineeringScope = identity.dogfoodEngineeringScope === true ? true : undefined
	return {
		taskWorkLedger: resolveSetting(
			readTaskWorkLedgerEnvironmentOverride(),
			profile?.taskWorkLedger,
			modelDefault?.taskWorkLedger,
			dogfoodEngineeringScope,
		),
		semanticAttestation: resolveSetting(
			readSemanticAttestationEnvironmentOverride(),
			profile?.semanticAttestation,
			modelDefault?.semanticAttestation,
		),
		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
		// -CORRECTION-01 (W2): the qualification REQUIREMENT is resolved on its
		// OWN channel. There is deliberately NO model-scoped default table
		// entry for it: the requirement is a TASK-LEVEL authority the operator
		// establishes, not a property of a provider/model routing. Its absent
		// case is the LEGACY default (`none`), which preserves every incumbent
		// behaviour exactly.
		executableQualification,
		taskQualificationRequirement,
		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
		// TERMINAL CONTAINMENT AMENDMENT): the demonstration authorization is
		// the IDENTITY of one dedicated experimental profile, on its OWN
		// channel, exactly like the requirement. It has no model-scoped and no
		// preference-scoped level: selecting an experimental profile against an
		// exact subject is an operator act, and a generic request cannot reach
		// it.
		executableQualificationProfile: resolveExecutableQualificationProfile(),
		providerId,
		modelId,
	}
}

/**
 * Session-keyed handoff of the RESOLVED policy to the authoritative identity
 * boundary.
 *
 * The session config is built before a fresh task has a durable ledger, and the
 * ledger is attached at the identity boundary once the runtime has allocated the
 * session id. Both seams must consume the SAME effective policy, so the resolved
 * value is bound to the session id and read back there.
 *
 * ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-01 (W2). The handoff carries a
 * LIFECYCLE STATE, because a resolved policy is not execution authority until the
 * identity boundary of an ACT activation consumes it:
 *
 *   - `pending` — resolved by the activation that is starting (config build or
 *     session-id allocation) and NOT yet consumed. A PLAN activation resolves a
 *     decision but owns no execution quantum, so its decision stays pending; a
 *     start that never reaches the identity boundary leaves it pending too.
 *     A PENDING decision is REPLACED by the next activation's resolution: an
 *     activation that never established authority must not silently outvote the
 *     activation that actually runs.
 *   - `settled` — an ACT activation's identity boundary consumed the decision, so
 *     this session id HAS an established execution authority. A later rebuild of
 *     the same session (mode / provider / terminal / MCP change) CONSERVES it:
 *     exactly like a durable ledger, an established authority is never
 *     retro-actively re-decided mid-session. `bindSessionExecutionPolicy` returns
 *     that established policy, so no caller can act on a different one.
 *
 * ONE record per session id — this is not a second registry: it is the same
 * bounded, in-memory handoff the objective and model-behavior-config bindings
 * already use, with the activation lifecycle made explicit. The durable ledger
 * snapshot remains the authority for a RESTORED session, and its persisted
 * completion policy still wins.
 *
 * ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02 (W1): the lifetime of a
 * decision is the lifetime of ITS OWN session, never the traffic around it.
 *
 * CORRECTION-01 bounded this handoff by CAPACITY (128 entries) and chose the
 * victim by insertion order, preferring a settled record. Allocating 128
 * unrelated sessions was therefore enough to destroy an authoritative decision:
 * a pending activation lost its own unresolved authority, and an established
 * incumbent lost an execution authority that `bindSessionExecutionPolicy` had
 * promised to conserve — after which the session silently accepted a NEW
 * re-resolution. Capacity is not a lifecycle: unrelated sessions have no claim
 * on this one.
 *
 * The bound is now the session's OWN lifecycle, and release is EXPLICIT
 * (`clearSessionExecutionPolicy`), driven by the host's existing terminal
 * session-deletion seam (`SdkTaskHistory.deleteSession`) alongside the existing
 * session-owned evidence cleanup. There is no eviction, no TTL, no background
 * collector, and no second registry: an activation's decision survives exactly
 * as long as the session that owns it, and disappears when that session is
 * deleted. An ordinary activation that ends without deleting its session leaves
 * one record behind — which is the point: that session may be rebuilt.
 */
interface SessionExecutionDecision {
	readonly policy: EffectiveExecutionPolicy
	readonly state: "pending" | "settled"
}

const sessionDecisions = new Map<string, SessionExecutionDecision>()

/**
 * Bind the resolved policy to a session id. Returns the policy in force.
 *
 * - no record      → the decision becomes pending; it is returned;
 * - pending record → the NEWEST activation decision replaces the un-established
 *                    one; the new decision is returned;
 * - settled record → the established authority is CONSERVED and returned, so the
 *                    caller's R2/attachment/objective decision is made from the
 *                    SAME policy the boundary will consume.
 */
export function bindSessionExecutionPolicy(sessionId: string, policy: EffectiveExecutionPolicy): EffectiveExecutionPolicy {
	const id = sessionId.trim()
	if (id.length === 0) return policy
	const existing = sessionDecisions.get(id)
	if (existing?.state === "settled") return existing.policy
	sessionDecisions.set(id, { policy, state: "pending" })
	return policy
}

/**
 * Consume the PENDING decision at the authoritative identity boundary of an ACT
 * activation and mark the session's execution authority ESTABLISHED.
 *
 * Returns `undefined` when no record exists (a direct/legacy caller with no
 * activation decision: it resolves from its own identity). A record that is
 * already `settled` is returned unchanged — the established authority is
 * conserved and nothing is re-decided.
 */
export function settleSessionExecutionPolicy(sessionId: string | undefined): EffectiveExecutionPolicy | undefined {
	if (!sessionId) return undefined
	const id = sessionId.trim()
	const existing = sessionDecisions.get(id)
	if (!existing) return undefined
	if (existing.state === "pending") {
		sessionDecisions.delete(id)
		sessionDecisions.set(id, { policy: existing.policy, state: "settled" })
	}
	return existing.policy
}

/**
 * The decision bound to a session, in any state.
 *
 * Peek, not take: callers use it to OBSERVE the decision in force (logging), and
 * the PLAN-mode read path uses it because no execution quantum exists to settle.
 */
export function peekSessionExecutionPolicy(sessionId: string | undefined): EffectiveExecutionPolicy | undefined {
	if (!sessionId) return undefined
	return sessionDecisions.get(sessionId.trim())?.policy
}

/**
 * RELEASE a session's bound decision.
 *
 * ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02 (W1/W2): this is the ONLY
 * bounded-lifetime mechanism for the handoff. Because there is no capacity
 * eviction, the host must release a decision when the session that OWNS it
 * reaches a terminal lifecycle event. The production seam is the existing
 * terminal session deletion (`SdkTaskHistory.deleteSession`), next to the
 * session-owned evidence cleanup it already performs.
 *
 * CORRECTION-02 (A) fixed the ORDERING at that seam: the release is a
 * post-condition of a SUCCESSFUL deletion, never a pre-condition of an attempted
 * one. A deletion that fails or rejects leaves the session — and therefore its
 * resumable, established authority — in place, so releasing first would violate
 * the conservation `bindSessionExecutionPolicy` guarantees. Release is called
 * only after the cloud `delete` resolves or after the local delete/legacy-cleanup
 * path completes.
 *
 * Release is per session id and idempotent; it never touches another session and
 * never re-resolves anything. After release, the next activation of that id is a
 * genuinely new task and binds its own resolution.
 *
 * Not a replacement/rebuild seam: a mode, provider, terminal-mode or MCP rebuild
 * of the SAME session id must NOT release (that is exactly the conservation
 * CORRECTION-01 established).
 */
export function clearSessionExecutionPolicy(sessionId: string): void {
	sessionDecisions.delete(sessionId.trim())
}

/**
 * The policy an attachment must use for a session.
 *
 * A policy already BOUND to the session wins (first binding wins — an incumbent
 * activation's engineering authority is never replaced by a later resolution).
 * Otherwise the policy is resolved from the supplied EFFECTIVE identity, which is
 * exactly what the session config builder resolved its decision from, so both
 * seams agree without sharing mutable state.
 *
 * A caller that supplies no identity (e.g. a direct unit-test or legacy direct
 * `start()` call) resolves from the environment alone — the pre-existing
 * contract: no model identity, no model default.
 */
export function resolveSessionExecutionPolicy(
	sessionId: string | undefined,
	identity: ExecutionPolicyIdentity = {},
): EffectiveExecutionPolicy {
	return peekSessionExecutionPolicy(sessionId) ?? resolveEffectiveExecutionPolicy(identity)
}

/** True when the EFFECTIVE policy asks for TWL on this session. */
export function isTaskWorkLedgerRequestedForSession(
	sessionId: string | undefined,
	identity: ExecutionPolicyIdentity = {},
): boolean {
	return resolveSessionExecutionPolicy(sessionId, identity).taskWorkLedger.enabled
}
