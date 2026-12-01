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

/** Where an effective setting came from. */
export type ExecutionPolicySource = "environment" | "model_profile" | "model_configuration_default" | "disabled_default"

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

/** The identity an activation is resolved against. */
export interface ExecutionPolicyIdentity {
	/** The EFFECTIVE selected provider id (not a display name). */
	readonly providerId?: string | null
	/** The EFFECTIVE selected model id (not a display name). */
	readonly modelId?: string | null
	readonly profilePreference?: ExecutionPolicyProfilePreference | null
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
): ExecutionPolicySetting {
	if (environment !== undefined) return { enabled: environment, source: "environment" }
	if (profilePreference !== undefined) return { enabled: profilePreference, source: "model_profile" }
	if (modelDefault !== undefined) return { enabled: modelDefault, source: "model_configuration_default" }
	return { enabled: false, source: "disabled_default" }
}

/**
 * Resolve the EFFECTIVE execution policy for one activation.
 *
 * Total apart from reading the (read-only) environment. A malformed or unknown
 * identity resolves to the disabled fallback.
 */
export function resolveEffectiveExecutionPolicy(identity: ExecutionPolicyIdentity = {}): EffectiveExecutionPolicy {
	const providerId = normalizeIdentityPart(identity.providerId)
	const modelId = normalizeIdentityPart(identity.modelId)
	const modelDefault = findModelExecutionDefault(providerId, modelId)
	const profile = identity.profilePreference ?? null
	return {
		taskWorkLedger: resolveSetting(
			readTaskWorkLedgerEnvironmentOverride(),
			profile?.taskWorkLedger,
			modelDefault?.taskWorkLedger,
		),
		semanticAttestation: resolveSetting(
			readSemanticAttestationEnvironmentOverride(),
			profile?.semanticAttestation,
			modelDefault?.semanticAttestation,
		),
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
 * FIRST BINDING WINS. A later build for the same session (e.g. a resume with a
 * different model selected) must not silently replace the engineering authority of
 * an activation that already carries one: the divergence is reported by the caller
 * and the original policy is conserved.
 *
 * The map is in-memory only, bounded, and never persisted: the durable ledger
 * snapshot remains the authority for a restored session.
 */
const PENDING_POLICY_LIMIT = 128

const sessionPolicies = new Map<string, EffectiveExecutionPolicy>()

/** Bind the resolved policy to a session id. Returns the policy in force. */
export function bindSessionExecutionPolicy(sessionId: string, policy: EffectiveExecutionPolicy): EffectiveExecutionPolicy {
	const id = sessionId.trim()
	if (id.length === 0) return policy
	const existing = sessionPolicies.get(id)
	if (existing) {
		// Refresh insertion order so a live handoff can never be evicted while the
		// conserved value is what a later attachment will read.
		sessionPolicies.delete(id)
		sessionPolicies.set(id, existing)
		return existing
	}
	if (sessionPolicies.size >= PENDING_POLICY_LIMIT) {
		const oldest = sessionPolicies.keys().next()
		if (!oldest.done) sessionPolicies.delete(oldest.value)
	}
	sessionPolicies.set(id, policy)
	return policy
}

/**
 * The policy bound to a session, if any.
 *
 * Peek, not take: an attachment may legitimately run more than once for one
 * session (a disposed binding can be re-attached), and the policy is an immutable
 * decision — there is nothing to consume.
 */
export function peekSessionExecutionPolicy(sessionId: string | undefined): EffectiveExecutionPolicy | undefined {
	if (!sessionId) return undefined
	return sessionPolicies.get(sessionId.trim())
}

/** Drop a session's bound policy (teardown / tests). */
export function clearSessionExecutionPolicy(sessionId: string): void {
	sessionPolicies.delete(sessionId.trim())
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
