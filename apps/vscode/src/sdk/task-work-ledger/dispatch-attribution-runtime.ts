/**
 * ACT-CLINEMM-TDP-03-C3 — the PRODUCTION ADAPTER for the frozen dispatch
 * attribution core (`./dispatch-attribution`).
 *
 * WHAT THIS IS
 * ------------
 * The C2 accounting core is a bounded, pure observation store. It is only
 * useful if a REAL production seam feeds it. This module is that seam adapter
 * and NOTHING ELSE:
 *
 *   - the DISPATCH boundary is the SDK runtime's own
 *     `modelBehaviorTraceSink.onProviderRequestSubmitted` observation, emitted
 *     immediately before `config.model.stream(request)` (the real provider
 *     submission boundary);
 *   - the SCOPE and the FROZEN COMMITTED CUT (task identity, activation epoch,
 *     committed ledger revision, committed owner) are resolved SYNCHRONOUSLY
 *     from the bound host/coordinator through a REGISTERED resolver — the
 *     session host owns that authority and registers it here;
 *   - the STORE lifetime is the incumbent session-binding lifecycle: one store
 *     per `(sessionId, taskId, observationEpoch)` scope, released on binding
 *     disposal. A new activation has a new epoch, so an old scope's receipts
 *     can never be admitted into a new binding (they are `foreign_scope`).
 *
 * WHAT THIS IS NOT
 * ----------------
 * No prompt, no model text, no path, no header, no provider payload and no
 * credential is read, retained or emitted here. No scheduling, admission,
 * routing, accounting or persistence authority is created. Every observed
 * value is detached and validated by the core; an absent identity is ABSENT —
 * never a fallback literal. Every entry point is EXCEPTION-ISOLATED: a
 * throwing observer can never change a provider dispatch, a call count, a
 * scheduling order, a persistence outcome or any authority decision.
 */

import {
	DISPATCH_ATTRIBUTION_DEFAULT_INVOCATIONS,
	type DispatchAttributionExportResult,
	type DispatchAttributionProjection,
	type DispatchAttributionRecord,
	type DispatchAttributionScope,
	DispatchAttributionStore,
	type DispatchAttributionStoreOptions,
	exportDispatchAttributionEvidence,
	type LogicalInvocationKey,
	type ReceiptAdmission,
	type UsageReceipt,
	validateLogicalInvocationKey,
} from "./dispatch-attribution"

/**
 * The host-resolved authority for ONE session, read at the dispatch instant.
 *
 * `bindingReadable: false` means the binding could not be read and the
 * dispatch is UNATTRIBUTED (never a positive ownerless fact).
 * `activeItemId: null` with `bindingReadable: true` means the host positively
 * established there was NO committed owner.
 */
export interface DispatchAttributionBindingResolution {
	readonly taskId: string
	readonly observationEpoch: number
	/** The committed ledger revision observed synchronously at the boundary. */
	readonly committedLedgerRevision: number | null
	readonly activeItemId: string | null
	readonly bindingReadable: boolean
}

/** The session host's authority: resolve the live binding for a session. */
export type DispatchAttributionBindingResolver = (sessionId: string) => DispatchAttributionBindingResolution | null

/**
 * The bounded structural observation the SDK runtime emits at the provider
 * submission boundary. Only the runtime's OWN identities are carried.
 */
export interface ProviderSubmissionObservation {
	readonly sessionId?: string
	readonly runId?: string
	readonly iteration?: number
	readonly preparationRequestId?: string
	readonly modelRequestId?: string
}

/** The monotonic endpoint state of one logical dispatch, when observed. */
export type DispatchEndpointState = "observed" | "missing"

/** Structural timing for ONE logical invocation. */
export interface LogicalDispatchTiming {
	readonly scope: DispatchAttributionScope
	readonly dispatchedAtMonotonicMs: number | null
	readonly endpointAtMonotonicMs: number | null
	readonly endpointState: DispatchEndpointState
	/** Physical attempt identities observed for this logical invocation. */
	readonly attemptCount: number
}

