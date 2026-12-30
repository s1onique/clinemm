/**
 * Session-scoped auto-approval projection.
 *
 * ACT-CLINEMM-SESSION-AUTONOMY01 + ...-CORRECTION01 + ...-CORRECTION02
 *
 * This module defines a thin, ephemeral projection over the canonical
 * AutoApprove authority. It is NOT a new approval authority — every
 * effective decision still flows through:
 *
 *   1. The canonical SDK command policy (apps/vscode/src/sdk/sdk-tool-policies.ts
 *      → evaluateCommandPolicy() in @cline/core). Hard DENY remains DENY.
 *   2. isToolAutoApproved() for non-command tools, which reads the live
 *      persisted AutoApprovalSettings from StateManager.
 *
 * CORRECTION02 lifecycle invariants (vs CORRECTION01):
 *
 *   - getOverride() is PURE — it returns the bound override for a given
 *     session id without consuming any pre-arm intent. Pre-arm consumption
 *     lives in consumePendingOverride(sessionId), which is called exactly
 *     once at the authoritative session-id allocation site
 *     (SdkSessionLifecycle.startNewSession) and nowhere else. CORRECTION01's
 *     implementation made getOverride() consume state, which is brittle:
 *     the first approval callback wins, and lifecycle order is no longer
 *     explicit.
 *
 *   - clearTask/cancelTask call clearActiveOverride() (NOT the union
 *     clearSessionAutoApproval()). A pre-armed intent for the next task
 *     therefore survives cancellation of the current task, which is what
 *     the user actually wants when they arm a follow-up task.
 *
 *   - resolveSessionHostAuthorization(baseAuth, override) composes OVER
 *     baseAuth instead of manufacturing a fresh authorization. This makes
 *     explicitDenyRules preservation structural rather than conventional.
 *
 *   - setOverride(undefined, "none") still clears both the bound override
 *     AND the pre-arm intent — this is the UI toggle's "off" semantic,
 *     distinct from the production lifecycle hooks.
 *
 * What this module does:
 *
 *   - Defines a narrow "SessionAutoApprovalOverride" type ("none" | "all").
 *   - Hosts a single in-memory owner of that override, scoped to the
 *     active SDK session. It is intentionally NOT a global boolean,
 *     NOT in workspaceState, NOT in globalState, NOT in StateManager.
 *   - Exposes a pure resolver `resolveEffectiveAutoApproval(persisted, override)`
 *     that yields the effective AutoApprovalSettings used by the non-command
 *     `isToolAutoApproved()` path. It does not mutate its inputs.
 *   - Exposes `resolveSessionHostAuthorization(baseAuth, override)` for the
 *     command path: when the override is "all", the host authorization is
 *     composed OVER baseAuth (preserving explicitDenyRules) with mode:"all"
 *     + the base's explicitAllowRules (falling back to
 *     DEFAULT_COMMAND_HOST_ALLOW_RULES only when the base has none).
 *     Otherwise `undefined` is returned and the caller falls through to
 *     the existing `getCommandHostAuthorization(...)` flow unchanged.
 *   - Exposes `stripRequiresApproval(input)` so that when the override is
 *     active, the canonical policy's `model_escalation` rule does not
 *     reintroduce ASK after the user explicitly opted into ALL.
 *
 * CORRECTION01 added the pre-arm intent. CORRECTION02 made its lifecycle
 * explicit (pure read + authoritative consume) and made the host-authority
 * composition defensive against deny-rule regression.
 *
 * Hard invariants this module preserves:
 *
 *   - No persistent YOLO boolean is added to storage.
 *   - The canonical `evaluateCommandPolicy()` remains in the call path;
 *     we only project a different hostAuthorization into it.
 *   - The persisted `AutoApprovalSettings` (in StateManager) is NEVER mutated
 *     by enabling/disabling the session override. The resolver returns a NEW
 *     object.
 *   - Hard DENY in the command policy still DENY (it is checked at step 1,
 *     before any mode-based logic, and the override does not change this).
 *   - The composed host authorization preserves explicitDenyRules from the
 *     base (structural guarantee; today empty in production but available
 *     for future deny sources).
 *   - When the override is "all" the hostAuthorization is `{ mode: "all",
 *     explicitAllowRules: base.explicitAllowRules ?? DEFAULT_..., ...base }`
 *     so the policy still consults allow rules first; `execution_plan_invalid`
 *     is reachable on planner failure.
 *   - Override lifetime is bound to the active SDK session. clearTask() and
 *     cancelTask() destroy only the bound override (clearActiveOverride);
 *     a pre-armed intent survives cancellation of the current task and is
 *     consumed exactly once by consumePendingOverride() when the next task
 *     obtains its session id.
 */
import { type CommandHostAuthorization, DEFAULT_COMMAND_HOST_ALLOW_RULES } from "@cline/core"
import type { AutoApprovalSettings } from "@shared/AutoApprovalSettings"
import { Logger } from "@/shared/services/Logger"

/**
 * Session-scoped auto-approval override.
 *
 * - "none" (default): behavior is identical to the persisted AutoApprove
 *   settings; the override is a no-op projection.
 * - "all": for the duration of the active SDK session, ordinary read/edit/web/MCP
 *   categories are projected enabled and command tools enter the canonical
 *   command policy in `"all"` host mode. Hard DENY remains DENY.
 *
 * Intentionally narrow. Future ACTs may add a "selected" variant; YAGNI here.
 */
export type SessionAutoApprovalOverride = "none" | "all" | "all-learn"

