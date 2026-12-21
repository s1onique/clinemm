/**
 * ACT-CLINEMM-TDP-03-C4 — the PRODUCTION ADAPTER for the frozen dispatch
 * attribution core (`./dispatch-attribution`), extended to admit an
 * IDENTITY-BOUND USAGE RECEIPT from the runtime's own provider-completion
 * observation.
 *
 * WHAT IS REAL
 * ------------
 *   - the DISPATCH boundary is the SDK runtime's own
 *     `modelBehaviorTraceSink.onProviderRequestSubmitted` observation, emitted
 *     immediately before `config.model.stream(request)`;
 *   - the USAGE occurrence is the runtime's own
 *     `modelBehaviorTraceSink.onProviderRequestCompleted` observation, which
 *     carries the runtime's identity (`preparationRequestId` logical,
 *     `modelRequestId` physical attempt) TOGETHER WITH the provider-reported
 *     usage delta (`usageAvailable`, `inputTokens`, `outputTokens`,
 *     `cacheReadTokens`, `cacheWriteTokens`) in its payload;
 *   - the SCOPE and FROZEN COMMITTED CUT are resolved synchronously at dispatch
 *     and NEVER re-resolved for a delayed completion/receipt. A delayed event
 *     is correlated to its ORIGINAL retained dispatch by identity only.
 *
 * SOURCE SEMANTICS (W0 finding, unchanged by this adapter)
 *   - `inputTokens` is the COMPLETE prompt; `cacheReadTokens` is an INCLUSIVE
 *     subset of it. The cache category is therefore NEVER added to the total.
 *     `cacheBasis: "inclusive"`.
 *   - the completion observation is PER PHYSICAL ATTEMPT: `streamPreparedRequest`
 *     mints a fresh `modelRequestId` per attempt while `preparationRequestId` is
 *     stable across retries. Usage is therefore retained on the ATTEMPT basis.
 *     Attempt usage is NEVER summed into a logical total.
 *   - `usageAvailable: false` means the provider did not report usage: NO
 *     receipt is admitted and usage stays UNKNOWN (never a known zero).
 *
 * WHAT THIS IS NOT
 * ----------------
 * No prompt/model text/path/header/raw provider payload/credential is read,
 * retained or emitted. No scheduling, admission, routing, accounting or
 * persistence authority is created. Every entry point is EXCEPTION-ISOLATED.
 */

import { type FinalClientRepresentation, observeSubmittedRequestLineage } from "@cline/core"
import {
	DISPATCH_ATTRIBUTION_DEFAULT_INVOCATIONS,
	DISPATCH_ATTRIBUTION_MAX_ATTEMPTS_PER_INVOCATION,
	type DispatchAttributionExportResult,
	type DispatchAttributionProjection,
	type DispatchAttributionRecord,
	type DispatchAttributionScope,
	DispatchAttributionStore,
	type DispatchAttributionStoreOptions,
	exportDispatchAttributionEvidence,
	knownMetric,
	type LogicalInvocationKey,
	type ReceiptAdmission,
	UNKNOWN_METRIC,
	type UsageReceipt,
	validateDispatchScope,
	validateLogicalInvocationKey,
} from "./dispatch-attribution"

/** The host-resolved authority for ONE session, read at the dispatch instant. */
export interface DispatchAttributionBindingResolution {
	readonly taskId: string
	readonly observationEpoch: number
	readonly committedLedgerRevision: number | null
	readonly activeItemId: string | null
	readonly bindingReadable: boolean
}

export type DispatchAttributionBindingResolver = (sessionId: string) => DispatchAttributionBindingResolution | null

