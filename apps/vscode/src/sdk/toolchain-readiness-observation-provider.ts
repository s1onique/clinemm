/**
 * ACT-CLINEMM-AA-05-24-C1-DOGFOOD-TRUSTED-OBSERVATION-PROVIDER-01.
 *
 * THE HOST-OWNED TRUSTED TOOLCHAIN OBSERVATION PROVIDER.
 *
 * WHY IT EXISTS
 * -------------
 * AA-05-24 delivered the CONTEXT-BOUND readiness consumer
 * (`deriveContextBoundToolchainReadiness`) and the consumer hook
 * (`VscodeRunCommandsToolOptions.getToolchainReadinessObservations`), but the
 * ordinary runtime construction path (`createVscodeExtraTools`) never supplied
 * that hook. So the qualified diagnostic reported `UNKNOWN` for every required
 * tool in every ordinary dogfood session, forever.
 *
 * This module is the smallest HOST-OWNED provider that closes that gap:
 *
 *   - the observation OBJECTS are minted here and nowhere else, so the
 *     `source: "TRUSTED_HOST_OBSERVATION"` classification is a property of HOST
 *     PRODUCTION, not a string a caller can type (C1);
 *   - every observation is bound to the incumbent AA-05-24 execution context
 *     (environment, package/workdir identity, trusted configuration revision)
 *     and to the host's freshness budget, and the provider re-evaluates both at
 *     read time (C2);
 *   - revocation, owner replacement, context invalidation, configuration change
 *     and disposal invalidate earlier observations, so a stale one is never
 *     reused (C3);
 *   - an absent, unavailable or throwing producer yields NO observation and
 *     therefore an honest `UNKNOWN` with one operator next step (C4).
 *
 * WHAT IT IS NOT
 * --------------
 * A STATUS facility only. No probe, no subprocess, no filesystem read, no PATH
 * inspection, no network request, no installation and no execution authority.
 * It carries no permission-bearing field and the incumbent consumer
 * (`deriveContextBoundToolchainReadiness`) is UNCHANGED: this module reuses the
 * incumbent observation shape and validation rather than introducing a second
 * authority or a parallel vocabulary.
 */

import {
	TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	type ToolchainExecutionContext,
	type TrustedToolchainObservation,
} from "./toolchain-readiness-diagnostic"

/** The ONLY accepted origin label. Minted here, never accepted from input. */
const TRUSTED_HOST_OBSERVATION_SOURCE = "TRUSTED_HOST_OBSERVATION" as const

/**
 * Provenance capability (C1).
 *
 * The `source` field is a STRING, and any object can carry a string. So the
 * provider keeps an in-process record of the observations IT minted: an object
 * that merely LOOKS like a trusted observation is never emitted by
 * `getObservations()`, because it is not in this set.
 */
const HOST_MINTED_OBSERVATIONS = new WeakSet<object>()

/** The host's own observation input. NOT the accepted observation shape. */
export interface HostToolchainObservationInput {
	/** The tool the host observed (e.g. `bun`). */
	readonly tool: string
	/** What the host actually observed about that tool in that environment. */
	readonly observed: "AVAILABLE" | "UNAVAILABLE"
	/** Execution environment identity the observation was made in. */
	readonly environment: string
	/** Package / working-directory identity the observation was made for. */
	readonly packageIdentity: string
	/**
	 * ACT-CLINEMM-AA-05-32-C3: the opaque host-owned identity of the EFFECTIVE
	 * launch environment the observation was taken in (from
	 * `execution-context-binding`). Carried into the recorded observation's
	 * context so the consumer compares the effective binding, not labels alone.
	 * Absent for a legacy label-only observation.
	 */
	readonly effectiveBinding?: string
	/**
	 * Host observation instant (epoch ms). Optional: the host's own clock is
	 * used when omitted. A caller-supplied instant in the future, or older than
	 * the freshness budget, is REJECTED — it cannot be promoted to evidence.
	 */
	readonly observedAt?: number
}