/**
 * ACT-CLINEMM-ALM-01-SCOPED-APPROVAL-LEARNING-AND-SHADOW-EVIDENCE-01 (W1)
 *
 * The explicit, operator-owned, task-scoped LEARNING selection.
 *
 * It lives ON the existing ALL authority basis (`"all-learn"`), so every
 * authority projection is byte-identical to `"all"` — the canonical command
 * policy still runs unchanged and its verdict is retained as the SHADOW
 * verdict. The ONLY thing `"all-learn"` adds is an operator consent that a
 * bounded, independently authorized discretionary ASK may be admitted as an
 * observed learning occurrence instead of interrupting the operator.
 *
 * It is deliberately NOT:
 *   - a third authority mode (there is still one ALL basis);
 *   - a persisted setting (the store is ephemeral and in-memory);
 *   - inheritable (it is never pre-armed, never bound to a new session, and
 *     is destroyed by clearActiveOverride on task clear/cancel);
 *   - a substitute for explicit DENY / R5 / ungranted-resource consent.
 */
export const LEARN_OVERRIDE = "all-learn" as const

/**
 * ACT-CLINEMM-ALM-01 (W1): does this override carry the ALL authority basis?
 *
 * BOTH `"all"` (Enforce on ALL) and `"all-learn"` (Learn on ALL) do. Every
 * authority projection is derived from this predicate so the shadow verdict
 * for a subject is identical in the two arms — the arms differ ONLY in the
 * disposition of a discretionary ASK.
 */
export function isAllAuthorityOverride(override: SessionAutoApprovalOverride): boolean {
	return override === "all" || override === LEARN_OVERRIDE
}

/**
 * ACT-CLINEMM-ALM-01 (W1): was learning consent explicitly selected?
 *
 * This is a POSITIVE AUTHORITY FACT about the operator's selection. It is
 * never sufficient on its own to admit anything — the consuming decision
 * boundary must compose it with the independent resource/effect envelope,
 * the mandatory enforcement obligation and an evidence reservation.
 */
export function isLearnConsentSelected(override: SessionAutoApprovalOverride): boolean {
	return override === LEARN_OVERRIDE
}

/**
 * ACT-CLINEMM-ALM-01 (W1): validate an untrusted wire value for the override.
 * Used by the operator RPC ingress so an unknown value can never mutate host
 * behaviour, and so the accepted set has exactly one owner.
 */
export function parseSessionAutoApprovalOverride(value: string | undefined): SessionAutoApprovalOverride | undefined {
	const trimmed = value?.trim()
	if (trimmed === "none" || trimmed === "all" || trimmed === LEARN_OVERRIDE) {
		return trimmed
	}
	return undefined
}

/**
 * ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01
 *
 * Inputs to the explicit completion authority derivation. All four facts
 * are explicit booleans so the conservation matrix (CAI-13A/13B/13C) can
 * be exercised independently of the SDK side.
 *
 *   YOLO_REQUESTED        isYoloSessionRequested(persisted, override)
 *   SEATBELT_SELECTED     resolveExperimentalSandboxMode() === "seatbelt-experimental"
 *   SEATBELT_AVAILABLE    (await getSandboxBackend(...)) !== undefined
 *   interactive           true for VS Code (always); CLI uses a separate path
 */
export interface ExplicitCompletionAuthorityInputs {
	interactive: boolean
	persisted: AutoApprovalSettings
	override: SessionAutoApprovalOverride
	seatbeltSelected: boolean
	seatbeltAvailable: boolean
}

/**
 * ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01
 *
 * Authoritative "is the session requesting autonomous execution?" predicate.
 *
 * The plan (IMPLEMENTATION01 §2 + §4):
 *
 *   isYoloSessionRequested(persisted, override) =
 *     override === "all"
 *     ||
 *     (
 *       persisted.actions.readFiles
 *       && persisted.actions.editFiles
 *       && persisted.actions.executeSafeCommands
 *       && persisted.actions.useBrowser
 *       && persisted.actions.useMcp
 *     )
 *
 * Invariants:
 *   - Pure. No reads from StateManager, globalState, or session id.
 *   - Does NOT touch Seatbelt state (fact 2 is a separate concern).
 *   - The CLI --yolo axis is intentionally NOT consulted here — it is an
 *     upstream distinction (VS Code auto-approval is the ClineMM user-facing
 *     YOLO toggle; the CLI preset is the runtime's broader skip-approval
 *     mode, owned by `@cline/core`).
 *
 * Schema-coverage test (RED a.5) iterates the canonical 5-key set; legacy
 * compatibility fields (`readFilesExternally`, `editFilesExternally`,
 * `executeAllCommands`) are explicitly excluded (RED a.6).
 */
export function isYoloSessionRequested(persisted: AutoApprovalSettings, override: SessionAutoApprovalOverride): boolean {
	if (isAllAuthorityOverride(override)) {
		return true
	}
	return (
		persisted.actions.readFiles === true &&
		persisted.actions.editFiles === true &&
		persisted.actions.executeSafeCommands === true &&
		persisted.actions.useBrowser === true &&
		persisted.actions.useMcp === true
	)
}

/**
 * ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01
 *
 * Pure derivation of `explicitCompletionAuthority` from the four facts:
 *
 *   explicitCompletionAuthority =
 *     interactive
 *     && YOLO_REQUESTED
 *     && SEATBELT_SELECTED
 *     && SEATBELT_AVAILABLE
 *
 * This helper is the single owner of the conjunction. The four facts are
 * explicit booleans so the conservation matrix (CAI-13A/13B/13C) is
 * testable without an integration harness.
 *
 * CAI-13B is the load-bearing substrate-broken case:
 *   interactive=true, YOLO_REQUESTED=true, SEATBELT_SELECTED=true,
 *   SEATBELT_AVAILABLE=false → explicitCompletionAuthority=false
 *
 * Caller is responsible for resolving the four facts from their canonical
 * sources at the buildSessionConfig seam (cline-session-factory.ts).
 */
