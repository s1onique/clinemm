/**
 * ACT-CLINEMM-AA-05-32-C3-EFFECTIVE-EXECUTION-CONTEXT-DI-AND-READINESS-BINDING-01.
 *
 * THE HOST-OWNED EXECUTION-CONTEXT BINDING PROVIDER.
 *
 * WHY IT EXISTS
 * -------------
 * The AA-05-24-C2 verification producer resolved its child-process environment
 * through an OPTIONAL callback inside a try/catch, so a THROWING or UNDEFINED
 * resolver collapsed to `undefined`, `execFile` then inherited the AMBIENT
 * environment, a DIFFERENT child started and the resulting observation was
 * still recorded against the DECLARED context. Readiness was also bound to
 * cosmetic labels only, so a receipt taken in one effective environment could
 * promote a label-identical different environment.
 *
 * This module is the smallest host-owned seam that closes both defects:
 *
 *   - ONE resolution per provider instance: the effective launch environment is
 *     resolved ONCE, copied into a FROZEN snapshot, and the SAME frozen value is
 *     what the authenticated launch consumes. There is no re-read and no
 *     mutation that could silently change the launch between binding and use.
 *   - EXPLICIT PROVENANCE: a deliberately selected default/ambient execution
 *     context (`default-ambient`) is distinguished from a configured-context
 *     resolution (`configured`) and from a resolution FAILURE (`unavailable`).
 *     A failure can never be reported as a usable snapshot.
 *   - NON-SENSITIVE BINDING: the snapshot's identity is an opaque host-owned
 *     token (`ee:<n>`) minted here. No environment value, PATH content,
 *     personal path or digest of secret-bearing data is ever disclosed.
 *
 * WHAT IT IS NOT
 * --------------
 * No probe, no subprocess, no filesystem read, no PATH mutation, no command
 * admission and no execution authority. It states WHICH effective environment
 * a launch will use and gives that statement an opaque identity; it never
 * certifies the executable's bytes and never establishes OS confinement.
 */

/** How the effective launch environment came to be. */
export type ExecutionEnvironmentProvenance = "configured" | "default-ambient"

/** A resolved, frozen effective launch environment. */
export interface ResolvedExecutionEnvironment {
	readonly kind: "resolved"
	readonly provenance: ExecutionEnvironmentProvenance
	/** The FROZEN snapshot. Consumed by the launch as-is; never re-resolved. */
	readonly env: NodeJS.ProcessEnv
	/** Opaque host-owned identity of this snapshot. No secret is disclosed. */
	readonly binding: string
}

/** An explicit resolution FAILURE. Never a usable environment. */
export interface UnavailableExecutionEnvironment {
	readonly kind: "unavailable"
	readonly reason: string
}

export type ExecutionEnvironmentResolution = ResolvedExecutionEnvironment | UnavailableExecutionEnvironment

/** The host-owned execution-context provider the producer consumes. */
export interface HostExecutionEnvironmentProvider {
	/** Resolve (once) the effective launch environment for this provider. */
	readonly resolve: () => ExecutionEnvironmentResolution
}

let nextBindingId = 0

/** Mint an opaque, non-sensitive identity for one frozen snapshot. */
function mintExecutionEnvironmentBinding(): string {
	nextBindingId += 1
	return `ee:${nextBindingId}`
}

/**
 * Copy the environment into a FROZEN snapshot.
 *
 * Only string values survive: a non-string entry is dropped rather than being
 * coerced, so the snapshot is exactly what the launch will receive. The copy is
 * frozen so no later mutation can change the effective launch after the binding
 * was minted.
 */
function freezeEnvironmentSnapshot(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
	const copy: Record<string, string> = {}
	for (const [key, value] of Object.entries(source)) {
		if (typeof value === "string") copy[key] = value
	}
	return Object.freeze(copy) as NodeJS.ProcessEnv
}

export interface HostExecutionEnvironmentProviderOptions {
	/** How this provider's environment is selected. */
	readonly provenance: ExecutionEnvironmentProvenance
	/**
	 * REQUIRED for `configured`: the host-owned configured-environment resolver.
	 * LEGACY static-snapshot semantics: the effective environment is resolved
	 * ONCE per provider instance and memoised. It is NOT freshness-aware — a
	 * host whose configured environment can change at run time (a toolchain the
	 * C2 resolver revalidates on every lookup) must use
	 * `observeConfiguredEnvironment` instead.
	 */
	readonly resolveConfiguredEnvironment?: () => NodeJS.ProcessEnv | undefined
	/**
	 * ACT-CLINEMM-TDI-01-C4: the FRESHNESS-AWARE configured observer.
	 *
	 * When supplied (for `configured`), the effective environment is
	 * re-observed from the CURRENT authoritative source on EVERY `resolve()`
	 * instead of being memoised forever. The observer returns the CURRENT
	 * authoritative identity it observed; the effective binding is keyed to
	 * that identity so:
	 *   - an UNCHANGED valid authoritative identity keeps a STABLE effective
	 *     binding (no gratuitous new identity per call);
	 *   - a CURRENT refusal returns explicit `unavailable` and invalidates any
	 *     previously valid effective binding (never replays a cached PATH);
	 *   - a NEW (or recovered) valid authoritative identity mints a NEW
	 *     effective binding, so an old receipt cannot be resurrected.
	 *
	 * It is a bounded observation seam ONLY: no probe, no subprocess, no
	 * filesystem read, no authority.
	 */
	readonly observeConfiguredEnvironment?: () => ConfiguredEnvironmentObservation
	/** The ambient source for `default-ambient`. Defaults to the host's own. */
	readonly ambientEnvironment?: NodeJS.ProcessEnv
}

