/**
 * ACT-CLINEMM-SDT-02-C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01
 *
 * THE NATIVE SINGLE-DOCUMENT FORMATTER PROPOSAL-TO-COMMIT SEAM.
 *
 * This module is the SMALL PURE COMPOSITION RELATION the actual runtime
 * consumes. It invents no new mutation authority: every mutation is delegated
 * to the ALREADY QUALIFIED revision-conditional editor mutation adapter
 * (`./revision-conditional-editor-mutation`). The formatter only:
 *
 *   1. freezes an IMMUTABLE BASELINE (document identity/incarnation/version,
 *      line lengths, exact text and EOL) BEFORE the asynchronous provider call;
 *   2. treats the provider's returned TextEdits as an UNTRUSTED PROPOSAL;
 *   3. decides admission with ONE pure relation (activation, trust, subject,
 *      cancellation, provider presence, validated bounded plan);
 *   4. composes the immutable baseline + validated plan into the incumbent
 *      guarded adapter, which owns the actual revision-conditional effect;
 *   5. composes a typed terminal outcome that never inflates a missing/empty
 *      provider result into "formatted" and never relabels a proven commit.
 *
 * NON-GOALS (not claimed here): a provider is NOT proved present/trusted from
 * installed extension metadata; the public proposal API does NOT expose the
 * provider identity, so which provider produced a proposal is UNKNOWN. This
 * seam never saves, never writes the filesystem and never claims buffer==disk.
 * It does NOT claim the guarded host receiving-side guard beyond the C1-C2
 * source premise, and it does NOT let the model supply a provider, an
 * executable, arguments, a configuration or a result destination.
 */

import {
	REVISION_CONDITIONAL_LIMITS,
	type RevisionConditionalDocumentSnapshot,
	type RevisionConditionalEdit,
	type RevisionConditionalResult,
	validateRevisionConditionalProposal,
} from "./revision-conditional-editor-mutation"

/** The stable model-facing tool identity. */
export const FORMAT_DOCUMENT_TOOL_NAME = "format_document"

/**
 * Host-owned frozen formatter limits. The model cannot raise or supply these.
 * The edit-count and replacement-size caps are the SAME incumbent adapter caps
 * (`REVISION_CONDITIONAL_LIMITS`); no caller can widen them.
 */
export const NATIVE_FORMATTER_LIMITS = {
	/** Reuse the adapter's validated-plan caps — never wider. */
	maxProposalEdits: REVISION_CONDITIONAL_LIMITS.maxEdits,
	maxNewTextCharsPerEdit: REVISION_CONDITIONAL_LIMITS.maxNewTextCharsPerEdit,
	maxTotalNewTextChars: REVISION_CONDITIONAL_LIMITS.maxTotalNewTextChars,
	maxLineCount: REVISION_CONDITIONAL_LIMITS.maxLineCount,
	/** Cooperative provider-wait budget (ms). Not a hard interruption claim. */
	providerWaitMs: 5_000,
	/**
	 * Finite process-local invocation-lifetime bound (fail-closed, no eviction).
	 * The SAME incumbent bound as the mutation registry — never wider.
	 */
	maxTrackedInvocations: REVISION_CONDITIONAL_LIMITS.maxTrackedOperations,
} as const

/** The model-facing request. The model supplies ONLY a workspace-relative path. */
export interface NativeFormatterRequest {
	/** Workspace-relative path of an ALREADY OPEN ordinary file document. */
	readonly path: string
}

/**
 * The resolved, host-owned target. It carries the bound document identity; the
 * model cannot assert this.
 */
export interface NativeFormatterTarget {
	readonly documentUri: string
}

/**
 * The UNTRUSTED normalized provider observation. This is data, never an
 * authorization:
 *  - `edits`    : the provider returned one or more replacement edits;
 *  - `no_edits` : the provider returned an empty edit list — NOT proof the
 *                 document was formatted or that a provider was available;
 *  - `no_result`: the provider returned `undefined`/`null` — absence of a
 *                 proposal, NOT proof formatting was applied;
 *  - `cancelled`: cooperative cancellation was observed before any effect;
 *  - `failed`   : the provider threw / returned a malformed shape.
 */