export function deriveExplicitCompletionAuthority(inputs: ExplicitCompletionAuthorityInputs): boolean {
	return (
		inputs.interactive === true &&
		isYoloSessionRequested(inputs.persisted, inputs.override) &&
		inputs.seatbeltSelected === true &&
		inputs.seatbeltAvailable === true
	)
}

/**
 * Pure resolver: produce the effective AutoApprovalSettings used by
 * isToolAutoApproved() and getCommandHostAuthorization().
 *
 * Invariants:
 *   - Does NOT mutate `persisted`.
 *   - Returns the SAME object reference when `override === "none"`.
 *   - Returns a NEW shallow-cloned object when `override === "all"`.
 *
 * The "all" projection enables the ordinary categories (read/edit/web/MCP)
 * while preserving the legacy/external-file fields exactly as today (we do
 * NOT silently widen authority to external files).
 *
 * For command tools, callers MUST still call getCommandHostAuthorization()
 * with the effective settings — `executeSafeCommands` continues to mean
 * "safe-only" host mode. When the override is "all", the caller should pass
 * `mode === "all"` directly into commandHostAuthorization() instead of using
 * getCommandHostAuthorization(). See `resolveEffectiveHostMode()`.
 */
export function resolveEffectiveAutoApproval(
	persisted: AutoApprovalSettings,
	override: SessionAutoApprovalOverride,
): AutoApprovalSettings {
	if (override === "none") {
		return persisted
	}
	// override === "all": ordinary categories projected enabled.
	return {
		...persisted,
		actions: {
			...persisted.actions,
			readFiles: true,
			readFilesExternally: persisted.actions.readFilesExternally,
			editFiles: true,
			editFilesExternally: persisted.actions.editFilesExternally,
			executeSafeCommands: persisted.actions.executeSafeCommands,
			executeAllCommands: true,
			useBrowser: true,
			useMcp: true,
		},
	}
}

/**
 * Pure resolver: produce the effective host command mode for the current
 * override.
 *
 * Returns `"all"` when the override is active (the user has explicitly opted
 * into unattended command execution for this task). Otherwise returns
 * `"safe-only"` when the persisted executeSafeCommands toggle is on, else
 * `"manual"`. The caller (SdkController) MUST still pass this through the
 * canonical `evaluateCommandPolicy()` — the override does not bypass
 * `host_hard_deny` or `execution_plan_invalid`.
 *
 * CORRECTION01: kept for back-compat callers (tests, prior wiring). The
 * new override-aware authority is built on top via
 * `resolveSessionHostAuthorization()`, which encodes option B (see below).
 */
export function resolveEffectiveHostMode(
	persisted: AutoApprovalSettings,
	override: SessionAutoApprovalOverride,
): "all" | "safe-only" | "manual" {
	if (isAllAuthorityOverride(override)) {
		return "all"
	}
	if (persisted.actions.executeSafeCommands) {
		return "safe-only"
	}
	return "manual"
}

/**
 * ACT-CLINEMM-SESSION-AUTONOMY01-CORRECTION02
 *
 * Compose the CommandHostAuthorization to feed into the canonical policy
 * lattice when the session override is active. **Composes over** the
 * existing `baseAuth` rather than manufacturing a fresh one, so:
 *
 *   - Any `explicitDenyRules` already configured on the host survive the
 *     override (today: absent in production, but injected by tests and
 *     available for future deny sources). CORRECTION01 dropped these;
 *     CORRECTION02 preserves them by spreading.
 *   - Any existing `explicitAllowRules` on the host are kept when set
 *     (we only fall back to DEFAULT_COMMAND_HOST_ALLOW_RULES when the
 *     host has none). This avoids accidentally widening a host that
 *     already has a narrower curated rule set.
 *
 * Two semantic decisions still live here:
 *
 *  1. Option B (carried from CORRECTION01): we project the host
 *     authorization to `mode: "all"` so the canonical policy's
 *     per-command precedence still consults `explicitAllowRules`
 *     first (and so `execution_plan_invalid` is reachable on planner
 *     failure). Only commands with no matching rule fall through to
 *     bare `host_mode_all`. This is materially different from a bare
 *     `mode: "all"` authorization, which short-circuits at step 3 of
 *     the precedence and skips the planner entirely.
 *
 *  2. Deny rules stay absolute — they are checked at step 1, before any
 *     mode-based logic. The override does not change this. By composing
 *     over `baseAuth`, we make that guarantee structural: the call
 *     site cannot accidentally drop the deny rules.
 *
 * Returns `undefined` when the override is inactive — callers fall through
 * to the existing `getCommandHostAuthorization(...)` flow unchanged.
 */
export function resolveSessionHostAuthorization(
	baseAuth: CommandHostAuthorization,
	override: SessionAutoApprovalOverride,
): CommandHostAuthorization | undefined {
	if (override !== "all" && override !== LEARN_OVERRIDE) {
		return undefined
	}
	const allowRules = baseAuth.explicitAllowRules ?? DEFAULT_COMMAND_HOST_ALLOW_RULES
	return {
		...baseAuth,
		mode: "all",
		explicitAllowRules: allowRules,
	}
}

