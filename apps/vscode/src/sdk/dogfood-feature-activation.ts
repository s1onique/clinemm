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

import { setPreparationAttributionCaptureArmed } from "@cline/core"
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
 * ACT-CLINEMM-INITIAL-WORK-ALLOCATION-DETERMINISM-01 (IWAD-01, W6) — the
 * feature identity of the DELIVERED deterministic initial work allocation
 * capability.
 *
 * The capability has its OWN production resolver and its OWN qualified
 * operating mode: it acts only at a genuine initialization boundary where
 * committed state already determines the single eligible candidate, and it
 * commits through the incumbent `select_item` kernel transition. The profile
 * makes it REACHABLE; it never widens what the mechanism itself decides.
 */
export const IWAD_INITIAL_ALLOCATION_DETERMINISM_FEATURE_ID = "iwad-initial-allocation-determinism"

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
 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1) — the
 * feature identity of the bounded, temporary recovery-observer capture.
 *
 * Its activation is resolved by the SAME registry as every other selector, so
 * the dogfood profile activates it with no environment variable of its own.
 * The capability remains REACHABILITY: the capture is observational, and the
 * runtime still decides, on its own pending-attempt state, whether to observe.
 */
export const RECOVERY_OBSERVER_BOUNDARY_CAPTURE_FEATURE_ID = "recovery-observer-boundary-capture"

/**
 * TANC-01-C1-A2 TERMINAL CLEANUP — the feature identity of the DELIVERED
 * committed-canonical-observation SUPPRESSION lever
 * (`coalesceCommittedCanonicalObservations`) on the background-notify
 * coordinator.
 *
 * Its INTRINSIC SDK default is OFF (`DEFERRED_NO_INCREMENTAL_BENEFIT_
 * ESTABLISHED`): the integrated matched-pair witness established no incremental
 * benefit for the suppression, because the authenticated committed-tool-result
 * settlement owns the redundant continuation on its own. The dogfood profile
 * therefore ENABLES it explicitly, and an explicit operator override — in
 * either direction, including an explicit disable during dogfood — still wins.
 */
export const TANC_COMMITTED_OBSERVATION_COALESCENCE_FEATURE_ID = "tanc-committed-observation-coalescence"

/**
 * ACT-CLINEMM-VTK-BWA-02-C1 — the feature identity of the DELIVERED bounded
 * structured command join capability.
 *
 * The capability is host-authoritative: when enabled, an ordinary managed
 * `backgroundExec` invocation (`notifyOnCompletion !== true`) JOINS its own
 * job's terminal outcome across the soft wait budget via the incumbent HOBA
 * terminal-await machinery (`CommandJobManager.awaitTerminal`) instead of
 * returning a running envelope. Explicit detached invocations
 * (`notifyOnCompletion: true`) and the stable profile keep the incumbent
 * running-envelope semantics unchanged.
 *
 * The profile changes REACHABILITY only: the capability's own qualified
 * operating mode (one identity, no relaunch, original deadline, retained
 * abort ownership, explicit await-failure disposition) is untouched.
 */
export const STRUCTURED_COMMAND_JOIN_FEATURE_ID = "structured-command-join"

/**
 * ACT-CLINEMM-ALS-04 — the feature identity of the DELIVERED read-only
 * semantic code-intelligence tool.
 *
 * REACHABILITY only: when enabled the host registers the read-only
 * `code_intelligence` tool. The capability keeps its own qualified operating
 * mode (task-authorized workspace, editor trust, realpath containment, bounded
 * results, deadline, one in-flight lane).
 */
export const CODE_INTELLIGENCE_FEATURE_ID = "code-intelligence"

/**
 * ACT-CLINEMM-SDT-02-C2 — the feature identity of the native single-document
 * formatter tool (`format_document`).
 */
export const FORMAT_DOCUMENT_FEATURE_ID = "format-document"