let bindingResolver: DispatchAttributionBindingResolver | undefined
let monotonicClock: (() => number) | undefined

/** Register the session host's authoritative binding resolver. */
export function setDispatchAttributionBindingResolver(resolver: DispatchAttributionBindingResolver | undefined): void {
	bindingResolver = resolver
}

/**
 * Register the incumbent monotonic clock. Production leaves this unset and
 * the platform monotonic source (`performance.now`) is used; tests inject a
 * controlled clock.
 */
export function setDispatchAttributionMonotonicClock(clock: (() => number) | undefined): void {
	monotonicClock = clock
}

function readMonotonicMs(): number | null {
	try {
		const source = monotonicClock ?? (() => performance.now())
		const value = source()
		return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : null
	} catch {
		// A missing clock is an ABSENT measurement, never zero.
		return null
	}
}

interface SessionDispatchState {
	readonly scope: DispatchAttributionScope
	readonly store: DispatchAttributionStore
	readonly dispatchedAt: Map<string, number>
	readonly endpoints: Map<string, number>
	readonly attempts: Map<string, Set<string>>
}

const sessionStates = new Map<string, SessionDispatchState>()

function scopeStoreKey(scope: DispatchAttributionScope): string {
	return `${scope.sessionId}\u0000${scope.taskId}\u0000${scope.observationEpoch}`
}

function stateFor(scope: DispatchAttributionScope, options?: DispatchAttributionStoreOptions): SessionDispatchState {
	const key = scopeStoreKey(scope)
	const existing = sessionStates.get(key)
	if (existing) return existing
	const state: SessionDispatchState = {
		scope,
		store: new DispatchAttributionStore(scope, options ?? { capacityInvocations: DISPATCH_ATTRIBUTION_DEFAULT_INVOCATIONS }),
		dispatchedAt: new Map(),
		endpoints: new Map(),
		attempts: new Map(),
	}
	sessionStates.set(key, state)
	return state
}

function statesForSession(sessionId: string): SessionDispatchState[] {
	const matches: SessionDispatchState[] = []
	for (const state of sessionStates.values()) {
		if (state.scope.sessionId === sessionId) matches.push(state)
	}
	return matches
}

/**
 * The LIVE binding resolution for a session, or `null` when no authority is
 * available. `null` means the scope cannot be established and NO certified
 * dispatch can be fabricated from an unknown scope.
 */
function resolveBinding(sessionId: string): DispatchAttributionBindingResolution | null {
	if (typeof sessionId !== "string" || sessionId.length === 0) return null
	const resolver = bindingResolver
	if (!resolver) return null
	const resolved = resolver(sessionId)
	if (!resolved || typeof resolved !== "object") return null
	return resolved
}

/**
 * Build the authoritative logical invocation key from the runtime's OWN
 * identities and the host-resolved scope.
 *
 * EVERY component must be present and valid: a missing run id, iteration or
 * preparation identity is NOT filled with a fallback literal — it yields
 * `null`, so an unidentifiable dispatch is never certified.
 */
function keyFromObservation(
	observation: ProviderSubmissionObservation,
	scope: DispatchAttributionScope,
): LogicalInvocationKey | null {
	if (typeof observation.runId !== "string" || observation.runId.length === 0) return null
	if (typeof observation.iteration !== "number") return null
	if (typeof observation.preparationRequestId !== "string" || observation.preparationRequestId.length === 0) {
		return null
	}
	return validateLogicalInvocationKey({
		sessionId: scope.sessionId,
		taskId: scope.taskId,
		observationEpoch: scope.observationEpoch,
		runId: observation.runId,
		iteration: observation.iteration,
		preparationRequestId: observation.preparationRequestId,
	})
}