/**
 * ACT-CLINEMM-SESSION-AUTONOMY01-CORRECTION01
 *
 * Strip `requires_approval` from a tool input so the canonical policy's
 * `model_escalation` rule does NOT override explicit user session
 * authority ("Approve all for this task" must mean ALL).
 *
 * Only the model hint is suppressed. The raw command payload is left
 * intact: hard deny rules, allow rules, and the planner all see the same
 * command bytes. This is intentionally NOT a hook into the policy — it
 * is an input-side filter applied ONLY when the session override is
 * active. Ordinary safe-only / manual paths remain model-honest.
 */
export function stripRequiresApproval(input: unknown): unknown {
	if (input == null || typeof input !== "object") {
		return input
	}
	const record = input as Record<string, unknown>
	if (!("requires_approval" in record)) {
		return input
	}
	const { requires_approval: _omitted, ...rest } = record
	return rest
}

/**
 * The single owner of the active session's auto-approval override.
 *
 * Why a class with explicit methods (not a bare module-global):
 *   - Bounded by the SdkController lifetime; we can prove no leak into a
 *     stale task because clearActiveOverride() is called from the
 *     clearTask/cancelTask choke-points.
 *   - Discoverable: every mutation and read goes through these methods,
 *     so a code reviewer can prove the override cannot silently resurrect.
 *   - Testable: a fresh instance per test trivially isolates state.
 *
 * CORRECTION01: also owns the **ephemeral pre-arm intent**: a user can
 * flip the toggle before any task exists.
 *
 * CORRECTION02: the lifecycle is now explicit:
 *   - getOverride() is PURE — never consumes intent.
 *   - consumePendingOverride(newSessionId) is the ONLY arm-consumer; it is
 *     called exactly once at the authoritative session-id allocation site.
 *   - clearActiveOverride() destroys only the bound override; the pre-arm
 *     survives the cancellation of the current task (so an arm-then-cancel
 *     workflow can still let the next task start in ALL mode).
 *   - clearPendingArm() destroys only the pre-arm.
 *   - clearSessionAutoApproval() is the legacy union of both; the
 *     production lifecycle prefers the targeted methods above.
 *
 * Threading: all methods are synchronous; the SDK coordinator's approval
 * callback already runs on the extension-host main loop, so a snapshot
 * read at entry is sufficient. No async locking required.
 */
export class SessionAutoApprovalStore {
	private current: SessionAutoApprovalOverride = "none"
	private currentSessionId: string | undefined
	/**
	 * One-shot pre-arm intent. When set, the next `getOverride()` call
	 * for any session id returns this value AND consumes it. Subsequent
	 * reads see the regular bound state.
	 */
	private armedOverride: SessionAutoApprovalOverride = "none"
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3 (W1 RP-06 residual):
	 * monotonic counter incremented on every effective write to the BOUND
	 * authority (`current`/`currentSessionId`). A decision composed under a
	 * given generation is only admissible while the generation is unchanged:
	 * a loss-then-re-enable (ABA) advances the generation, so the stale
	 * pre-loss decision is rejected and only a genuinely fresh
	 * current-authority decision may admit.
	 */
	private boundAuthorityGeneration = 0
	/**
	 * ACT-CLINEMM-ALM-01-C1 (W2): the operator's Learn selection bound to one
	 * exact effective-envelope identity at one generation. Never inherited:
	 * it is cleared with the bound override and is only honoured while the
	 * same session still carries the explicit Learn selection at the same
	 * generation.
	 */
	private learnEnvelopeBinding: LearnEnvelopeBinding | undefined
	/**
	 * ACT-CLINEMM-ALM-01-C2 (W2): the host-issued Learn consent PROPOSAL the
	 * operator is currently being shown. Non-authorizing by construction —
	 * it selects nothing and binds nothing until an explicit confirmation
	 * carries its exact `proposalId` back while the session and generation
	 * are still current.
	 */
	private learnEnvelopeProposal: LearnEnvelopeProposal | undefined
	/**
	 * ACT-CLINEMM-ALM-02 (W1): the operator's PERSISTENT GLOBAL Learn
	 * preference, mirrored from the durable global setting
	 * (`clinemmApprovalLearningEnabled`) by the host owner. Absent/false is
	 * the incumbent ordinary behaviour. It is NOT a resource grant, NOT a
	 * task property and NOT writable by tool/model text: only the operator
	 * settings boundary calls `setGlobalLearnPreference`.
	 */
	private globalLearnEnabled = false
	/**
	 * ACT-CLINEMM-ALM-02 (W1): was the CURRENT bound override manufactured
	 * from the global Learn preference (rather than an explicit operator
	 * ordinary/legacy selection)? Disabling the global preference revokes a
	 * Learn-generated binding and restores the underlying ordinary override.
	 */
	private boundLearnFromGlobal = false
	/** The legitimate ordinary override underlying a global-Learn binding. */
	private ordinaryUnderlying: SessionAutoApprovalOverride = "none"

	/** Current bound-authority write generation (monotonic, starts at 0). */
	getAuthorityGeneration(): number {
		return this.boundAuthorityGeneration
	}