/**
 * ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01 — the feature identity
 * of the DELIVERED read-only, task-scoped evidence inspection view.
 *
 * REACHABILITY only, and even that is not authority: when this bit is ON the
 * host registers the `inspect_task_evidence` tool, but a read is admitted ONLY
 * when the host has also recorded an explicit, task-bound, view-scoped operator
 * grant for THIS task. Enabling the flag alone discloses nothing.
 */
export const TASK_EVIDENCE_VIEW_FEATURE_ID = "task-evidence-view"

/**
 * ACT-CLINEMM-AA-05-10-REPOSITORY-INSPECTION-WORKFLOW-QUALIFICATION-01 — the
 * feature identity of the DELIVERED read-only, pure, bounded structured-data
 * inspection operation (`inspect_json`).
 *
 * REACHABILITY only, and AUTHORITY-FREE: when this bit is ON the host registers
 * the `inspect_json` tool. The tool opens no path, resolves no reference,
 * spawns no subprocess, contacts no network and mutates nothing — it is a
 * bounded transformation of JSON text the CALLER supplied. Enabling the flag
 * discloses nothing that the caller did not already hold.
 */
export const STRUCTURED_DATA_INSPECTION_FEATURE_ID = "structured-data-inspection"

/**
 * ACT-CLINEMM-AA-05-21-MODEL-CALLABLE-REPOSITORY-INSPECTION-01 — the feature
 * identity of the DELIVERED read-only, independently-authorized repository
 * inspection operations (`list_repository_files`, `inspect_git`).
 *
 * REACHABILITY only: when this bit is ON the host registers the two tools.
 * Neither tool carries any authority of its own — every call requires the
 * incumbent session read authority, active owner identity, editor trust and
 * the per-path `.clineignore` disclosure boundary supplied by the host seam;
 * an absent fact fails closed. Enabling the flag makes the capability
 * reachable, never authoritative.
 */
export const REPOSITORY_INSPECTION_FEATURE_ID = "repository-inspection"

/**
 * ACT-CLINEMM-HAA-04-03-C3 — the feature identity of the DELIVERED
 * content-free context-economics preparation-attribution capture
 * (`context-economics-preparation-capture` in `@cline/core`).
 *
 * THE CAPABILITY IS OBSERVATIONAL AND AUTHORITY-FREE: it retains counts,
 * signed deltas, scoped opaque identifiers, enums and bounded retention
 * accounting only. It never changes a request, an admission outcome, an
 * invocation, a scheduling decision, a cache operation or a provider
 * dispatch, and it retains no raw prompt, message, tool payload, path,
 * header or credential.
 *
 * OPERATOR POLICY (ACT-CLINEMM-HAA-04-03-C3, explicit operator decision
 * 2026-12-21): DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF. The trusted
 * launcher-owned `CLINEMM_RUNTIME_PROFILE=dogfood` marker is the ONLY
 * authority that may arm the capture. Public/stable/unset/unknown/malformed
 * profiles stay OFF, and this ACT allows NO override to enable the new
 * capture outside dogfood. Inside dogfood an explicit operator disable wins
 * and is never re-armed by a later profile default.
 */
export const HAA_CONTEXT_ATTRIBUTION_CAPTURE_FEATURE_ID = "haa0403-context-economics-attribution-capture"

/**
 * ACT-CLINEMM-HAA-05-02 — the feature identity of the DELIVERED bounded
 * MYC recall-provenance carrier.
 *
 * The capability is authority-free (recalled data carries
 * `authorization: "none"` and the host's own authorization remains the sole
 * authority) but it CHANGES the model-facing envelope of the existing prime
 * packet by making the data-only source class explicit, so it is registered
 * as `DOGFOOD_DEFAULT_ON_QUALIFIED`: the profile makes it REACHABLE, and the
 * mechanism keeps its own qualified mode (an incomplete or inconsistently
 * bound observation is never promoted to a complete scoped record).
 */
export const MYC_RECALL_PROVENANCE_FEATURE_ID = "myc-recall-provenance"

