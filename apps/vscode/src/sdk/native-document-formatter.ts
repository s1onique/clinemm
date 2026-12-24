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
}

/** How the operation id is minted by the host (never by the model). */
export interface NativeFormatterInvocation {
	readonly operationId: string
	readonly request: NativeFormatterRequest
}

/**
 * Execute ONE native formatter operation end-to-end through the pure relation
 * and the incumbent guarded adapter.
 *
 * Ordering (frozen):
 *   1. activation + trust gates (before ANY provider call);
 *   2. resolve the ALREADY OPEN target (never opens a new document);
 *   3. capture the IMMUTABLE baseline BEFORE the provider call;
 *   4. request the provider proposal (awaited);
 *   5. decide admission against the FROZEN baseline (never a re-read);
 *   6. if admitted, compose the original baseline + validated plan into the
 *      incumbent guarded adapter (which owns the revision-conditional effect);
 *   7. compose a typed outcome.
 *
 * A disabled/untrusted/subject-absent route returns BEFORE the provider is
 * called. A provider result is never treated as an authorization.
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

	if (!deps.activationEnabled()) {
		return refuse("activation_disabled", -1)
	}
	if (!deps.workspaceTrusted()) {
		return refuse("workspace_untrusted", -1)
	}
	const target = deps.resolveTarget(invocation.request)
	if (target === undefined) {
		return refuse("subject_unavailable", -1)
	}
	// Capture the immutable baseline BEFORE the asynchronous provider call.
	const baseline = deps.captureBaseline(target)
	if (baseline === undefined) {
		return refuse("subject_unavailable", -1)
	}

	const observation = await deps.requestProposal(target, baseline)
	const admission = decideNativeFormatterAdmission({
		activationEnabled: true,
		workspaceTrusted: true,
		subjectAvailable: true,
		cancelledBeforeEffect: deps.isCancelled(),
		observation,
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