	/**
	 * ACT-CLINEMM-ALM-02 (W1): mirror the durable global Learn preference
	 * into this store. This is the ONLY ingress; the host owner calls it
	 * after the durable write is acknowledged.
	 *
	 * Disabling IMMEDIATELY revokes a Learn-generated binding (generation
	 * advances, learn binding/proposal cleared) and restores the legitimate
	 * underlying ordinary override (or "none"). It never cancels an
	 * already-started process and never mutates persisted category settings.
	 */
	setGlobalLearnPreference(enabled: boolean): void {
		const next = enabled === true
		if (this.globalLearnEnabled === next) {
			return
		}
		this.globalLearnEnabled = next
		if (next) {
			Logger.log("[SessionAutoApproval] global Learn preference ENABLED (persistent operator setting)")
			// ACT-CLINEMM-ALM-02-C1 (W2, P1-C): enabling on an ALREADY ACTIVE
			// task selects the preference for the live session WITHOUT
			// changing its effective override — applicability is still
			// resolved and bound before any promotion (P0-B). The ordinary
			// policy in force at enable time is remembered so a later
			// disable restores it exactly. An explicit per-task Learn
			// selection is left untouched (it is not Learn-from-global).
			if (this.currentSessionId !== undefined && !this.boundLearnFromGlobal && this.current !== LEARN_OVERRIDE) {
				this.boundLearnFromGlobal = true
				this.ordinaryUnderlying = this.current
			}
			return
		}
		// Disable: revoke a Learn-generated binding, restore ordinary truth.
		this.learnEnvelopeProposal = undefined
		if (this.boundLearnFromGlobal && this.currentSessionId !== undefined) {
			const restore = this.ordinaryUnderlying
			this.current = restore
			this.boundLearnFromGlobal = false
			this.ordinaryUnderlying = "none"
			this.bumpAuthorityGeneration()
			Logger.log(`[SessionAutoApproval] global Learn disabled → restored ordinary override=${restore}`)
			return
		}
		this.boundLearnFromGlobal = false
		this.ordinaryUnderlying = "none"
		Logger.log("[SessionAutoApproval] global Learn disabled")
	}

	/** ACT-CLINEMM-ALM-02 (W1): is the persistent global Learn preference on? */
	isGlobalLearnEnabled(): boolean {
		return this.globalLearnEnabled
	}

	/**
	 * ACT-CLINEMM-ALM-02-C1 (W2, P0-B): is the persistent global Learn
	 * preference the pending/effective Learn selection for `sessionId`?
	 * True from the moment the preference binds to the session (including
	 * while applicability is still being resolved), independent of whether the
	 * effective override has been promoted to `all-learn` yet. The binding
	 * flow checks THIS — never `getOverride === "all-learn"`, which would
	 * refuse to resolve the very applicability that promotion depends on.
	 */
	isGlobalLearnSelectedForSession(sessionId: string | undefined): boolean {
		if (!sessionId) {
			return false
		}
		return this.globalLearnEnabled === true && this.boundLearnFromGlobal === true && this.currentSessionId === sessionId
	}

	/**
	 * ACT-CLINEMM-ALM-02 (W1): bind an independently resolved CURRENT
	 * envelope for the active session under the persistent global consent,
	 * with no operator confirmation ritual. The caller must have already
	 * revalidated owner/session/generation across its awaits; this method
	 * re-checks the store's own facts synchronously.
	 *
	 * A re-bind of a DIFFERENT envelope advances the generation, so every
	 * token/plan captured against the previous scope stays invalid.
	 */
	rebindGlobalLearnEnvelope(
		sessionId: string | undefined,
		envelopeDigest: string,
		envelopeSummary: string,
	): LearnEnvelopeBinding | undefined {
		if (!sessionId || this.currentSessionId !== sessionId) {
			return undefined
		}
		if (!this.globalLearnEnabled || !this.boundLearnFromGlobal) {
			return undefined
		}
		if (typeof envelopeDigest !== "string" || envelopeDigest.length === 0) {
			return undefined
		}
		const existing = this.learnEnvelopeBinding
		if (
			existing !== undefined &&
			existing.sessionId === sessionId &&
			existing.envelopeDigest === envelopeDigest &&
			existing.generation === this.boundAuthorityGeneration
		) {
			return existing
		}
		// ACT-CLINEMM-ALM-02-C1 (W2, P0-B): applicability is now established
		// (a resolved envelope is bound). Promote the pending global Learn
		// selection to the effective all-learn override and advance the
		// generation so any authority captured under the ordinary policy
		// cannot be reused.
		this.current = LEARN_OVERRIDE
		this.bumpAuthorityGeneration()
		return this.bindLearnEnvelope(sessionId, envelopeDigest, envelopeSummary)
	}

	private bumpAuthorityGeneration(): void {
		this.boundAuthorityGeneration += 1
	}

	/**
	 * Returns the override currently active for `sessionId`, or "none" if the
	 * override is bound to a different (or no) session. This prevents a stale
	 * override from surviving into a new task that happens to reuse sessionId.
	 *
	 * CORRECTION01: if a pre-arm intent is set, it is consumed (read once,
	 * cleared) and returned for the requested sessionId — binding the
	 * override to the new task on first read.
	 */
	/**
	 * Read the override bound to `sessionId`. **Pure** — does not consume any
	 * pre-arm intent. Lifecycle transitions that allocate a new session id
	 * MUST call `consumePendingOverride(sessionId)` exactly once at the
	 * authoritative allocation point (not here, since `getOverride` is called
	 * on every approval request and we cannot tie lifecycle to queries).
	 *
	 * Returns "none" when:
	 *   - sessionId is undefined
	 *   - the bound override is for a different session (prevents stale-task leak)
	 *   - the store is entirely inactive
	 */
	getOverride(sessionId: string | undefined): SessionAutoApprovalOverride {
		if (!sessionId) {
			return "none"
		}
		if (this.currentSessionId !== sessionId) {
			return "none"
		}
		return this.current
	}