export type NativeFormatterProviderObservation =
	| { readonly kind: "edits"; readonly edits: readonly RevisionConditionalEdit[] }
	| { readonly kind: "no_edits" }
	| { readonly kind: "no_result" }
	| { readonly kind: "cancelled" }
	| { readonly kind: "failed"; readonly reason: string }

export type NativeFormatterRefusal =
	| "activation_disabled"
	| "workspace_untrusted"
	| "subject_unavailable"
	| "cancelled"
	| "provider_unavailable"
	| "no_edits_offered"
	| "proposal_invalid"
	/**
	 * ACT-CLINEMM-SDT-02-C2-C1 (F2/F4): the bounded provider-wait budget elapsed
	 * while the provider was unresolved. This is a TYPED timeout refusal — it is
	 * NOT an absence-of-provider claim and NOT a "formatted" effect. The
	 * unresolved provider work is discarded; no edit is admitted afterwards.
	 */
	| "provider_timeout"
	/**
	 * A same-id duplicate arrived while the original invocation is still
	 * pending. The duplicate shares the ORIGINAL typed pending status and never
	 * dispatches a second provider or mutation.
	 */
	| "duplicate_pending"
	/**
	 * A trusted operation id was reused with a DIFFERENT binding (target,
	 * baseline revision, captured options or authority identity). It is a
	 * conflict and can never dispatch another plan or inherit a receipt.
	 */
	| "operation_conflict"
	/** The bounded process-local invocation lifecycle is at capacity (fail closed). */
	| "capacity_reached"
	/**
	 * No incumbent approval is bound to THIS trusted operation identity. The
	 * route refuses BEFORE any provider dispatch.
	 */
	| "authority_unavailable"

export type NativeFormatterAdmission =
	| { readonly admitted: true; readonly edits: readonly RevisionConditionalEdit[] }
	| { readonly admitted: false; readonly refusal: NativeFormatterRefusal }

/**
 * The observations the formatter admission relation composes. Every field is a
 * HOST observation; none is a model assertion.
 */
export interface NativeFormatterAdmissionObservation {
	readonly activationEnabled: boolean
	readonly workspaceTrusted: boolean
	readonly subjectAvailable: boolean
	readonly cancelledBeforeEffect: boolean
	readonly observation: NativeFormatterProviderObservation
	readonly baseline: RevisionConditionalDocumentSnapshot
}

/**
 * The single pure formatter admission decision. Frozen precedence:
 *
 *   activation_disabled > workspace_untrusted > subject_unavailable >
 *   cancelled > provider_unavailable (no_result|failed) >
 *   no_edits_offered > proposal_invalid > admitted.
 *
 * The provider's returned edits are validated against the FROZEN BASELINE's
 * exact UTF-16 line lengths with the incumbent `validateRevisionConditionalProposal`
 * — a CR-bearing (EOL-changing) edit, an out-of-bounds range, an overlap, an
 * ambiguous same-position insertion or an oversized edit is `proposal_invalid`
 * and NEVER silently reinterpreted. A `no_result`/`failed` observation is
 * `provider_unavailable`; an empty edit list is `no_edits_offered` — neither is
 * proof that the document was formatted.
 */