/**
 * ACT-CLINEMM-MPS-04-C3 (I4C) — the feature identity of the DELIVERED
 * per-session skill-exposure observation.
 *
 * The capability attaches a session-scoped observer to the session runtime's
 * own user-instruction extension. It is OBSERVATIONAL and authority-free: the
 * observer never blocks, awaits, retries or changes a tool result, provider
 * payload, outcome or ledger transition, and an absent observer leaves the
 * incumbent bytes identical. This bit is REACHABILITY only.
 */
export const SKILL_EXPOSURE_OBSERVATION_FEATURE_ID = "skill-exposure-observation"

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
		/**
		 * ACT-CLINEMM-INITIAL-WORK-ALLOCATION-DETERMINISM-01 (IWAD-01):
		 * deterministic initial work allocation through the incumbent kernel
		 * transition.
		 */
		readonly initialAllocationDeterminism: boolean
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
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * Whether the BOUNDED RECOVERY-OBSERVER CAPTURE is armed.
	 *
	 * It is REACHABILITY, never authority: the runtime still evaluates only a
	 * pending recovery attempt at the request-assembly boundary, and the
	 * captured facts are observational. Enabling it cannot change a recovery
	 * decision, an opportunity, a terminal classification, an invocation or a
	 * completion outcome.
	 *
	 * A dogfood launch arms it with NO environment variable and independently
	 * of provider and model identity; the stable profile leaves it OFF; and an
	 * explicit operator override wins in either direction.
	 */
	readonly recoveryObserverBoundaryCapture: boolean
	/**
	 * TANC-01-C1-A2 TERMINAL CLEANUP — the EFFECTIVE activation bit of the
	 * committed-canonical-observation SUPPRESSION lever, per the resolved
	 * registry.
	 *
	 * This is the ONLY variable the flag governs. Authenticated
	 * committed-tool-result settlement and every incumbent settlement /
	 * discard authority stay enabled independently of it.
	 */
	readonly committedObservationCoalescence: boolean
	/**
	 * ACT-CLINEMM-VTK-BWA-02-C1 — the EFFECTIVE activation bit of the
	 * DELIVERED bounded structured command join capability, per the resolved
	 * registry.
	 *
	 * REACHABILITY only: when true, the host-authorized "join" mode is wired
	 * to the `run_commands` tool in the admitted `backgroundExec` mode. The
	 * capability's own qualified operating mode (one identity, no relaunch,
	 * original deadline, retained abort ownership, explicit await-failure
	 * disposition, explicit detach preserved) is untouched by this bit.
	 */
	readonly structuredCommandJoin: boolean
	/**
	 * ACT-CLINEMM-ALS-04 — the EFFECTIVE activation bit of the read-only
	 * semantic code-intelligence tool.
	 *
	 * REACHABILITY only: when true the host registers the `code_intelligence`
	 * tool. The tool keeps its own qualified operating mode (task-authorized
	 * workspace, editor trust, realpath containment, bounded results, deadline,
	 * one in-flight lane).
	 */
	readonly codeIntelligence: boolean
	/**
	 * ACT-CLINEMM-SDT-02-C2 — the EFFECTIVE activation bit of the native
	 * single-document formatter tool (`format_document`).
	 *
	 * REACHABILITY only: when true the host registers the explicit
	 * `format_document` tool. It keeps its own qualified operating mode
	 * (incumbent scope authority, per-operation approval, workspace trust,
	 * immutable pre-provider baseline, guarded revision-conditional apply).
	 */
	readonly formatDocument: boolean
	/**
	 * ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01 — the EFFECTIVE
	 * activation bit of the read-only task-scoped evidence view.
	 *
	 * REACHABILITY only: when true the host registers the
	 * `inspect_task_evidence` tool. It is NOT authority — a read is admitted
	 * only with a valid host-recorded operator grant for this task.
	 */
	readonly taskEvidenceView: boolean
	/**
	 * ACT-CLINEMM-AA-05-10 — the EFFECTIVE activation bit of the read-only,
	 * pure, bounded structured-data inspection operation (`inspect_json`).
	 *
	 * REACHABILITY only, and authority-free: when true the host registers the
	 * tool. The tool processes only the JSON text the caller supplies, opens no
	 * resource and mutates nothing, so this bit confers no authority.
	 */
	readonly structuredDataInspection: boolean
	/**
	 * ACT-CLINEMM-AA-05-21 — the EFFECTIVE activation bit of the read-only,
	 * independently-authorized repository inspection tools
	 * (`list_repository_files`, `inspect_git`).
	 *
	 * REACHABILITY only: when true the host registers the two tools. Every
	 * call still requires the incumbent session read authority, active owner
	 * identity, editor trust and the per-path disclosure boundary; an absent
	 * fact fails closed.
	 */
	readonly repositoryInspection: boolean
	/**
	 * ACT-CLINEMM-HAA-04-03-C3 — the EFFECTIVE activation bit of the
	 * content-free context-economics preparation-attribution capture.
	 *
	 * REACHABILITY only, and OBSERVATIONAL: when true the core capture module
	 * is ARMED and a real preparation retains content-free attribution (counts,
	 * signed deltas, scoped opaque ids, enums, retention accounting). It
	 * changes no request, no admission outcome, no scheduling, no cache and no
	 * provider dispatch.
	 *
	 * DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF: this bit is true ONLY when the
	 * trusted launcher-owned runtime profile resolved to `dogfood` AND the
	 * registry's frozen precedence enabled the feature (an explicit operator
	 * disable in dogfood wins). Outside dogfood it is false regardless of any
	 * override.
	 */
	readonly haaContextAttributionCapture: boolean
	/**
	 * ACT-CLINEMM-HAA-05-02 — the EFFECTIVE activation bit of the DELIVERED
	 * bounded MYC recall-provenance carrier.
	 *
	 * REACHABILITY only, and authority-free: when true the session-start
	 * `myc prime` acquisition mints the bounded recall-provenance record and
	 * the first `beforeModel` contribution attaches it to the existing
	 * request-metadata bag (a distinct key from the AG-04 instruction
	 * provenance) and states the data-only source class in the model-facing
	 * envelope. Recalled data carries `authorization: "none"`: the carrier
	 * authorizes nothing and the host's own authorization remains the sole
	 * authority. When false the OFF path is the incumbent envelope and the
	 * incumbent (absent) metadata, byte-for-byte.
	 */
	readonly mycRecallProvenance: boolean
	/**
	 * ACT-CLINEMM-MPS-04-C3 (I4C): the EFFECTIVE activation bit of the
	 * per-session skill-exposure observation. REACHABILITY only: the observer is
	 * observational and authority-free.
	 */
	readonly skillExposureObservation: boolean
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
			initialAllocationDeterminism: isDogfoodFeatureEnabled(IWAD_INITIAL_ALLOCATION_DETERMINISM_FEATURE_ID, env, profile),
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
		// ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1):
		// the bounded recovery-observer capture is resolved through the SAME
		// registry, so a dogfood launch arms it with NO environment variable,
		// independently of provider and model identity, while the stable
		// profile leaves it OFF and an explicit operator override wins in
		// either direction.
		recoveryObserverBoundaryCapture: isDogfoodFeatureEnabled(RECOVERY_OBSERVER_BOUNDARY_CAPTURE_FEATURE_ID, env, profile),
		// TANC-01-C1-A2 TERMINAL CLEANUP: the suppression lever is resolved
		// through the SAME registry, so the dogfood profile enables it with no
		// environment variable of its own while an explicit operator override —
		// including an explicit disable during dogfood — still wins.
		committedObservationCoalescence: isDogfoodFeatureEnabled(TANC_COMMITTED_OBSERVATION_COALESCENCE_FEATURE_ID, env, profile),
		// ACT-CLINEMM-VTK-BWA-02-C1: the bounded structured command join is
		// resolved through the SAME registry, so the dogfood profile makes it
		// REACHABLE with no environment variable of its own while the stable
		// profile leaves it OFF and an explicit operator override wins in
		// either direction.
		structuredCommandJoin: isDogfoodFeatureEnabled(STRUCTURED_COMMAND_JOIN_FEATURE_ID, env, profile),
		// ACT-CLINEMM-ALS-04: the read-only semantic code-intelligence tool is
		// resolved through the SAME registry, so the dogfood profile makes it
		// reachable with no environment variable of its own while the stable
		// profile leaves it OFF and an explicit operator override wins either way.
		codeIntelligence: isDogfoodFeatureEnabled(CODE_INTELLIGENCE_FEATURE_ID, env, profile),
		// ACT-CLINEMM-SDT-02-C2: the native single-document formatter tool is
		// resolved through the SAME registry, so the dogfood profile makes it
		// reachable with no environment variable of its own while the stable
		// profile leaves it OFF and an explicit operator override wins either way.
		formatDocument: isDogfoodFeatureEnabled(FORMAT_DOCUMENT_FEATURE_ID, env, profile),
		// ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01: the read-only
		// task-scoped evidence view is resolved through the SAME registry. It is
		// EXPLICIT_OPT_IN, so BOTH profiles leave it OFF unless the operator
		// overrides it — and even then it requires a host-recorded operator grant.
		taskEvidenceView: isDogfoodFeatureEnabled(TASK_EVIDENCE_VIEW_FEATURE_ID, env, profile),
		// ACT-CLINEMM-AA-05-10: the pure bounded structured-data inspection
		// operation is resolved through the SAME registry, so the dogfood
		// profile makes it reachable with no environment variable of its own
		// while the stable profile leaves it OFF and an explicit operator
		// override wins in either direction. It is authority-free: the tool
		// processes only caller-supplied JSON text.
		structuredDataInspection: isDogfoodFeatureEnabled(STRUCTURED_DATA_INSPECTION_FEATURE_ID, env, profile),
		// ACT-CLINEMM-AA-05-21: the read-only repository inspection tools are
		// resolved through the SAME registry, so the dogfood profile makes them
		// reachable with no environment variable of its own while the stable
		// profile leaves them OFF and an explicit operator override wins in
		// either direction. Every call still requires independent authority.
		repositoryInspection: isDogfoodFeatureEnabled(REPOSITORY_INSPECTION_FEATURE_ID, env, profile),
		// ACT-CLINEMM-HAA-04-03-C3 — DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF.
		//
		// The registry resolves the feature's frozen precedence (an explicit
		// operator disable inside dogfood wins over the profile default), and
		// the PROFILE GATE is applied HERE, at the SOLE activation authority:
		// the trusted launcher-owned `CLINEMM_RUNTIME_PROFILE=dogfood` marker
		// is the only authority that may arm this new capture. Outside
		// dogfood the bit is FALSE regardless of any override — this ACT
		// allows no override to enable the new capture outside dogfood.
		haaContextAttributionCapture:
			profile === "dogfood" && isDogfoodFeatureEnabled(HAA_CONTEXT_ATTRIBUTION_CAPTURE_FEATURE_ID, env, profile),
		// ACT-CLINEMM-HAA-05-02 — the delivered bounded MYC recall-provenance
		// carrier is resolved through the SAME registry, so the dogfood
		// profile makes it REACHABLE with no environment variable of its own
		// while the stable profile leaves it OFF and an explicit operator
		// override wins in either direction (including an explicit disable in
		// dogfood). This bit is REACHABILITY only: recalled data authorizes
		// nothing, and an incomplete observation is never promoted.
		mycRecallProvenance: isDogfoodFeatureEnabled(MYC_RECALL_PROVENANCE_FEATURE_ID, env, profile),
		// ACT-CLINEMM-MPS-04-C3 (I4C): the per-session skill-exposure observation
		// is resolved through the SAME registry, so the dogfood profile makes it
		// REACHABLE with no environment variable of its own while the stable
		// profile leaves it OFF and an explicit operator override wins in either
		// direction (including an explicit disable during dogfood). This bit is
		// REACHABILITY only: the observer is observational and authority-free.
		skillExposureObservation: isDogfoodFeatureEnabled(SKILL_EXPOSURE_OBSERVATION_FEATURE_ID, env, profile),
		profile,
		overrideEnvVars: {
			hepCompactionShadow: HEP_COMPACTION_SHADOW_ENV_VAR,
			hepTwlAllocationShadow: HEP_TWL_ALLOCATION_SHADOW_ENV_VAR,
		},
	}
	activationState = state
	// ACT-CLINEMM-HAA-04-03-C3 — THE PRODUCTION ACTIVATION of the content-free
	// context-economics preparation-attribution capture.
	//
	// This call IS the sole production authority that arms the core capture
	// module (`setPreparationAttributionCaptureArmed` had NO production caller
	// before this ACT — the reproduced W1 activation GAP). It runs ONCE from
	// extension activation, BEFORE any SDK session is created, so a dogfood
	// launch with no extra knob activates the capture before the first relevant
	// preparation observation.
	//
	// The armed value is the EFFECTIVE bit, so a DISARM is published too: an
	// explicit operator disable (or any non-dogfood profile) reaches the module
	// as `false`, never as "leave whatever was there" — a disabled capture is
	// therefore never re-armed by a later profile default.
	setPreparationAttributionCaptureArmed(state.haaContextAttributionCapture)
	return state
}