	/**
	 * Consume any pending pre-arm intent and bind it to `sessionId`.
	 *
	 * This is the ONLY method that consumes the arm. Called from the
	 * authoritative session-id-allocation site (SdkSessionLifecycle.startNewSession
	 * after `startResult.sessionId` becomes the active session id) and from
	 * the resume path (same id is reused, so this is a no-op when the arm is
	 * empty).
	 *
	 * Returns `true` if an arm was consumed (and the override was bound),
	 * `false` if no arm was set.
	 *
	 * `consumePendingOverride` MUST NOT be called twice for the same session
	 * id with an arm in between — by design the arm is one-shot. Calling it
	 * twice with no intervening arm is safe (returns false).
	 */
	consumePendingOverride(sessionId: string): boolean {
		const armed = this.armedOverride
		const globalLearn = this.globalLearnEnabled
		// ACT-CLINEMM-ALM-02 (W1): the persistent global Learn preference
		// resolves to the incumbent all-learn override for EVERY supported
		// task, with no per-task confirmation and no reliance on an ordinary
		// pre-arm. An independent one-shot ordinary ALL arm still follows its
		// own consumption rule (it is consumed here, exactly once) and is
		// remembered as the legitimate ordinary fallback for the moment the
		// operator disables the global preference.
		if (armed === "none" && !globalLearn) {
			return false
		}
		// ACT-CLINEMM-ALM-02-C1 (W2, P0-B): the persistent global Learn
		// preference binds the PREFERENCE to this session but must NOT project
		// ALL authority before the current route/envelope applicability is
		// established. The bound override therefore starts as the ordinary
		// underlying policy; `rebindGlobalLearnEnvelope` promotes it to
		// `all-learn` only once a resolved envelope is bound for this session.
		this.current = armed === "none" ? "none" : armed
		this.currentSessionId = sessionId
		this.armedOverride = "none"
		this.boundLearnFromGlobal = globalLearn
		this.ordinaryUnderlying = armed === "none" ? "none" : armed
		this.learnEnvelopeBinding = undefined
		this.learnEnvelopeProposal = undefined
		this.bumpAuthorityGeneration()
		Logger.log(`[SessionAutoApproval] pre-arm/global resolved → bound override=${this.current} to sessionId=${sessionId}`)
		return true
	}

	/**
	 * Activate, deactivate, or arm the session override.
	 *
	 * - `override === "all"` with a `sessionId`: binds the override to the
	 *   active session.
	 * - `override === "all"` without a `sessionId`: arms a one-shot intent
	 *   for the next task (no current binding change).
	 * - `override === "none"`: clears the bound override AND any armed
	 *   intent. (The UI toggle explicitly means "I don't want autonomy
	 *   right now" — that covers both the current task and any pending
	 *   next-task arm. clearTask/cancelTask, in contrast, only call
	 *   `clearActiveOverride()` so a pre-arm survives the cancellation of
	 *   the previous task.)
	 */
	setOverride(sessionId: string | undefined, override: SessionAutoApprovalOverride): void {
		if (override === "none") {
			// ACT-CLINEMM-ALM-02 (W1): while the persistent global Learn
			// preference owns the bound override, the ordinary "off" toggle
			// clears only the ordinary arm/fallback. Disabling the global
			// preference is the global control's job (setGlobalLearnPreference).
			if (this.globalLearnEnabled && this.boundLearnFromGlobal) {
				this.clearPendingArm()
				this.ordinaryUnderlying = "none"
				return
			}
			// UI toggle: explicit "off" clears both bound AND arm.
			// Distinct from clearSessionAutoApproval() which is the union of
			// the two clear-* methods below; calling the split methods keeps
			// each one's log path honest.
			this.clearActiveOverride()
			this.clearPendingArm()
			void sessionId // accepted for symmetry with setOverride(... , "all")
			return
		}
		// ACT-CLINEMM-ALM-01 (W1): learning consent is NEVER pre-armed.
		//
		// A pre-arm is an intent for a task that does not exist yet; the
		// operator has not seen the task, its owner, its admitted context or
		// its grants. Binding learning consent there would be inherited
		// consent. Selection is therefore only accepted against a live
		// session id, and this refusal is by construction (not by UI
		// convention) so a model-shaped or restore-shaped caller cannot
		// reach it either.
		if (isLearnConsentSelected(override) && !sessionId) {
			Logger.warn("[SessionAutoApproval] refusing to pre-arm learning consent; Learn must be selected on an active task")
			return
		}
		if (!sessionId) {
			// Pre-arm intent: consume exactly once when the next task
			// obtains its session id.
			this.armedOverride = "all"
			Logger.log("[SessionAutoApproval] pre-arm intent set (will bind to next session)")
			return
		}
		if (this.globalLearnEnabled && this.boundLearnFromGlobal && override === "all") {
			// ACT-CLINEMM-ALM-02 (W1): the persistent global Learn preference
			// takes deterministic precedence while it is ON; an explicit
			// ordinary ALL selection is remembered as the legitimate ordinary
			// fallback that disabling Learn restores.
			this.ordinaryUnderlying = "all"
			return
		}
		this.current = override
		this.currentSessionId = sessionId
		this.boundLearnFromGlobal = false
		this.ordinaryUnderlying = "none"
		this.bumpAuthorityGeneration()
		Logger.log(`[SessionAutoApproval] override=${override} bound to sessionId=${sessionId}`)
	}

	/**
	 * Destroy ONLY the bound override. Does NOT touch the pre-arm intent.
	 * Called from the task-clear choke-point (clearTask) and from cancelTask.
	 *
	 * Cancellation of the currently-running task should NOT erase a pre-arm
	 * intent that exists specifically for the not-yet-created next task — the
	 * user may have explicitly armed the next task before cancelling this one.
	 * Cancellation of the current task means "stop this one", not "abort my
	 * plans for the next one".
	 */
	clearActiveOverride(): void {
		const hadBind = this.current !== "none" || this.currentSessionId !== undefined
		if (hadBind) {
			this.bumpAuthorityGeneration()
			Logger.log(
				`[SessionAutoApproval] active override cleared (was=${this.current}, sessionId=${this.currentSessionId ?? "<none>"})`,
			)
		}
		this.current = "none"
		this.currentSessionId = undefined
	}