/** The bounded, host-owned provider the ordinary runtime path consumes. */
export interface HostToolchainReadinessObservationProvider {
	/**
	 * The consumer hook (`getToolchainReadinessObservations`).
	 *
	 * Returns ONLY observations this provider minted, that belong to the CURRENT
	 * owner and the CURRENT trusted configuration revision, and that are within
	 * the freshness budget. Absent, revoked, disposed, obsolete or expired
	 * evidence simply is not returned. NEVER throws.
	 */
	readonly getObservations: () => readonly unknown[] | undefined
	/**
	 * The trusted-host observation intake (the ONLY write path).
	 *
	 * Reachable only through the host-owned provider object; the model has no
	 * surface that yields one and no tool argument carries it. Returns `true`
	 * only when the observation was accepted and recorded.
	 */
	readonly recordHostObservation: (input: HostToolchainObservationInput) => boolean
	/** Revoke the observations owned by `ownerId` (C3). */
	readonly revokeOwner: (targetOwnerId: string) => number
	/** Adopt a new owner; earlier-owner observations become unusable (C3). */
	readonly replaceOwner: (nextOwnerId: string) => void
	/** Invalidate observations bound to the named context (C3). */
	readonly invalidateContext: (environment?: string, packageIdentity?: string) => number
	/** True when the provider can no longer emit an observation (C3). */
	readonly isDisposed: () => boolean
	/** Dispose: thereafter `getObservations()` yields nothing and records fail. */
	readonly dispose: () => void
}

/** Provider construction input — all host-owned values. */
export interface HostToolchainReadinessObservationProviderOptions {
	/**
	 * The host owner identity that owns the recorded observations (a session,
	 * task or window identity). Observations never cross an owner boundary.
	 */
	readonly ownerId: string
	/**
	 * The TRUSTED configuration revision currently in force. Read AT CALL TIME
	 * so a configuration change invalidates earlier observations instead of
	 * silently reusing them (C3).
	 */
	readonly resolveConfigurationRevision: () => string
	/** Host clock. Injectable for deterministic qualification; defaults to `Date.now`. */
	readonly now?: () => number
	/** Freshness budget. Defaults to the incumbent AA-05-24 budget. */
	readonly maxObservationAgeMs?: number
}

interface RecordedObservation {
	readonly observation: TrustedToolchainObservation
	readonly ownerId: string
}

function isNonEmptyLabel(value: unknown): value is string {
	return typeof value === "string" && value.trim().length > 0
}

/**
 * Create the host-owned trusted toolchain observation provider.
 *
 * Ordinary runtime construction calls this once per host initialization and
 * supplies the returned `getObservations` hook to the existing AA-05-24
 * consumer. With no recorded host observation the hook yields `[]`, so the
 * incumbent consumer reports a truthful `UNKNOWN` with one actionable operator
 * next step — exactly the honest state of an unconfigured toolchain.
 */