/**
 * ACT-CLINEMM-VTK-BWA-02-C1 — the EFFECTIVE activation bit of the bounded
 * structured command join capability, per the resolved registry.
 *
 * FAIL-CLOSED WHEN THE REGISTRY HAS NOT SPOKEN: before extension activation
 * (or in a caller that runs before it) there is no resolved state, and this
 * returns `false` — the same answer the stable profile gives, so the disabled
 * path is semantically identical to the incumbent `"yield"` policy (an
 * ordinary invocation returns the running envelope at the soft wait budget).
 * An explicit operator override still wins inside the registry (in either
 * direction, including an explicit disable during dogfood).
 */
export function resolveStructuredCommandJoinEnabled(): boolean {
	return activationState?.structuredCommandJoin === true
}

/**
 * ACT-CLINEMM-VTK-BWA-02-C1 — the PRODUCTION COMPOSITION of the structured
 * command join activation.
 *
 * The join mode is wired ONLY in the admitted `backgroundExec` mode (the
 * managed-job path that owns `CommandJobManager` job identities and the HOBA
 * terminal-await machinery). The `vscodeTerminal` foreground path keeps its
 * own distinct 300-second auto-proceed contract unchanged.
 *
 * Returns the literal `"yield"` whenever the profile feature is OFF, the seam
 * has not spoken, or the effective terminal mode is `vscodeTerminal`. That is
 * the SAME answer the stable profile gives, so the disabled path is
 * byte-for-byte the incumbent policy.
 */