	/**
	 * Destroy ONLY the pre-arm intent. Does NOT touch the bound override.
	 * Called when the user explicitly disarms via the UI toggle without an
	 * active task (setOverride(undefined, "none") also calls this).
	 */
	clearPendingArm(): void {
		if (this.armedOverride !== "none") {
			Logger.log(`[SessionAutoApproval] pending arm cleared (was=${this.armedOverride})`)
		}
		this.armedOverride = "none"
	}

	/**
	 * Destroy the bound override AND the pre-arm intent. Legacy union of
	 * clearActiveOverride() + clearPendingArm(); kept for callers that want
	 * a full reset. The production lifecycle (clearTask/cancelTask) should
	 * prefer clearActiveOverride() to preserve a separately-armed next-task
	 * intent across the current task's cancellation.
	 */
	clearSessionAutoApproval(): void {
		this.clearActiveOverride()
		this.clearPendingArm()
	}

	/**
	 * Snapshot of the active override, for inclusion in getStateToPostToWebview().
	 * Returns bound sessionId (or undefined when inactive) plus the armed
	 * intent, so the UI can render "active for current task" / "armed for
	 * next task" without having to know the rule.
	 */
	snapshot(): {
		override: SessionAutoApprovalOverride
		sessionId: string | undefined
		armed: SessionAutoApprovalOverride
	} {
		return {
			override: this.current,
			sessionId: this.currentSessionId,
			armed: this.armedOverride,
		}
	}

	/**
	 * Whether a pre-arm intent is currently set. Convenience predicate for
	 * the UI / webview state mirror.
	 */
	isArmed(): boolean {
		return this.armedOverride !== "none"
	}

	/**
	 * ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
	 * Peek the armed override WITHOUT consuming it. `consumePendingOverride`
	 * remains the sole consumer (called from the session-id allocation site
	 * after `startResult.sessionId` becomes the active session id). This
	 * peek exists so the authoritative completion-authority derivation at
	 * `buildSessionConfig` time can read the pending intent before the
	 * session id is allocated — and BEFORE the consume happens, so the
	 * rely-by-construction guarantee is preserved.
	 *
	 * Returns "none" when no arm is set. Does NOT mutate state.
	 */
	peekArmed(): SessionAutoApprovalOverride {
		// ACT-CLINEMM-ALM-02-C1 (W2, P0-B): the persistent global Learn
		// preference is NOT an effective override before a task exists. No
		// route/envelope applicability can be established pre-task, so the
		// pre-arm peek reports only the incumbent one-shot ordinary arm
		// (`"none"` when nothing was armed). The preference itself stays
		// visible through `isGlobalLearnEnabled()`; Learn becomes effective
		// only after the per-session envelope is bound.
		return this.armedOverride
	}

	/**
	 * ACT-CLINEMM-ALM-01 (W1): mint the positive authority fact for a
	 * learning-consent decision, bound to the LIVE session incarnation and
	 * the current bound-authority write generation.
	 *
	 * A previously selected Learn flag is NOT an execution token: this token
	 * carries the generation it was minted under, and
	 * `isLearnConsentTokenValid` refuses it after ANY effective bound-authority
	 * write (disable, re-enable / ABA, task replacement, owner switch). The
	 * decision boundary captures the token BEFORE its awaits and revalidates
	 * AFTER them and again before receiving dispatch.
	 */
	getLearnConsentToken(sessionId: string | undefined): LearnConsentToken | undefined {
		if (!sessionId) {
			return undefined
		}
		if (this.currentSessionId !== sessionId) {
			return undefined
		}
		if (!isLearnConsentSelected(this.current)) {
			return undefined
		}
		return {
			sessionId,
			generation: this.boundAuthorityGeneration,
			mode: LEARN_OVERRIDE,
		}
	}

	/**
	 * ACT-CLINEMM-ALM-01 (W1): is a captured learning-consent token still the
	 * current authority? False on: no token, different/cleared session,
	 * selection revoked or replaced by plain ALL (Enforce), or any ABA
	 * disable/re-enable cycle (generation advanced).
	 */
	isLearnConsentTokenValid(token: LearnConsentToken | undefined): boolean {
		if (!token) {
			return false
		}
		return (
			this.currentSessionId === token.sessionId &&
			isLearnConsentSelected(this.current) &&
			this.boundAuthorityGeneration === token.generation
		)
	}

	/**
	 * ACT-CLINEMM-ALM-01-C1 (W2): bind the operator's Learn selection to the
	 * exact EFFECTIVE envelope identity that was disclosed to them.
	 *
	 * W1 consent alone authorizes nothing: an admission requires the consent
	 * token AND a binding to the exact currently-resolved envelope digest.
	 * Binding is accepted ONLY against the live session that already carries
	 * an explicit Learn selection, and it captures the current bound-authority
	 * generation — so any revocation, replacement or ABA cycle invalidates it
	 * (the generation advances on every bound-authority write).
	 */
	bindLearnEnvelope(
		sessionId: string | undefined,
		envelopeDigest: string,
		envelopeSummary: string,
	): LearnEnvelopeBinding | undefined {
		if (!sessionId || this.currentSessionId !== sessionId) {
			return undefined
		}
		if (!isLearnConsentSelected(this.current)) {
			return undefined
		}
		if (typeof envelopeDigest !== "string" || envelopeDigest.length === 0) {
			return undefined
		}
		const binding: LearnEnvelopeBinding = {
			sessionId,
			generation: this.boundAuthorityGeneration,
			envelopeDigest,
			envelopeSummary: typeof envelopeSummary === "string" ? envelopeSummary : "",
		}
		this.learnEnvelopeBinding = binding
		Logger.log(`[SessionAutoApproval] Learn envelope bound (digest=${envelopeDigest.slice(0, 12)}…)`)
		return binding
	}