export function decideNativeFormatterAdmission(observation: NativeFormatterAdmissionObservation): NativeFormatterAdmission {
	if (!observation.activationEnabled) {
		return { admitted: false, refusal: "activation_disabled" }
	}
	if (!observation.workspaceTrusted) {
		return { admitted: false, refusal: "workspace_untrusted" }
	}
	if (!observation.subjectAvailable) {
		return { admitted: false, refusal: "subject_unavailable" }
	}
	if (observation.cancelledBeforeEffect) {
		return { admitted: false, refusal: "cancelled" }
	}
	const providerObservation = observation.observation
	if (providerObservation.kind === "no_result" || providerObservation.kind === "failed") {
		return { admitted: false, refusal: "provider_unavailable" }
	}
	if (providerObservation.kind === "cancelled") {
		return { admitted: false, refusal: "cancelled" }
	}
	if (providerObservation.kind === "no_edits" || providerObservation.edits.length === 0) {
		return { admitted: false, refusal: "no_edits_offered" }
	}
	const edits = providerObservation.edits
	// Validate the untrusted proposal against the FROZEN baseline's exact line
	// lengths — never against a freshly re-read document.
	const validation = validateRevisionConditionalProposal(
		{
			operationId: "format-admission",
			documentUri: observation.baseline.documentUri,
			documentIncarnation: observation.baseline.documentIncarnation,
			expectedVersion: observation.baseline.version,
			edits,
		},
		observation.baseline.lineLengths,
	)
	if (!validation.ok) {
		return { admitted: false, refusal: "proposal_invalid" }
	}
	return { admitted: true, edits }
}

/**
 * The model-facing terminal vocabulary. It conserves the adapter's distinct
 * epistemic classes AND keeps the formatter's own provider-absence classes
 * separate from a proven effect:
 *
 *  - `committed`               : a confirmed, accepted, PROVEN changing effect;
 *  - `no_op`                   : accepted but the validated plan is proven no-change;
 *  - `accepted_change_unknown` : accepted but the plan change fact is unknown;
 *  - `rejected_stale`          : the frozen baseline version moved (pre-dispatch);
 *  - `rejected_refused`        : scope/authority/identity refusal;
 *  - `rejected_unknown`        : the host rejected for an UNKNOWN cause;
 *  - `indeterminate`           : an ambiguous acknowledgement;
 *  - `cancelled`               : cancellation observed before the effect;
 *  - `unavailable`             : nothing admitted to the adapter;
 *  - `provider_no_result`      : the provider gave no proposal (NOT formatted);
 *  - `no_edits_offered`        : the provider offered no edits (NOT formatted);
 *  - `proposal_invalid`        : the provider's proposal failed validation;
 *  - `activation_disabled`     : the capability is disabled for this host/profile;
 *  - `workspace_untrusted`     : the workspace is not trusted;
 *  - `subject_unavailable`     : the target document is not an open ordinary file.
 */
export type NativeFormatterOutcome =
	| "committed"
	| "no_op"
	| "accepted_change_unknown"
	| "rejected_stale"
	| "rejected_refused"
	| "rejected_unknown"
	| "indeterminate"
	| "cancelled"
	| "unavailable"
	| "provider_no_result"
	| "no_edits_offered"
	| "proposal_invalid"
	| "activation_disabled"
	| "workspace_untrusted"
	| "subject_unavailable"
	| "provider_timeout"
	| "duplicate_pending"
	| "operation_conflict"
	| "capacity_reached"
	| "authority_unavailable"

/** One typed, bounded model-facing result. It carries NO raw document text. */
export interface NativeFormatterResult {
	readonly operationId: string
	readonly outcome: NativeFormatterOutcome
	/** The frozen baseline revision the proposal was bound to (never re-based). */
	readonly expectedVersion: number
	/** Correlated adapter result, present only when the guarded adapter ran. */
	readonly adapterResult?: RevisionConditionalResult
}

/**
 * Compose the formatter terminal outcome from a pure admission refusal (no
 * adapter ran). A formatter admission refusal NEVER manufactures a commit and
 * NEVER relabels a provider-absence as "formatted".
 */