export function resolveStructuredCommandJoinMode(effectiveTerminalExecutionMode: string): "yield" | "join" {
	return effectiveTerminalExecutionMode === "backgroundExec" && resolveStructuredCommandJoinEnabled() ? "join" : "yield"
}

/**
 * ACT-CLINEMM-ALS-04 — the EFFECTIVE activation bit of the read-only semantic
 * code-intelligence tool, per the resolved registry.
 *
 * FAIL-CLOSED WHEN THE REGISTRY HAS NOT SPOKEN: before extension activation
 * there is no resolved state, and this returns `false` — the same answer the
 * stable profile gives, so the disabled path is byte-for-byte the incumbent
 * tool set. An explicit operator override still wins inside the registry.
 */
export function resolveCodeIntelligenceEnabled(): boolean {
	return activationState?.codeIntelligence === true
}

/**
 * ACT-CLINEMM-SDT-02-C2 — the EFFECTIVE activation bit of the native
 * single-document formatter tool (`format_document`), per the resolved
 * registry.
 *
 * FAIL-CLOSED WHEN THE REGISTRY HAS NOT SPOKEN: before extension activation
 * there is no resolved state, and this returns `false` — the same answer the
 * stable profile gives, so the disabled path leaves the incumbent tool set
 * byte-for-byte unchanged and never calls the formatting provider or the
 * mutation adapter. An explicit operator override still wins inside the
 * registry.
 */