/**
 * ACT-CLINEMM-TDI-01-C4: one observation of the CURRENT configured environment.
 *
 * `resolved` carries the CURRENT authoritative identity (opaque, host-owned)
 * the environment is derived from — NOT the environment content — so the
 * provider can key the effective binding to identity rather than mere PATH
 * equality or a config revision alone. `unavailable` carries a bounded,
 * non-sensitive reason token and never a usable environment.
 */
export type ConfiguredEnvironmentObservation =
	| {
			readonly kind: "resolved"
			/** Opaque, host-owned identity of the current authoritative source. */
			readonly authoritativeIdentity: string
			readonly env: NodeJS.ProcessEnv
	  }
	| { readonly kind: "unavailable"; readonly reason: string }

/**
 * Create the host-owned execution-context provider.
 *
 * The effective environment is resolved ONCE per provider instance and then
 * memoised, so the binding and the launch always describe the same snapshot.
 * A configured resolver that throws or returns `undefined` is an EXPLICIT
 * `unavailable` outcome — never a silent fallback to the ambient environment.
 */
export function createHostExecutionEnvironmentProvider(
	options: HostExecutionEnvironmentProviderOptions,
): HostExecutionEnvironmentProvider {
	// ACT-CLINEMM-TDI-01-C4: THE FRESHNESS-AWARE CONFIGURED ROUTE.
	//
	// A host whose configured environment is DERIVED from a source the C2
	// resolver revalidates on every lookup MUST re-observe it on every
	// `resolve()`. Memoising the first result forever would keep replaying a
	// stale PATH after the source refused (`P0-FRESH`).
	//
	// The effective binding is keyed to the CURRENT authoritative IDENTITY the
	// observer reports, so:
	//   - the SAME unchanged identity keeps a STABLE effective binding;
	//   - a CURRENT refusal invalidates any previously valid binding and returns
	//     explicit `unavailable` (never a cached PATH, never ambient);
	//   - a NEW identity (including recovery after unavailability) mints a NEW
	//     effective binding — even when the PATH string is identical — so an old
	//     receipt can never be reused.
	if (options.provenance === "configured" && typeof options.observeConfiguredEnvironment === "function") {
		const observe = options.observeConfiguredEnvironment
		let currentIdentity: string | undefined
		let currentMemorised: ResolvedExecutionEnvironment | undefined
		return {
			resolve: () => {
				let observation: ConfiguredEnvironmentObservation
				try {
					observation = observe()
				} catch {
					currentIdentity = undefined
					currentMemorised = undefined
					return { kind: "unavailable", reason: "configured_execution_environment_threw" }
				}
				if (observation === undefined || observation === null) {
					currentIdentity = undefined
					currentMemorised = undefined
					return { kind: "unavailable", reason: "configured_execution_environment_undefined" }
				}
				if (observation.kind !== "resolved") {
					// Invalidate any previously valid effective binding.
					currentIdentity = undefined
					currentMemorised = undefined
					return { kind: "unavailable", reason: observation.reason }
				}
				const identity = observation.authoritativeIdentity
				if (
					currentMemorised !== undefined &&
					currentIdentity === identity &&
					typeof identity === "string" &&
					identity.length > 0
				) {
					// UNCHANGED current identity → stable effective binding.
					return currentMemorised
				}
				// NEW (or first, or recovered) valid identity → NEW effective
				// binding keyed to identity (NOT to PATH equality).
				currentIdentity = identity
				currentMemorised = {
					kind: "resolved",
					provenance: "configured",
					env: freezeEnvironmentSnapshot(observation.env),
					binding: mintExecutionEnvironmentBinding(),
				}
				return currentMemorised
			},
		}
	}
	let memo: ExecutionEnvironmentResolution | undefined
	return {
		resolve: () => {
			if (memo !== undefined) return memo
			if (options.provenance === "configured") {
				let raw: NodeJS.ProcessEnv | undefined
				try {
					raw = options.resolveConfiguredEnvironment?.()
				} catch {
					memo = { kind: "unavailable", reason: "configured_execution_environment_threw" }
					return memo
				}
				if (raw === undefined || raw === null) {
					memo = { kind: "unavailable", reason: "configured_execution_environment_undefined" }
					return memo
				}
				memo = {
					kind: "resolved",
					provenance: "configured",
					env: freezeEnvironmentSnapshot(raw),
					binding: mintExecutionEnvironmentBinding(),
				}
				return memo
			}
			// The host DELIBERATELY declares its own process environment as the
			// effective launch environment. This is an explicit mode, not a
			// fallback for an unresolved configured context.
			memo = {
				kind: "resolved",
				provenance: "default-ambient",
				env: freezeEnvironmentSnapshot(options.ambientEnvironment ?? process.env),
				binding: mintExecutionEnvironmentBinding(),
			}
			return memo
		},
	}
}