export function composeNativeFormatterRefusalOutcome(refusal: NativeFormatterRefusal): NativeFormatterOutcome {
	switch (refusal) {
		case "activation_disabled":
			return "activation_disabled"
		case "workspace_untrusted":
			return "workspace_untrusted"
		case "subject_unavailable":
			return "subject_unavailable"
		case "cancelled":
			return "cancelled"
		case "provider_unavailable":
			return "provider_no_result"
		case "no_edits_offered":
			return "no_edits_offered"
		case "proposal_invalid":
			return "proposal_invalid"
		case "provider_timeout":
			return "provider_timeout"
		case "duplicate_pending":
			return "duplicate_pending"
		case "operation_conflict":
			return "operation_conflict"
		case "capacity_reached":
			return "capacity_reached"
		case "authority_unavailable":
			return "authority_unavailable"
	}
}

/**
 * Compose the model-facing outcome when the guarded adapter ran. The adapter's
 * own outcome is conserved verbatim — a proven commit is never relabelled by a
 * provider-absence class, and an unknown change fact stays unknown.
 */
export function composeNativeFormatterAdapterOutcome(adapterResult: RevisionConditionalResult): NativeFormatterOutcome {
	return adapterResult.outcome
}

/**
 * The host-supplied collaborators. The pure module owns the ORDER and the
 * DECISIONS; the host owns the actual editor/provider/adapter calls.
 */
export interface NativeFormatterHostDeps {
	/** Whether the capability is effectively enabled for this host/profile. */
	readonly activationEnabled: () => boolean
	/** Incumbent editor workspace-trust read; only `true` is trusted. */
	readonly workspaceTrusted: () => boolean
	/** Cancellation observed before any effect. */
	readonly isCancelled: () => boolean
	/** Resolve the ALREADY OPEN ordinary target document (never opens a new one). */
	readonly resolveTarget: (request: NativeFormatterRequest) => NativeFormatterTarget | undefined
	/** ONE atomic baseline observation captured BEFORE the provider is called. */
	readonly captureBaseline: (target: NativeFormatterTarget) => RevisionConditionalDocumentSnapshot | undefined
	/**
	 * Invoke the admitted native formatting proposal route for the FROZEN
	 * baseline's document. The host awaits the provider command and normalizes
	 * its result into a typed observation; it must NOT open a new document.
	 */
	readonly requestProposal: (
		target: NativeFormatterTarget,
		baseline: RevisionConditionalDocumentSnapshot,
	) => Promise<NativeFormatterProviderObservation>
	/**
	 * Compose the validated plan with the incumbent guarded adapter, bound to the
	 * ORIGINAL frozen baseline (never a recaptured newer revision).
	 */
	readonly applyPlan: (
		operationId: string,
		baseline: RevisionConditionalDocumentSnapshot,
		edits: readonly RevisionConditionalEdit[],
	) => Promise<RevisionConditionalResult>
	/**
	 * ACT-CLINEMM-SDT-02-C2-C1 (F2/F4/F6) — optional real post-await subject
	 * re-observation: is the FROZEN baseline's document still the current,
	 * ordinary, authorized subject? When absent the module re-derives the
	 * observation from `resolveTarget` and the frozen baseline URI identity;
	 * it never assumes the subject is still valid from a pre-await literal.
	 */
	readonly isSubjectCurrent?: () => boolean
	/**
	 * Optional monotonic clock (ms) for the bounded provider-wait budget. When
	 * absent `Date.now` is used. Never used to extend the frozen budget.
	 */
	readonly now?: () => number
	/**
	 * Optional narrowing of the provider-wait budget (ms). A value wider than
	 * `NATIVE_FORMATTER_LIMITS.providerWaitMs` is clamped to the frozen limit —
	 * the budget can be tightened for a host/test, never widened.
	 */
	readonly providerWaitMs?: number
	/**
	 * Optional identity of the immutable invocation inputs (captured effective
	 * formatting options + incumbent authority identity). Bound into the
	 * trusted replay identity: a same-id reuse with a DIFFERENT identity is an
	 * `identity_conflict` and never dispatches another plan.
	 */
	readonly bindingIdentity?: () => string
	/**
	 * Optional bounded process-local invocation lifecycle. Reserved BEFORE the
	 * provider is dispatched so a duplicate cannot re-dispatch the provider.
	 * The production host always supplies one; the pure harness may omit it.
	 */
	readonly invocationRegistry?: NativeFormatterInvocationRegistry
	/**
	 * ACT-CLINEMM-SDT-02-C2-C1 (F1) — the incumbent approval observation for
	 * THIS exact trusted operation identity. When supplied, a false result
	 * refuses BEFORE the provider is dispatched (never invoke opaque
	 * third-party provider work for an unadmitted request). Absent means the
	 * harness does not model approval here; the guarded adapter still refuses
	 * an unbound approval at the effect boundary.
	 */
	readonly approvalBound?: () => boolean
}