export function resolveFormatDocumentEnabled(): boolean {
	return activationState?.formatDocument === true
}

/**
 * ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01 — the EFFECTIVE
 * activation bit of the read-only task-scoped evidence view, per the resolved
 * registry.
 *
 * FAIL-CLOSED WHEN THE REGISTRY HAS NOT SPOKEN: before extension activation
 * there is no resolved state and this returns `false`, the same answer the
 * stable profile gives. It is EXPLICIT_OPT_IN, so BOTH profiles leave it OFF
 * unless the operator explicitly overrides it.
 *
 * This bit is REACHABILITY ONLY. Even when it is true, a read is admitted only
 * when a host-recorded, task-bound, view-scoped operator grant is present and
 * still active at the disclosure boundary.
 */
export function resolveTaskEvidenceViewEnabled(): boolean {
	return activationState?.taskEvidenceView === true
}

/**
 * ACT-CLINEMM-AA-05-10 — the EFFECTIVE activation bit of the read-only, pure,
 * bounded structured-data inspection operation (`inspect_json`), per the
 * resolved registry.
 *
 * FAIL-CLOSED WHEN THE REGISTRY HAS NOT SPOKEN: before extension activation
 * there is no resolved state and this returns `false` — the same answer the
 * stable profile gives, so the disabled path leaves the incumbent tool set
 * byte-identical. An explicit operator override still wins inside the registry.
 */