/** The bounded structural observation the SDK runtime emits at the seam. */
export interface ProviderSubmissionObservation {
	readonly sessionId?: string
	readonly runId?: string
	readonly iteration?: number
	readonly preparationRequestId?: string
	readonly modelRequestId?: string
	readonly providerId?: string
	readonly payload?: Readonly<Record<string, unknown>>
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

/** Register the incumbent monotonic clock (tests inject; production leaves unset). */
export function setDispatchAttributionMonotonicClock(clock: (() => number) | undefined): void {
	monotonicClock = clock
}

function readMonotonicMs(): number | null {
	try {
		const source = monotonicClock ?? (() => performance.now())
		const value = source()
		return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : null
	} catch {
		return null
	}
}

/**
 * ACT-CLINEMM-TDP-03-C5 (R04) — the hard per-logical cap on the adapter's own
 * attempt side-indexes. It is the SAME capacity the core applies to certified
 * attempts per invocation, so the adapter can never retain more attempt
 * observations for a logical invocation than the core can hold certified
 * attempts. Beyond it the observation is DROPPED and COUNTED — never retained
 * in an unbounded map.
 */
const MAX_ADAPTER_ATTEMPTS_PER_LOGICAL = DISPATCH_ATTRIBUTION_MAX_ATTEMPTS_PER_INVOCATION

/** Adapter-side coverage loss that is NOT a core counter. */
interface AdapterCoverageLoss {
	/** Attempt observations dropped because the per-logical adapter cap was reached. */
	attemptObservationDrops: number
	/** Completions refused because the attempt was never observed at submission (R03). */
	unsubmittedCompletions: number
	/** Completions refused because the retained logical dispatch match was ambiguous (R03). */
	ambiguousCompletions: number
}

interface SessionDispatchState {
	readonly scope: DispatchAttributionScope
	readonly store: DispatchAttributionStore
	/** logical identity canonical -> first dispatch monotonic instant */
	readonly dispatchedAt: Map<string, number>
	/** logical identity canonical -> observed physical attempt identities (bounded) */
	readonly attempts: Map<string, Set<string>>
	/** logical identity canonical -> attempt id -> attempt submit monotonic (bounded) */
	readonly attemptSubmitAt: Map<string, Map<string, number>>
	/** logical identity canonical -> attempt id -> attempt endpoint monotonic (bounded) */
	readonly attemptEndpoints: Map<string, Map<string, number>>
	readonly loss: AdapterCoverageLoss
}

const sessionStates = new Map<string, SessionDispatchState>()

function scopeStoreKey(scope: DispatchAttributionScope): string {
	return `${scope.sessionId}\u0000${scope.taskId}\u0000${scope.observationEpoch}`
}

function canonicalOf(key: LogicalInvocationKey): string {
	return JSON.stringify([key.sessionId, key.taskId, key.observationEpoch, key.runId, key.iteration, key.preparationRequestId])
}

function stateFor(scope: DispatchAttributionScope, options?: DispatchAttributionStoreOptions): SessionDispatchState {
	const key = scopeStoreKey(scope)
	const existing = sessionStates.get(key)
	if (existing) return existing
	const state: SessionDispatchState = {
		scope,
		store: new DispatchAttributionStore(scope, options ?? { capacityInvocations: DISPATCH_ATTRIBUTION_DEFAULT_INVOCATIONS }),
		dispatchedAt: new Map(),
		attempts: new Map(),
		attemptSubmitAt: new Map(),
		attemptEndpoints: new Map(),
		loss: { attemptObservationDrops: 0, unsubmittedCompletions: 0, ambiguousCompletions: 0 },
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

function resolveBinding(sessionId: string): DispatchAttributionBindingResolution | null {
	if (typeof sessionId !== "string" || sessionId.length === 0) return null
	const resolver = bindingResolver
	if (!resolver) return null
	const resolved = resolver(sessionId)
	if (!resolved || typeof resolved !== "object") return null
	return resolved
}

function keyFromObservation(
	observation: ProviderSubmissionObservation,
	scope: DispatchAttributionScope,
): LogicalInvocationKey | null {
	if (typeof observation.runId !== "string" || observation.runId.length === 0) return null
	if (typeof observation.iteration !== "number") return null
	if (typeof observation.preparationRequestId !== "string" || observation.preparationRequestId.length === 0) return null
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
 * R03 — bound every adapter side-index to the core's RETAINED population.
 * Any canonical identity no longer retained by the core store is dropped from
 * every auxiliary index, so no stale endpoint/timing/attempt correlation can
 * survive an eviction and memory stays bounded by the core capacity.
 */
function pruneState(state: SessionDispatchState): void {
	const retained = new Set<string>()
	for (const view of state.store.project().invocations) {
		retained.add(canonicalOf(view.record.key))
	}
	for (const canonical of [...state.dispatchedAt.keys()]) {
		if (!retained.has(canonical)) state.dispatchedAt.delete(canonical)
	}
	for (const canonical of [...state.attempts.keys()]) {
		if (!retained.has(canonical)) {
			state.attempts.delete(canonical)
			state.attemptSubmitAt.delete(canonical)
			state.attemptEndpoints.delete(canonical)
		}
	}
}

function recordAttempt(state: SessionDispatchState, canonical: string, attemptId: string, submitAt: number | null): boolean {
	const set = state.attempts.get(canonical) ?? new Set<string>()
	if (!set.has(attemptId) && set.size >= MAX_ADAPTER_ATTEMPTS_PER_LOGICAL) {
		// R04 — the per-logical adapter attempt index is BOUNDED. A further
		// attempt is not retained and the loss is disclosed, never hidden in an
		// unbounded map and never guessed back into authority.
		state.loss.attemptObservationDrops += 1
		return false
	}
	const isNew = !set.has(attemptId)
	set.add(attemptId)
	state.attempts.set(canonical, set)
	if (isNew && submitAt !== null) {
		const submitMap = state.attemptSubmitAt.get(canonical) ?? new Map<string, number>()
		if (!submitMap.has(attemptId)) submitMap.set(attemptId, submitAt)
		state.attemptSubmitAt.set(canonical, submitMap)
	}
	return true
}

/**
 * Locate the ORIGINAL retained dispatch for a delayed observation by IDENTITY
 * ONLY (runId + iteration + preparationRequestId), scanning the session's
 * retained stores. This never re-resolves the live binding or current epoch:
 * a delayed completion/receipt that no longer matches a retained dispatch is
 * unassociated, not rebound.
 */
function findRetainedDispatch(
	sessionId: string,
	observation: ProviderSubmissionObservation,
): { kind: "unique"; state: SessionDispatchState; key: LogicalInvocationKey } | { kind: "ambiguous" } | { kind: "none" } {
	if (typeof observation.runId !== "string" || observation.runId.length === 0) return { kind: "none" }
	if (typeof observation.iteration !== "number") return { kind: "none" }
	if (typeof observation.preparationRequestId !== "string" || observation.preparationRequestId.length === 0) {
		return { kind: "none" }
	}
	const matches: Array<{ state: SessionDispatchState; key: LogicalInvocationKey }> = []
	for (const state of statesForSession(sessionId)) {
		for (const view of state.store.project().invocations) {
			const key = view.record.key
			if (
				key.runId === observation.runId &&
				key.iteration === observation.iteration &&
				key.preparationRequestId === observation.preparationRequestId
			) {
				matches.push({ state, key })
			}
		}
	}
	// R03 — a FIRST-MATCH lookup across retained states is NOT authority. A
	// completion that matches more than one retained logical dispatch (for
	// example two observed epochs of the same tuple) is AMBIGUOUS and refused.
	if (matches.length === 0) return { kind: "none" }
	if (matches.length > 1) return { kind: "ambiguous" }
	return { kind: "unique", state: matches[0].state, key: matches[0].key }
}

/**
 * ACT-CLINEMM-HAA-04-03-C7 — forward ONE CERTIFIED eligible submission to the
 * submitted-lineage authority, bound to the exact scope/preparation/attempt
 * identity and the FINAL client-representation evidence in the payload.
 *
 * EXCEPTION-ISOLATED and content-free: only identifiers and the derived
 * representation equality relation may leave the capture module; the digest
 * itself is consumed inside the capture module and never retained for export.
 */
function notifySubmittedLineage(observation: ProviderSubmissionObservation, key: LogicalInvocationKey): void {
	try {
		const payload = observation.payload
		let finalRepresentation: FinalClientRepresentation | undefined
		if (payload) {
			const fingerprint = payload.finalProjectionFingerprint
			const representation = payload.finalProjectionRepresentation
			const representationVersion = payload.finalProjectionRepresentationVersion
			const producer = payload.finalProjectionFingerprintProducer
			finalRepresentation = {
				...(typeof fingerprint === "string" && fingerprint.length > 0 ? { fingerprint } : {}),
				...(typeof representation === "string" && representation.length > 0 ? { representation } : {}),
				...(typeof representationVersion === "number" && Number.isFinite(representationVersion)
					? { representationVersion }
					: {}),
				...(typeof producer === "string" && producer.length > 0 ? { producer } : {}),
			}
		}
		const modelId = payload && typeof payload.modelId === "string" ? payload.modelId : undefined
		observeSubmittedRequestLineage({
			// ACT-CLINEMM-HAA-04-03-C7-C1 (C1-S2a): the CERTIFIED task scope of
			// the retained invocation key crosses the boundary VERBATIM. The
			// submission's established task scope is the certified one — never a
			// task re-read from the current owner after the fact.
			taskId: key.taskId,
			sessionId: key.sessionId,
			preparationRequestId: key.preparationRequestId,
			attemptId: observation.modelRequestId,
			...(typeof observation.providerId === "string" ? { providerId: observation.providerId } : {}),
			...(modelId !== undefined ? { modelId } : {}),
			...(finalRepresentation !== undefined ? { finalRepresentation } : {}),
			observedAt: Date.now(),
		})
	} catch {
		// Observation can never affect execution.
	}
}

/**
 * Observe ONE actual provider submission and freeze its dispatch attribution.
 * The committed owner/revision is read SYNCHRONOUSLY at the dispatch instant.
 *
 * R01 — a distinct physical attempt against an ALREADY-retained logical dispatch
 * is NOT a new logical dispatch and NOT a duplicate attempt: its attempt
 * identity is recorded boundedly even when `captureDispatch` returns null for
 * the duplicate logical key. When the core REJECTS the logical dispatch (evicted
 * / degraded identity / foreign scope) no attempt association is added.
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
		// The logical dispatch is eligible only if it is retained (either just
		// captured, or already retained for a retry attempt). A rejection adds no
		// association.
		const retained = record ?? state.store.recordFor(key)
		if (!retained) {
			pruneState(state)
			return null
		}
		const canonical = canonicalOf(retained.key)
		if (boundAtMonotonicMs !== null && !state.dispatchedAt.has(canonical)) {
			state.dispatchedAt.set(canonical, boundAtMonotonicMs)
		}
		if (typeof observation.modelRequestId === "string" && observation.modelRequestId.length > 0) {
			const recorded = recordAttempt(state, canonical, observation.modelRequestId, boundAtMonotonicMs)
			if (recorded) {
				// ACT-CLINEMM-TDP-03-C6 — certify ONE physical attempt at the ACTUAL
				// submission boundary. This is the ONLY way an attempt enters the
				// eligible population P; a completion can never invent it.
				const certification = state.store.certifyAttemptSubmission(retained.key, observation.modelRequestId)
				// ACT-CLINEMM-HAA-04-03-C7 (S1/S2): forward ONLY an ELIGIBLE,
				// CERTIFIED submission to the submitted-lineage authority, bound to
				// the exact scope/preparation/attempt identity and the FINAL
				// client-representation evidence the runtime emitted. A duplicate
				// certification is idempotent downstream too. Observation can never
				// affect execution: every step is exception-isolated.
				if (certification.kind === "certified" || certification.kind === "duplicate_submission") {
					notifySubmittedLineage(observation, retained.key)
				}
			}
		}
		pruneState(state)
		return record
	} catch {
		return null
	}
}

/**
 * Admit an ATTEMPT-basis, identity-bound usage receipt derived from the
 * runtime's OWN completion observation. Bound to the ORIGINAL retained dispatch
 * key (original scope), never to a re-resolved live binding.
 */
function admitUsageFromCompletion(
	state: SessionDispatchState,
	key: LogicalInvocationKey,
	observation: ProviderSubmissionObservation,
	endpointMonotonicMs: number | null,
): void {
	const payload = observation.payload
	if (!payload || payload.usageAvailable !== true) return
	const attemptId = observation.modelRequestId
	if (typeof attemptId !== "string" || attemptId.length === 0) return
	const input = payload.inputTokens
	const output = payload.outputTokens
	if (typeof input !== "number" || typeof output !== "number") return
	const cacheRead = payload.cacheReadTokens
	const cacheWrite = payload.cacheWriteTokens
	const canonical = canonicalOf(key)
	const submitAt = state.attemptSubmitAt.get(canonical)?.get(attemptId) ?? null
	const serviceDurationKnown = submitAt !== null && endpointMonotonicMs !== null && endpointMonotonicMs >= submitAt
	const providerId =
		typeof observation.providerId === "string" && observation.providerId.length > 0 ? observation.providerId : null
	const receipt: UsageReceipt = {
		// A source-bound, replay-stable identity for THIS physical attempt's usage.
		receiptId: `attempt-usage:${attemptId}`,
		receiptRevision: "attempt-final-1",
		key,
		providerAttemptId: attemptId,
		metrics: {
			inputTokens: knownMetric(input),
			outputTokens: knownMetric(output),
			cacheReadTokens: typeof cacheRead === "number" ? knownMetric(cacheRead) : UNKNOWN_METRIC,
			cacheWriteTokens: typeof cacheWrite === "number" ? knownMetric(cacheWrite) : UNKNOWN_METRIC,
			cacheBasis: "inclusive",
			basis: "attempt",
			semantics: "provider_reported",
			providerId,
		},
		serviceDurationMs: serviceDurationKnown
			? knownMetric((endpointMonotonicMs as number) - (submitAt as number))
			: UNKNOWN_METRIC,
		finality: "final",
		revisionSemantics: "unsupported",
	}
	state.store.admitReceipt(receipt)
}

/**
 * Observe the ACTUAL endpoint of a provider round trip and admit the usage.
 *
 * R02 — the completion observation is PER PHYSICAL ATTEMPT. The per-attempt
 * endpoint is recorded separately. A logical terminal endpoint is exposed ONLY
 * when exactly one physical attempt was observed for the logical invocation; a
 * first-attempt endpoint never masquerades as the logical completion.
 */
export function observeProviderRequestEndpoint(observation: ProviderSubmissionObservation): boolean {
	try {
		const sessionId = observation?.sessionId
		if (typeof sessionId !== "string" || sessionId.length === 0) return false
		const found = findRetainedDispatch(sessionId, observation)
		if (found.kind === "ambiguous") {
			for (const state of statesForSession(sessionId)) state.loss.ambiguousCompletions += 1
			return false
		}
		if (found.kind !== "unique") return false
		const { state, key } = found
		const canonical = canonicalOf(key)
		if (!state.dispatchedAt.has(canonical)) return false
		const endpoint = readMonotonicMs()
		if (endpoint === null) return false
		const attemptId = observation.modelRequestId
		if (typeof attemptId !== "string" || attemptId.length === 0) return false
		// R03 — a COMPLETION NEVER INVENTS AN OBSERVED DISPATCH. The physical
		// attempt must have been CERTIFIED at an actual submission observation
		// for this logical dispatch. A completion that names an attempt this
		// adapter never observed being submitted is refused: no attempt
		// association is created and no certified usage is admitted from it.
		if (!state.attempts.get(canonical)?.has(attemptId)) {
			state.loss.unsubmittedCompletions += 1
			return false
		}
		const inner = state.attemptEndpoints.get(canonical) ?? new Map<string, number>()
		// Preserve the FIRST accepted endpoint observation; a duplicate
		// completion is not a new service interval.
		if (!inner.has(attemptId)) inner.set(attemptId, endpoint)
		state.attemptEndpoints.set(canonical, inner)
		admitUsageFromCompletion(state, key, observation, inner.get(attemptId) as number)
		pruneState(state)
		return true
	} catch {
		return false
	}
}

/** Admit ONE source-shaped usage receipt against the ORIGINAL frozen dispatch. */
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

/**
 * ACT-CLINEMM-TDP-03-C6 (R04) — the AUTHORITATIVE full scope for a session,
 * derived ONLY from the live binding resolver. Never from the highest observed
 * epoch, latest timestamp, matching revision alone or a guessed active task.
 */
function authoritativeScopeForSession(sessionId: string): DispatchAttributionScope | null {
	const binding = resolveBinding(sessionId)
	if (!binding) return null
	if (typeof binding.taskId !== "string" || binding.taskId.length === 0) return null
	if (typeof binding.observationEpoch !== "number") return null
	return validateDispatchScope({
		sessionId,
		taskId: binding.taskId,
		observationEpoch: binding.observationEpoch,
	})
}

/** The retained state for the session's AUTHORITATIVE scope, or `null`. */
function authoritativeStateForSession(sessionId: string): SessionDispatchState | null {
	const scope = authoritativeScopeForSession(sessionId)
	if (!scope) return null
	return sessionStates.get(scopeStoreKey(scope)) ?? null
}

/** The retained projection for a session's AUTHORITATIVE scope, or `null`. */
export function dispatchAttributionProjectionForSession(sessionId: string): DispatchAttributionProjection | null {
	try {
		const state = authoritativeStateForSession(sessionId)
		if (!state) return null
		const projection = state.store.project()
		const loss = state.loss
		if (loss.attemptObservationDrops > 0 || loss.unsubmittedCompletions > 0 || loss.ambiguousCompletions > 0) {
			return {
				...projection,
				adapterLoss: {
					attemptObservationDrops: loss.attemptObservationDrops,
					unsubmittedCompletions: loss.unsubmittedCompletions,
					ambiguousCompletions: loss.ambiguousCompletions,
				},
			}
		}
		return projection
	} catch {
		return null
	}
}

/** Structural timing for the retained invocations of a session's AUTHORITATIVE scope. */
export function dispatchAttributionTimingForSession(sessionId: string): readonly LogicalDispatchTiming[] {
	try {
		const current = authoritativeStateForSession(sessionId)
		if (!current) return []
		const projection = current.store.project()
		const timings: LogicalDispatchTiming[] = []
		for (const view of projection.invocations) {
			const canonical = canonicalOf(view.record.key)
			const dispatchedAtMonotonicMs = current.dispatchedAt.get(canonical) ?? null
			const attemptIds = [...(current.attempts.get(canonical) ?? new Set<string>())]
			// R02 — logical terminal endpoint ONLY when exactly one physical attempt
			// was observed; otherwise unknown (never a first-attempt endpoint).
			let endpointAtMonotonicMs: number | null = null
			if (attemptIds.length === 1) {
				endpointAtMonotonicMs = current.attemptEndpoints.get(canonical)?.get(attemptIds[0]) ?? null
			}
			const endpointState: DispatchEndpointState = endpointAtMonotonicMs === null ? "missing" : "observed"
			timings.push(
				Object.freeze({
					scope: current.scope,
					dispatchedAtMonotonicMs,
					endpointAtMonotonicMs,
					endpointState,
					attemptCount: attemptIds.length,
				}),
			)
		}
		return timings
	} catch {
		return []
	}
}

/** Serialize the session's retained evidence under an EXACT UTF-8 byte budget. */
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
 * ACT-CLINEMM-TDP-03-C5 (R03/R04) — the adapter-side coverage loss of a
 * session's retained scopes. It is disclosed separately from the core counters
 * (it counts observations the ADAPTER refused or dropped), and it is never
 * folded into any certified population.
 */
export function dispatchAttributionAdapterLossForSession(sessionId: string): AdapterCoverageLoss {
	const total: AdapterCoverageLoss = { attemptObservationDrops: 0, unsubmittedCompletions: 0, ambiguousCompletions: 0 }
	for (const state of statesForSession(sessionId)) {
		total.attemptObservationDrops += state.loss.attemptObservationDrops
		total.unsubmittedCompletions += state.loss.unsubmittedCompletions
		total.ambiguousCompletions += state.loss.ambiguousCompletions
	}
	return total
}

/** Release the stores owned by a session at the incumbent disposal boundary. */
export function releaseDispatchAttributionForSession(sessionId: string): void {
	try {
		for (const state of statesForSession(sessionId)) {
			sessionStates.delete(scopeStoreKey(state.scope))
		}
	} catch {
		// Disposal can never fail.
	}
}

/** The PRODUCTION observation sink composed into `modelBehaviorTraceSink`. */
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