/**
 * Observe ONE actual provider submission at the production boundary and freeze
 * its dispatch attribution.
 *
 * The committed owner/revision is read SYNCHRONOUSLY here, at the dispatch
 * instant: a later selection, retry, fallback, cancellation, delayed result or
 * disposal can never relabel the frozen record.
 *
 * Returns the frozen record, or `null` when the dispatch could not be
 * certified (no binding authority, an unidentifiable identity, or a duplicate
 * capture). EXCEPTION-ISOLATED.
 */
export function observeDispatchFromProviderSubmission(
	observation: ProviderSubmissionObservation,
): DispatchAttributionRecord | null {
	try {
		const sessionId = observation?.sessionId
		if (typeof sessionId !== "string" || sessionId.length === 0) return null
		const binding = resolveBinding(sessionId)
		if (!binding) return null
		if (typeof binding.observationEpoch !== "number") return null
		const scope: DispatchAttributionScope = {
			sessionId,
			taskId: binding.taskId,
			observationEpoch: binding.observationEpoch,
		}
		const key = keyFromObservation(observation, scope)
		if (!key) return null
		const state = stateFor(scope)
		const boundAtMonotonicMs = readMonotonicMs()
		const record = state.store.captureDispatch({
			key,
			committedLedgerRevision: typeof binding.committedLedgerRevision === "number" ? binding.committedLedgerRevision : null,
			activeItemId: binding.activeItemId,
			bindingReadable: binding.bindingReadable,
			boundAtMonotonicMs,
		})
		if (!record) return null
		const canonical = JSON.stringify([
			key.sessionId,
			key.taskId,
			key.observationEpoch,
			key.runId,
			key.iteration,
			key.preparationRequestId,
		])
		if (boundAtMonotonicMs !== null) state.dispatchedAt.set(canonical, boundAtMonotonicMs)
		if (typeof observation.modelRequestId === "string" && observation.modelRequestId.length > 0) {
			const set = state.attempts.get(canonical) ?? new Set<string>()
			set.add(observation.modelRequestId)
			state.attempts.set(canonical, set)
		}
		return record
	} catch {
		// Observation can never affect execution.
		return null
	}
}

/**
 * Observe the ACTUAL endpoint of a provider round trip (the runtime's
 * completion observation). The logical span stays separate from task wall
 * time; a missing or cancelled endpoint stays MISSING (never zero).
 */
export function observeProviderRequestEndpoint(observation: ProviderSubmissionObservation): boolean {
	try {
		const sessionId = observation?.sessionId
		if (typeof sessionId !== "string" || sessionId.length === 0) return false
		const binding = resolveBinding(sessionId)
		if (!binding || typeof binding.observationEpoch !== "number") return false
		const scope: DispatchAttributionScope = {
			sessionId,
			taskId: binding.taskId,
			observationEpoch: binding.observationEpoch,
		}
		const key = keyFromObservation(observation, scope)
		if (!key) return false
		const state = sessionStates.get(scopeStoreKey(scope))
		if (!state) return false
		const canonical = JSON.stringify([
			key.sessionId,
			key.taskId,
			key.observationEpoch,
			key.runId,
			key.iteration,
			key.preparationRequestId,
		])
		if (!state.dispatchedAt.has(canonical)) return false
		const endpoint = readMonotonicMs()
		if (endpoint === null) return false
		if (!state.endpoints.has(canonical)) state.endpoints.set(canonical, endpoint)
		return true
	} catch {
		return false
	}
}

/**
 * Admit ONE source-shaped usage receipt against the ORIGINAL frozen dispatch.
 *
 * The receipt must carry the AUTHORITATIVE logical invocation key and scope:
 * association is by identity only — never by the current owner at completion,
 * never by the nearest timestamp. The core decides duplicate / conflict /
 * ordering / finality / malformed-basis semantics; this adapter adds nothing
 * to them.
 */