/** How the operation id is minted by the host (never by the model). */
export interface NativeFormatterInvocation {
	readonly operationId: string
	readonly request: NativeFormatterRequest
}

/**
 * ACT-CLINEMM-SDT-02-C2-C1 (F2) — the bounded, process-local invocation
 * lifecycle that closes the pre-proposal reservation gap.
 *
 * Why a narrow companion state is needed: the incumbent mutation registry
 * (`RevisionConditionalOperationRegistry`) reserves on the `(baseline, plan)`
 * pair, and the validated PLAN identity only exists AFTER the provider returns.
 * A duplicate that arrives while the provider is still pending therefore cannot
 * hit that registry, so two provider invocations could occur for ONE operation
 * id. This companion reserves BEFORE the provider is dispatched, binds the
 * trusted operation identity to the exact immutable invocation inputs, is
 * bounded by the SAME incumbent limit and fails closed at capacity. Lifetime is
 * the process/session that owns the host (no durable/exactly-once claim across
 * restart). It never owns mutation authority — the guarded adapter still does.
 */
export type NativeFormatterInvocationState = "reserved" | "terminal"

interface InvocationRecord {
	readonly bindingKey: string
	state: NativeFormatterInvocationState
	inflight?: Promise<NativeFormatterResult>
	result?: NativeFormatterResult
}

export type NativeFormatterReservation =
	| { readonly kind: "new" }
	| { readonly kind: "duplicate_pending"; readonly inflight: Promise<NativeFormatterResult> }
	| { readonly kind: "duplicate_terminal"; readonly result: NativeFormatterResult }
	| { readonly kind: "identity_conflict" }
	| { readonly kind: "limit_reached" }

export class NativeFormatterInvocationRegistry {
	private readonly records = new Map<string, InvocationRecord>()
	private readonly maxInvocations: number

	constructor(maxInvocations: number = NATIVE_FORMATTER_LIMITS.maxTrackedInvocations) {
		this.maxInvocations = maxInvocations
	}

	size(): number {
		return this.records.size
	}

	/**
	 * Reserve the single logical operation BEFORE the provider is dispatched.
	 * Synchronous by construction: no await may occur between reservation and
	 * the provider call.
	 */
	reserve(operationId: string, bindingKey: string): NativeFormatterReservation {
		const existing = this.records.get(operationId)
		if (existing !== undefined) {
			if (existing.bindingKey !== bindingKey) {
				return { kind: "identity_conflict" }
			}
			if (existing.result !== undefined) {
				return { kind: "duplicate_terminal", result: existing.result }
			}
			if (existing.inflight !== undefined) {
				return { kind: "duplicate_pending", inflight: existing.inflight }
			}
			return { kind: "identity_conflict" }
		}
		if (this.records.size >= this.maxInvocations) {
			return { kind: "limit_reached" }
		}
		this.records.set(operationId, { bindingKey, state: "reserved" })
		return { kind: "new" }
	}

	trackInflight(operationId: string, inflight: Promise<NativeFormatterResult>): void {
		const record = this.records.get(operationId)
		if (record !== undefined && record.result === undefined) {
			record.inflight = inflight
		}
	}