export function createHostToolchainReadinessObservationProvider(
	options: HostToolchainReadinessObservationProviderOptions,
): HostToolchainReadinessObservationProvider {
	const now = options.now ?? (() => Date.now())
	const maxObservationAgeMs = options.maxObservationAgeMs ?? TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS
	let ownerId = isNonEmptyLabel(options.ownerId) ? options.ownerId : ""
	let disposed = false
	let recorded: RecordedObservation[] = []

	function currentConfigurationRevision(): string {
		try {
			const revision = options.resolveConfigurationRevision()
			return isNonEmptyLabel(revision) ? revision : ""
		} catch {
			// A host that cannot state its configuration revision cannot state
			// which revision an observation belongs to: fail closed (C3).
			return ""
		}
	}

	function isUsable(entry: RecordedObservation, at: number): boolean {
		if (disposed) return false
		// Owner binding: an observation never crosses an owner boundary.
		if (ownerId.length === 0 || entry.ownerId !== ownerId) return false
		// Trusted configuration revision: a change invalidates the evidence.
		const revision = currentConfigurationRevision()
		if (revision.length === 0) return false
		if (entry.observation.context.configurationRevision !== revision) return false
		// Freshness: neither future nor stale evidence is usable.
		const age = at - entry.observation.observedAt
		if (!Number.isFinite(age) || age < 0 || age > maxObservationAgeMs) return false
		return HOST_MINTED_OBSERVATIONS.has(entry.observation)
	}

	const provider: HostToolchainReadinessObservationProvider = {
		getObservations: () => {
			if (disposed) return undefined
			let at: number
			try {
				at = now()
			} catch {
				return undefined
			}
			if (!Number.isFinite(at)) return undefined
			const usable = recorded.filter((entry) => isUsable(entry, at)).map((entry) => entry.observation)
			// Defensive: drop the retained copies of unusable entries so an
			// obsolete observation cannot be revived by a later clock or owner.
			if (usable.length !== recorded.length) {
				recorded = recorded.filter((entry) => isUsable(entry, at))
			}
			return usable
		},
		recordHostObservation: (input) => {
			if (disposed) return false
			if (typeof input !== "object" || input === null) return false
			if (!isNonEmptyLabel(input.tool)) return false
			if (input.observed !== "AVAILABLE" && input.observed !== "UNAVAILABLE") return false
			if (!isNonEmptyLabel(input.environment) || !isNonEmptyLabel(input.packageIdentity)) return false
			const revision = currentConfigurationRevision()
			if (revision.length === 0 || ownerId.length === 0) return false
			let at: number
			try {
				at = now()
			} catch {
				return false
			}
			if (!Number.isFinite(at)) return false
			const observedAt = input.observedAt === undefined ? at : input.observedAt
			if (typeof observedAt !== "number" || !Number.isFinite(observedAt)) return false
			// An observation from the FUTURE or beyond the freshness budget can
			// never support a positive classification: refuse it at intake.
			const age = at - observedAt
			if (age < 0 || age > maxObservationAgeMs) return false
			const effectiveBinding =
				typeof input.effectiveBinding === "string" && input.effectiveBinding.trim().length > 0
					? input.effectiveBinding
					: undefined
			const context: ToolchainExecutionContext =
				effectiveBinding === undefined
					? {
							environment: input.environment,
							packageIdentity: input.packageIdentity,
							configurationRevision: revision,
						}
					: {
							environment: input.environment,
							packageIdentity: input.packageIdentity,
							configurationRevision: revision,
							effectiveBinding,
						}
			const observation: TrustedToolchainObservation = Object.freeze({
				tool: input.tool,
				observed: input.observed,
				context: Object.freeze(context),
				observedAt,
				source: TRUSTED_HOST_OBSERVATION_SOURCE,
			})
			HOST_MINTED_OBSERVATIONS.add(observation)
			// A later observation of the SAME tool in the SAME context supersedes
			// the earlier one, so no contradictory pair is ever offered.
			//
			// ACT-CLINEMM-AA-05-32-C3-C2 (W1 R04 RED): the EFFECTIVE binding is
			// part of "the same context". Two effective environments that only
			// share cosmetic labels are DIFFERENT contexts (W1 measured a
			// different-binding observation displacing a still-eligible one, so
			// readiness for the displaced context collapsed to UNKNOWN). A
			// different binding is now retained beside the other; same-context
			// supersession (identical binding) is conserved exactly.
			recorded = recorded.filter(
				(entry) =>
					!(
						entry.observation.tool === observation.tool &&
						entry.observation.context.environment === context.environment &&
						entry.observation.context.packageIdentity === context.packageIdentity &&
						entry.observation.context.configurationRevision === context.configurationRevision &&
						(entry.observation.context.effectiveBinding ?? "") === (context.effectiveBinding ?? "")
					),
			)
			recorded.push(Object.freeze({ observation, ownerId }))
			return true
		},
		revokeOwner: (targetOwnerId) => {
			const before = recorded.length
			recorded = recorded.filter((entry) => entry.ownerId !== targetOwnerId)
			if (ownerId === targetOwnerId) {
				// Revoking the CURRENT owner removes the provider's ability to
				// present any earlier observation; it does not re-own them.
				ownerId = ""
			}
			return before - recorded.length
		},
		replaceOwner: (nextOwnerId) => {
			// Observations recorded under an earlier owner are no longer
			// reachable: `isUsable` rejects them by owner binding (C3).
			ownerId = isNonEmptyLabel(nextOwnerId) ? nextOwnerId : ""
		},
		invalidateContext: (environment, packageIdentity) => {
			const before = recorded.length
			recorded = recorded.filter((entry) => {
				if (environment === undefined) return false
				if (entry.observation.context.environment !== environment) return true
				if (packageIdentity === undefined) return false
				return entry.observation.context.packageIdentity !== packageIdentity
			})
			return before - recorded.length
		},
		isDisposed: () => disposed,
		dispose: () => {
			disposed = true
			recorded = []
			ownerId = ""
		},
	}

	return provider
}

/**
 * Is this object one the host provider actually minted (C1)?
 *
 * The incumbent consumer's shape validation is unchanged; this additional
 * in-process provenance predicate lets a host-side caller distinguish a minted
 * observation from a look-alike object without inventing a parallel vocabulary.
 */
export function isHostMintedToolchainObservation(value: unknown): boolean {
	return typeof value === "object" && value !== null && HOST_MINTED_OBSERVATIONS.has(value)
}