export function resolveStructuredDataInspectionEnabled(): boolean {
	return activationState?.structuredDataInspection === true
}

/**
 * ACT-CLINEMM-AA-05-21 — the EFFECTIVE activation bit of the read-only,
 * independently-authorized repository inspection tools
 * (`list_repository_files`, `inspect_git`).
 *
 * FAIL-CLOSED WHEN THE REGISTRY HAS NOT SPOKEN: before extension activation
 * there is no resolved state and this returns `false` — the same answer the
 * stable profile gives, so the disabled path leaves the incumbent tool set
 * byte-identical. An explicit operator override still wins inside the registry.
 */
export function resolveRepositoryInspectionEnabled(): boolean {
	return activationState?.repositoryInspection === true
}

/**
 * ACT-CLINEMM-HAA-04-03-C3 — the EFFECTIVE activation bit of the content-free
 * context-economics preparation-attribution capture, per the resolved registry.
 *
 * FAIL-CLOSED WHEN THE REGISTRY HAS NOT SPOKEN: before extension activation
 * there is no resolved state, and this returns `false` — an unresolved
 * lifecycle authority NEVER guesses dogfood (it is OFF/unknown until the
 * authoritative activation has run). Outside the trusted dogfood profile this
 * is `false` regardless of any override.
 */
export function resolveHaaContextAttributionCaptureEnabled(): boolean {
	return activationState?.haaContextAttributionCapture === true
}

/**
 * ACT-CLINEMM-HAA-05-02 — the EFFECTIVE activation bit of the DELIVERED
 * bounded MYC recall-provenance carrier, per the resolved registry.
 *
 * FAIL-CLOSED WHEN THE REGISTRY HAS NOT SPOKEN: before extension activation
 * there is no resolved state, and this returns `false` — the same answer the
 * stable profile gives, so the OFF path is byte-for-byte the incumbent prime
 * envelope with the incumbent (absent) metadata. An explicit operator
 * override still wins inside the registry (in either direction, including an
 * explicit disable during dogfood).
 */