export function admitUsageReceiptForDispatch(receipt: UsageReceipt): ReceiptAdmission | null {
	try {
		const key = validateLogicalInvocationKey(receipt?.key)
		if (!key) return null
		const state = sessionStates.get(scopeStoreKey(key))
		if (!state) return null
		return state.store.admitReceipt(receipt)
	} catch {
		return null
	}
}

/** The retained projection for a session's active scope, or `null`. */
export function dispatchAttributionProjectionForSession(sessionId: string): DispatchAttributionProjection | null {
	try {
		const states = statesForSession(sessionId)
		if (states.length === 0) return null
		// The NEWEST epoch is the current activation; a retained older epoch
		// stays addressable by its own scope.
		const current = states.reduce((a, b) => (b.scope.observationEpoch > a.scope.observationEpoch ? b : a))
		return current.store.project()
	} catch {
		return null
	}
}

/** Structural timing for the retained invocations of a session's current scope. */
export function dispatchAttributionTimingForSession(sessionId: string): readonly LogicalDispatchTiming[] {
	try {
		const states = statesForSession(sessionId)
		if (states.length === 0) return []
		const current = states.reduce((a, b) => (b.scope.observationEpoch > a.scope.observationEpoch ? b : a))
		const projection = current.store.project()
		const timings: LogicalDispatchTiming[] = []
		for (const view of projection.invocations) {
			const key = view.record.key
			const canonical = JSON.stringify([
				key.sessionId,
				key.taskId,
				key.observationEpoch,
				key.runId,
				key.iteration,
				key.preparationRequestId,
			])
			const dispatchedAtMonotonicMs = current.dispatchedAt.get(canonical) ?? null
			const endpointAtMonotonicMs = current.endpoints.get(canonical) ?? null
			timings.push(
				Object.freeze({
					scope: current.scope,
					dispatchedAtMonotonicMs,
					endpointAtMonotonicMs,
					endpointState: endpointAtMonotonicMs === null ? ("missing" as const) : ("observed" as const),
					attemptCount: current.attempts.get(canonical)?.size ?? 0,
				}),
			)
		}
		return timings
	} catch {
		return []
	}
}

/**
 * Serialize the session's retained dispatch attribution evidence under an
 * EXACT complete UTF-8 byte budget (the core owns the allowlist, the
 * deterministic degradation and the outer unavailable form).
 */
export function exportDispatchAttributionEvidenceForSession(
	sessionId: string,
	maxBytes: number,
): DispatchAttributionExportResult | null {
	try {
		const projection = dispatchAttributionProjectionForSession(sessionId)
		if (!projection) return null
		return exportDispatchAttributionEvidence(projection, maxBytes)
	} catch {
		return null
	}
}

/**
 * Release the stores owned by a session at the incumbent binding-disposal
 * boundary. A NEW activation has a NEW epoch and therefore a NEW store.
 */
export function releaseDispatchAttributionForSession(sessionId: string): void {
	try {
		for (const state of statesForSession(sessionId)) {
			sessionStates.delete(scopeStoreKey(state.scope))
		}
	} catch {
		// Disposal can never fail.
	}
}

/**
 * The PRODUCTION observation sink composed into the incumbent
 * `modelBehaviorTraceSink`.
 *
 * It observes the runtime's OWN provider submission and completion
 * boundaries. It is authority-free and failure-isolated: every method
 * swallows its own failure so a throwing observer can never change a
 * provider dispatch, a call count, a scheduling order or any authority
 * decision.
 */
export const TDP03_DISPATCH_ATTRIBUTION_SINK = Object.freeze({
	onProviderRequestSubmitted(observation: ProviderSubmissionObservation): void {
		try {
			observeDispatchFromProviderSubmission(observation)
		} catch {
			// Observation can never affect execution.
		}
	},
	onProviderRequestCompleted(observation: ProviderSubmissionObservation): void {
		try {
			observeProviderRequestEndpoint(observation)
		} catch {
			// Observation can never affect execution.
		}
	},
})