	complete(operationId: string, result: NativeFormatterResult): void {
		const record = this.records.get(operationId)
		if (record === undefined) return
		record.state = "terminal"
		record.result = result
		record.inflight = undefined
	}

	/**
	 * READ-ONLY lifecycle observation of one tracked invocation
	 * (ACT-CLINEMM-SDT-02-FINAL-BOUNDED-QUALIFICATION-CLOSURE-01, Q2).
	 *
	 * It reports the ACTUAL registry state for the correspondence boundary and
	 * mutates nothing — no capability, no authority, no diagnostic subsystem.
	 * `absent` means the operation id was never reserved.
	 */
	observeState(operationId: string): "absent" | NativeFormatterInvocationState {
		const record = this.records.get(operationId)
		if (record === undefined) return "absent"
		return record.state
	}
}

/**
 * ACT-CLINEMM-SDT-02-C2-C1-C1 (R4) — the default monotonic clock. `performance.now`
 * is the incumbent monotonic elapsed clock; the receiver is preserved so it works
 * detached. A wall-clock jump can never extend or shorten the frozen budget.
 */
function defaultMonotonicNow(): number {
	const perf = (globalThis as { performance?: { now?: () => number } }).performance
	if (perf !== undefined && typeof perf.now === "function") {
		return perf.now.call(perf)
	}
	// Node exposes `performance` globally; the fallback only guards exotic hosts.
	return Date.now()
}

/** A typed, closed result of awaiting the provider within the bounded budget. */
type ProviderAwait =
	| { readonly kind: "settled"; readonly observation: NativeFormatterProviderObservation }
	| { readonly kind: "rejected" }
	| { readonly kind: "timeout" }

/**
 * Await the provider proposal within the monotonic wait budget. On expiry the
 * late value/rejection is DISCARDED (handlers attached so it can never become
 * an unhandled rejection) and a typed timeout is returned — no false success
 * and no provider-absence claim. No hard interruption is claimed: the opaque
 * provider may keep running independently.
 */
function awaitProviderWithinBudget(
	proposal: Promise<NativeFormatterProviderObservation>,
	budgetMs: number,
): Promise<ProviderAwait> {
	if (budgetMs <= 0) {
		// Attach handlers so a late settle/reject is absorbed, then time out.
		proposal.then(
			() => undefined,
			() => undefined,
		)
		return Promise.resolve({ kind: "timeout" })
	}
	return new Promise<ProviderAwait>((resolve) => {
		let settled = false
		const timer = setTimeout(() => {
			if (settled) return
			settled = true
			resolve({ kind: "timeout" })
		}, budgetMs)
		const maybeUnref = timer as unknown as { unref?: () => void }
		maybeUnref.unref?.()
		proposal.then(
			(observation) => {
				if (settled) return
				settled = true
				clearTimeout(timer)
				resolve({ kind: "settled", observation })
			},
			() => {
				if (settled) return
				settled = true
				clearTimeout(timer)
				resolve({ kind: "rejected" })
			},
		)
	})
}

/**
 * Execute ONE native formatter operation end-to-end through the pure relation
 * and the incumbent guarded adapter.
 *
 * Ordering (frozen):
 *   1. activation + trust gates (before ANY provider call);
 *   2. resolve the ALREADY OPEN target (never opens a new document);
 *   3. capture the IMMUTABLE baseline BEFORE the provider call;
 *   4. RESERVE the trusted operation identity BEFORE the provider call;
 *   5. request the provider proposal within the bounded wait budget (awaited);
 *   6. RE-OBSERVE activation/trust/subject/cancellation and the deadline;
 *   7. decide admission against the FROZEN baseline (never a re-read);
 *   8. if admitted, compose the original baseline + validated plan into the
 *      incumbent guarded adapter (which owns the revision-conditional effect);
 *   9. compose a typed outcome.
 *
 * A disabled/untrusted/subject-absent route returns BEFORE the provider is
 * called. A provider result is never treated as an authorization. The
 * post-await revalidation uses the HOST's live observations, never a literal
 * captured before the await.
 */