export function resolveMycRecallProvenanceEnabled(): boolean {
	return activationState?.mycRecallProvenance === true
}

/**
 * ACT-CLINEMM-MPS-04-C3 (I4C) — the EFFECTIVE activation bit of the per-session
 * skill-exposure observation, per the resolved registry.
 *
 * FAIL-CLOSED WHEN THE REGISTRY HAS NOT SPOKEN: before extension activation
 * this returns `false`, so the incumbent path (no observer at all, byte-for-byte
 * unchanged tool results) is what runs. An explicit operator override still
 * wins inside the registry in either direction.
 */
export function resolveSkillExposureObservationEnabled(): boolean {
	return activationState?.skillExposureObservation === true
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
 * ACT-CLINEMM-INITIAL-WORK-ALLOCATION-DETERMINISM-01 (IWAD-01, W6) — the
 * EFFECTIVE activation bit of the delivered deterministic initial work
 * allocation capability.
 *
 * FAIL-CLOSED WHEN THE REGISTRY HAS NOT SPOKEN: before extension activation
 * (or in any caller that runs earlier) there is no resolved state, and this
 * returns `false`. That is the same answer the stable profile gives, so the
 * disabled path is semantically identical to the incumbent behaviour: no
 * allocation is considered, no transition is proposed and no state is
 * touched. An explicit operator override still wins inside the registry.
 */
export function resolveIwadInitialAllocationEnabled(): boolean {
	return activationState?.twl.initialAllocationDeterminism ?? false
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
 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1) — the
 * EFFECTIVE activation bit of the bounded recovery-observer capture, per the
 * resolved registry.
 *
 * When the registry has NOT spoken this returns `undefined`, so the consumer
 * falls back to its OWN incumbent behaviour instead of inventing an answer.
 *
 * The returned bit is REACHABILITY only. The capture is observational: it
 * cannot change a recovery decision, an opportunity, a terminal
 * classification, an invocation, a scheduling decision or a completion
 * outcome, and the runtime still decides whether an applicable pending
 * attempt exists.
 */
export function resolveRecoveryObserverBoundaryCaptureEnabledFromProfile(): boolean | undefined {
	return activationState?.recoveryObserverBoundaryCapture
}

/**
 * TANC-01-C1-A2 TERMINAL CLEANUP — the EFFECTIVE activation bit of the
 * committed-canonical-observation SUPPRESSION lever, per the resolved registry.
 *
 * When the registry has NOT spoken this returns `undefined`, so the caller
 * falls back to its OWN incumbent behaviour — which, after the terminal
 * cleanup, is the coordinator's intrinsic `DEFAULT_OFF`. That is why this is a
 * tri-state rather than a boolean: "the profile has not spoken" is NOT "the
 * profile enabled suppression".
 *
 * The returned bit governs the SUPPRESSION ONLY. Authenticated
 * committed-tool-result settlement and every incumbent settlement / discard
 * authority are independent of it and stay enabled either way.
 */
export function resolveCommittedObservationCoalescenceFromProfile(): boolean | undefined {
	return activationState?.committedObservationCoalescence
}

/**
 * TANC-01-C1-A2 TERMINAL CLEANUP — the PRODUCTION COMPOSITION of the
 * committed-canonical-observation SUPPRESSION lever.
 *
 * This is the single expression the production coordinator construction seam
 * (`SdkController`) passes to `coalesceCommittedCanonicalObservations`, and it
 * is deliberately a `boolean` because the coordinator's intrinsic default is
 * OFF: an UNRESOLVED profile must fall back to that default, never to a
 * silently enabled optimization.
 *
 * Precedence is the registry's frozen one — an explicit operator override wins
 * over the profile default in either direction, including an explicit DISABLE
 * during dogfood.
 */
export function resolveCommittedObservationCoalescenceEnabled(): boolean {
	return activationState?.committedObservationCoalescence === true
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