	/**
	 * ACT-CLINEMM-ALM-01-C2 (W2): mint a HOST-ISSUED, NON-AUTHORIZING Learn
	 * consent proposal describing the exact effective envelope the operator is
	 * being shown. Proposing authorizes NOTHING: it neither selects Learn nor
	 * binds an envelope. It records the owner session and the bound-authority
	 * generation the preview was rendered under, so a later explicit
	 * confirmation can be checked against the live state.
	 */
	proposeLearnEnvelope(
		sessionId: string | undefined,
		envelopeDigest: string,
		envelopeSummary: string,
		proposalId: string,
	): LearnEnvelopeProposal | undefined {
		if (!sessionId || typeof proposalId !== "string" || proposalId.length === 0) {
			return undefined
		}
		if (typeof envelopeDigest !== "string" || envelopeDigest.length === 0) {
			return undefined
		}
		const proposal: LearnEnvelopeProposal = {
			proposalId,
			sessionId,
			generation: this.boundAuthorityGeneration,
			envelopeDigest,
			envelopeSummary: typeof envelopeSummary === "string" ? envelopeSummary : "",
		}
		this.learnEnvelopeProposal = proposal
		return proposal
	}

	/**
	 * The proposal the operator is looking at, or undefined. Returned ONLY
	 * while it is still the current one: same session, same bound-authority
	 * generation, not consumed. Anything else fails closed.
	 */
	getLearnEnvelopeProposal(sessionId: string | undefined, proposalId: string | undefined): LearnEnvelopeProposal | undefined {
		const proposal = this.learnEnvelopeProposal
		if (!proposal || !sessionId || !proposalId) {
			return undefined
		}
		if (proposal.proposalId !== proposalId) {
			return undefined
		}
		if (proposal.sessionId !== sessionId) {
			return undefined
		}
		if (proposal.generation !== this.boundAuthorityGeneration) {
			return undefined
		}
		return proposal
	}

	/** Consume a proposal. Returns false when it is not the current one. */
	consumeLearnEnvelopeProposal(proposalId: string | undefined): boolean {
		const proposal = this.learnEnvelopeProposal
		if (!proposal || !proposalId || proposal.proposalId !== proposalId) {
			return false
		}
		this.learnEnvelopeProposal = undefined
		return true
	}

	/** Invalidate any outstanding proposal (task replacement / cancel / ABA). */
	clearLearnEnvelopeProposal(): void {
		this.learnEnvelopeProposal = undefined
	}

	/**
	 * The binding currently in force for `sessionId`, or undefined. It is
	 * only returned while the same session still carries the explicit Learn
	 * selection at the same generation — a revoked / replaced / ABA state
	 * returns undefined (fail closed).
	 */
	getLearnEnvelopeBinding(sessionId: string | undefined): LearnEnvelopeBinding | undefined {
		const binding = this.learnEnvelopeBinding
		if (!binding || !sessionId) {
			return undefined
		}
		if (this.currentSessionId !== binding.sessionId || binding.sessionId !== sessionId) {
			return undefined
		}
		if (!isLearnConsentSelected(this.current)) {
			return undefined
		}
		if (binding.generation !== this.boundAuthorityGeneration) {
			return undefined
		}
		return binding
	}

	/**
	 * ACT-CLINEMM-ALM-01-C1 (W2): does the CURRENT binding authorize this
	 * exact expected envelope digest? False on: no binding, different
	 * session, revoked/replaced consent, advanced generation, or a different
	 * envelope (a capability/root/network/helper class change).
	 */
	isLearnEnvelopeBindingValid(binding: LearnEnvelopeBinding | undefined, expectedDigest: string): boolean {
		if (!binding || typeof expectedDigest !== "string" || expectedDigest.length === 0) {
			return false
		}
		if (binding.generation !== this.boundAuthorityGeneration) {
			return false
		}
		if (this.currentSessionId !== binding.sessionId) {
			return false
		}
		if (!isLearnConsentSelected(this.current)) {
			return false
		}
		return binding.envelopeDigest === expectedDigest
	}
}

/**
 * ACT-CLINEMM-ALM-01-C1 (W2): the operator's Learn selection bound to one
 * exact effective-envelope identity at one bound-authority generation.
 */
/**
 * ACT-CLINEMM-ALM-01-C2 (W2): a HOST-ISSUED Learn consent proposal. It is
 * what the operator is shown before deciding; it confers no authority.
 * It is valid only while the same session and the same bound-authority
 * generation are still current and it has not been consumed.
 */
export interface LearnEnvelopeProposal {
	readonly proposalId: string
	readonly sessionId: string
	readonly generation: number
	readonly envelopeDigest: string
	readonly envelopeSummary: string
}

export interface LearnEnvelopeBinding {
	readonly sessionId: string
	readonly generation: number
	readonly envelopeDigest: string
	readonly envelopeSummary: string
}

/**
 * ACT-CLINEMM-ALM-01 (W1): opaque proof of the operator's current
 * task-scoped learning consent at the generation it was observed. Possessing
 * one confers nothing by itself; the consuming decision boundary must
 * revalidate it and compose it with the independent execution envelope,
 * mandatory enforcement and evidence reservation.
 */
export interface LearnConsentToken {
	readonly sessionId: string
	readonly generation: number
	readonly mode: typeof LEARN_OVERRIDE
}