export async function executeNativeFormatter(
	deps: NativeFormatterHostDeps,
	invocation: NativeFormatterInvocation,
): Promise<NativeFormatterResult> {
	const refuse = (refusal: NativeFormatterRefusal, expectedVersion: number): NativeFormatterResult => ({
		operationId: invocation.operationId,
		outcome: composeNativeFormatterRefusalOutcome(refusal),
		expectedVersion,
	})
	const registry = deps.invocationRegistry
	const now = deps.now ?? defaultMonotonicNow
	const budgetMs = Math.min(
		deps.providerWaitMs ?? NATIVE_FORMATTER_LIMITS.providerWaitMs,
		NATIVE_FORMATTER_LIMITS.providerWaitMs,
	)

	if (!deps.activationEnabled()) {
		return refuse("activation_disabled", -1)
	}
	if (!deps.workspaceTrusted()) {
		return refuse("workspace_untrusted", -1)
	}
	// F1: an unapproved request must never dispatch the opaque provider.
	if (deps.approvalBound !== undefined && !deps.approvalBound()) {
		return refuse("authority_unavailable", -1)
	}
	// R4: an exhausted/invalid budget refuses BEFORE the provider is called (no
	// opaque provider work is started for a request that can never be admitted).
	if (!Number.isFinite(budgetMs) || budgetMs <= 0) {
		return refuse("provider_timeout", -1)
	}
	const target = deps.resolveTarget(invocation.request)
	if (target === undefined) {
		return refuse("subject_unavailable", -1)
	}

	// R3: determine replay BEFORE capturing a fresh mutable baseline. The
	// binding key is the LOGICAL request identity (path, document URI,
	// incarnation, captured options/authority identity) and deliberately does
	// NOT include the mutable document version: a version that moved because the
	// ORIGINAL accepted effect committed is still the same logical request.
	// A changed request/target/authority identity is a conflict.
	const preBindingKey = [invocation.request.path, target.documentUri, deps.bindingIdentity?.() ?? ""].join("\u0000")
	if (registry !== undefined) {
		const preReservation = registry.reserve(invocation.operationId, preBindingKey)
		if (preReservation.kind === "duplicate_terminal") return preReservation.result
		if (preReservation.kind === "duplicate_pending") return refuse("duplicate_pending", -1)
		if (preReservation.kind === "identity_conflict") return refuse("operation_conflict", -1)
		if (preReservation.kind === "limit_reached") return refuse("capacity_reached", -1)
	}

	// Capture the immutable baseline BEFORE the asynchronous provider call.
	const baseline = deps.captureBaseline(target)
	if (baseline === undefined) {
		// The reservation (if any) stays OPEN with no result — never a false
		// terminal. Complete it as a bounded refusal so the record cannot hang.
		const result = refuse("subject_unavailable", -1)
		if (registry !== undefined) registry.complete(invocation.operationId, result)
		return result
	}

	const run = async (): Promise<NativeFormatterResult> => {
		const startedAt = now()
		if (deps.isCancelled()) {
			return refuse("cancelled", baseline.version)
		}
		const awaited = await awaitProviderWithinBudget(deps.requestProposal(target, baseline), budgetMs)

		// Re-observe real authority/subject/cancellation/deadline AFTER the await.
		if (deps.isCancelled()) {
			return refuse("cancelled", baseline.version)
		}
		if (awaited.kind === "timeout") {
			return refuse("provider_timeout", baseline.version)
		}
		if (now() - startedAt > budgetMs) {
			return refuse("provider_timeout", baseline.version)
		}
		if (awaited.kind === "rejected") {
			return refuse("provider_unavailable", baseline.version)
		}
		const subjectCurrent = deps.isSubjectCurrent
			? deps.isSubjectCurrent()
			: deps.resolveTarget(invocation.request)?.documentUri === baseline.documentUri
		const admission = decideNativeFormatterAdmission({
			activationEnabled: deps.activationEnabled(),
			workspaceTrusted: deps.workspaceTrusted(),
			subjectAvailable: subjectCurrent,
			cancelledBeforeEffect: deps.isCancelled(),
			observation: awaited.observation,
			baseline,
		})
		if (!admission.admitted) {
			return refuse(admission.refusal, baseline.version)
		}

		const adapterResult = await deps.applyPlan(invocation.operationId, baseline, admission.edits)
		return {
			operationId: invocation.operationId,
			outcome: composeNativeFormatterAdapterOutcome(adapterResult),
			expectedVersion: baseline.version,
			adapterResult,
		}
	}

	if (registry === undefined) {
		return await run()
	}
	const inflight = run()
	registry.trackInflight(invocation.operationId, inflight)
	const result = await inflight
	registry.complete(invocation.operationId, result)
	return result
}

/** The raw, host-shaped text edit the provider returned (untrusted). */
export interface RawFormatterTextEdit {
	readonly startLine: number
	readonly startCharacter: number
	readonly endLine: number
	readonly endCharacter: number
	readonly newText: string
}

/**
 * Normalize a host-supplied raw provider result into a bounded typed
 * observation.
 *
 *  - `undefined` / `null`      -> `no_result` (absence of a proposal);
 *  - an empty array            -> `no_edits`;
 *  - a bounded, well-typed set -> `edits`;
 *  - any malformed shape       -> `failed`.
 *
 * This step performs ONLY shape/size bounding. Deep validation (range bounds,
 * overlaps, EOL, ambiguous insertion) is done by `decideNativeFormatterAdmission`
 * against the frozen baseline. A CR-bearing replacement is left for that
 * validation to refuse as `unsupported_eol` — the accepted plan domain is NOT
 * silently broadened.
 */
export function normalizeProviderResult(raw: unknown): NativeFormatterProviderObservation {
	if (raw === undefined || raw === null) {
		return { kind: "no_result" }
	}
	if (!Array.isArray(raw)) {
		return { kind: "failed", reason: "unexpected_provider_shape" }
	}
	if (raw.length === 0) {
		return { kind: "no_edits" }
	}
	if (raw.length > NATIVE_FORMATTER_LIMITS.maxProposalEdits) {
		return { kind: "failed", reason: "too_many_provider_edits" }
	}
	const edits: RevisionConditionalEdit[] = []
	let totalChars = 0
	for (const entry of raw) {
		if (entry === null || typeof entry !== "object") {
			return { kind: "failed", reason: "malformed_provider_edit" }
		}
		const record = entry as Record<string, unknown>
		const startLine = record.startLine
		const startCharacter = record.startCharacter
		const endLine = record.endLine
		const endCharacter = record.endCharacter
		const newText = record.newText
		if (
			typeof startLine !== "number" ||
			typeof startCharacter !== "number" ||
			typeof endLine !== "number" ||
			typeof endCharacter !== "number" ||
			typeof newText !== "string"
		) {
			return { kind: "failed", reason: "malformed_provider_edit" }
		}
		if (
			!Number.isInteger(startLine) ||
			!Number.isInteger(startCharacter) ||
			!Number.isInteger(endLine) ||
			!Number.isInteger(endCharacter)
		) {
			return { kind: "failed", reason: "malformed_provider_edit" }
		}
		if (newText.length > NATIVE_FORMATTER_LIMITS.maxNewTextCharsPerEdit) {
			return { kind: "failed", reason: "edit_text_too_large" }
		}
		totalChars += newText.length
		if (totalChars > NATIVE_FORMATTER_LIMITS.maxTotalNewTextChars) {
			return { kind: "failed", reason: "total_text_too_large" }
		}
		edits.push({ startLine, startCharacter, endLine, endCharacter, newText })
	}
	return { kind: "edits", edits }
}
