/**
 * ACT-CLINEMM-SDT-02-C1-REVISION-CONDITIONAL-EDITOR-MUTATION-AUTHORITY-01
 *
 * THE REVISION-CONDITIONAL SINGLE-DOCUMENT EDITOR-BUFFER MUTATION SEAM.
 *
 * This module delivers ONE internal, default-inactive composition: a pure
 * admission/result decision relation (`decideRevisionConditionalAdmission`,
 * `classifyRevisionConditionalOutcome`) plus a thin single-document adapter
 * (`applyRevisionConditionalEdit`) that composes it with the VS Code host's
 * real revision-conditional editor primitive (`TextEditor.edit`).
 *
 * WHAT THE HOST SUPPLIES (W0-C, installed VSCodium 1.143.17232):
 *   - the extension host `TextEditorEdit` constructor sets
 *     `this._documentVersionId = document.version` synchronously when
 *     `editor.edit(callback)` is invoked;
 *   - its apply sends `$tryApplyEdits(editorId, documentVersionId, edits, ...)`;
 *   - the main-thread `MainThreadTextEditor.applyEdits(versionId, edits, opts)`
 *     begins `if (this._model.getVersionId() !== versionId || !this._codeEditor)
 *     return false` — a RECEIVING-SIDE guard that rejects WITHOUT applying when
 *     the model version moved after the version was captured.
 *
 * So the host's `edit()` completion boolean is a genuine revision-conditional
 * effect, not a preflight. This adapter binds the caller's expected revision
 * to that effect and refuses to let the host silently recapture a newer
 * baseline: it re-checks the live document version and incarnation in the SAME
 * synchronous turn immediately before `editor.edit(...)`, so the version the
 * host captures is the caller's expected baseline.
 *
 * WHAT THIS MODULE DOES NOT DO:
 *   - it does not save, does not touch the filesystem and never claims the
 *     buffer and the disk agree;
 *   - it does not register a formatter, a model-facing tool or a public wire;
 *   - it is INTERNAL and DEFAULT-INACTIVE: no consumer registers it yet (SDT-02
 *     formatter integration stays HOLD until a trusted proposal route exists);
 *   - it does not modify the incumbent disk-writing edit path
 *     (`editor.ts` `fs.writeFile`) and is not composed into it.
 *
 * The pure decision relation mirrors, case for case, the executable Dafny
 * successor model
 * `tools/formal-verification/verification/sdt02c1.revision-conditional-editor-mutation.dfy`.
 */

// ============================================================================
// W1 — frozen logical transaction
// ============================================================================

/** A single bounded replacement against 0-based line/character positions. */
export interface RevisionConditionalEdit {
	readonly startLine: number
	readonly startCharacter: number
	readonly endLine: number
	readonly endCharacter: number
	readonly newText: string
}

/**
 * The frozen single-document transaction. `expectedVersion` is the ACTUAL
 * observable editor-buffer version (`TextDocument.version`) the proposal was
 * validated against, and `documentIncarnation` distinguishes a closed/reopened
 * or replaced document from the prior one at the same URI. A model-supplied
 * identity is never an authority grant: `expectedVersion` is bound by the host
 * observation, not by the proposal author.
 */
export interface RevisionConditionalProposal {
	readonly operationId: string
	readonly documentUri: string
	readonly documentIncarnation: string
	readonly expectedVersion: number
	readonly edits: readonly RevisionConditionalEdit[]
}

/** Host-owned frozen limits. The proposal author cannot raise them. */
export const REVISION_CONDITIONAL_LIMITS = {
	maxEdits: 256,
	maxNewTextCharsPerEdit: 1_000_000,
	maxTotalNewTextChars: 2_000_000,
} as const

export type ProposalValidationReason =
	| "too_many_edits"
	| "edit_text_too_large"
	| "total_text_too_large"
	| "range_out_of_bounds"
	| "overlapping_edits"
	| "malformed_edit"

export type ProposalValidation = { readonly ok: true } | { readonly ok: false; readonly reason: ProposalValidationReason }

function compareRange(a: RevisionConditionalEdit, b: RevisionConditionalEdit): number {
	if (a.startLine !== b.startLine) return a.startLine - b.startLine
	return a.startCharacter - b.startCharacter
}

/**
 * The validated bounded proposal predicate (F3). Enforces single-document
 * scope (every edit addresses the one named document), host limits, in-bounds
 * 0-based positions and non-overlapping, start-ordered ranges. A no-op edit
 * (identical text) is NOT rejected here — it is a valid bounded proposal; the
 * result classifier distinguishes it truthfully as `no_op`.
 */
export function validateRevisionConditionalProposal(
	proposal: RevisionConditionalProposal,
	lineCount: number,
): ProposalValidation {
	if (proposal.edits.length > REVISION_CONDITIONAL_LIMITS.maxEdits) {
		return { ok: false, reason: "too_many_edits" }
	}
	let totalChars = 0
	const ordered = [...proposal.edits].sort(compareRange)
	let previousEndLine = -1
	let previousEndCharacter = -1
	for (const edit of proposal.edits) {
		if (
			!Number.isInteger(edit.startLine) ||
			!Number.isInteger(edit.startCharacter) ||
			!Number.isInteger(edit.endLine) ||
			!Number.isInteger(edit.endCharacter) ||
			typeof edit.newText !== "string"
		) {
			return { ok: false, reason: "malformed_edit" }
		}
		if (
			edit.startLine < 0 ||
			edit.endLine < 0 ||
			edit.startCharacter < 0 ||
			edit.endCharacter < 0 ||
			edit.endLine >= lineCount ||
			edit.startLine > edit.endLine ||
			(edit.startLine === edit.endLine && edit.startCharacter > edit.endCharacter)
		) {
			return { ok: false, reason: "range_out_of_bounds" }
		}
		if (edit.newText.length > REVISION_CONDITIONAL_LIMITS.maxNewTextCharsPerEdit) {
			return { ok: false, reason: "edit_text_too_large" }
		}
		totalChars += edit.newText.length
	}
	if (totalChars > REVISION_CONDITIONAL_LIMITS.maxTotalNewTextChars) {
		return { ok: false, reason: "total_text_too_large" }
	}
	for (let i = 0; i < ordered.length; i++) {
		const current = ordered[i] as RevisionConditionalEdit
		if (i === 0) {
			previousEndLine = current.endLine
			previousEndCharacter = current.endCharacter
			continue
		}
		// Overlap iff this edit starts strictly before the previous edit ends.
		if (
			current.startLine < previousEndLine ||
			(current.startLine === previousEndLine && current.startCharacter < previousEndCharacter)
		) {
			return { ok: false, reason: "overlapping_edits" }
		}
		previousEndLine = current.endLine
		previousEndCharacter = current.endCharacter
	}
	return { ok: true }
}

// ---------------------------------------------------------------------------
// Admission (pre-effect) — F1/F2/F3
// ---------------------------------------------------------------------------

export type RevisionConditionalRefusal =
	| "subject_unavailable"
	| "subject_mismatch"
	| "authority_refused"
	| "proposal_invalid"
	| "stale_revision"

/** The observations admission composes. Authority is INCUMBENT, never new. */
export interface RevisionConditionalAdmissionObservation {
	/** The document is currently an open ordinary workspace text document. */
	readonly subjectAvailable: boolean
	/** Same URI AND same incarnation as the proposal names. */
	readonly subjectMatches: boolean
	/** Incumbent write-scope/approval authority admitted this mutation. */
	readonly authorityAdmitted: boolean
	/** `validateRevisionConditionalProposal(...).ok`. */
	readonly proposalValid: boolean
	/** The live buffer version observed at the effect boundary. */
	readonly versionAtEffect: number
}

export type RevisionConditionalAdmission =
	| { readonly admitted: true }
	| { readonly admitted: false; readonly refusal: RevisionConditionalRefusal }

/**
 * The single pure admission decision (F1 subject/authority conservation, F2
 * exact revision-conditional admission, F3 validated bounded proposal).
 *
 * Frozen refusal precedence:
 *   subject_unavailable > subject_mismatch > authority_refused >
 *   proposal_invalid > stale_revision > admitted.
 *
 * `stale_revision` is admitted-as-refusal ONLY when every other dimension is
 * satisfied and the live version no longer equals the expected baseline — the
 * expected revision is never silently replaced by the current one.
 */
export function decideRevisionConditionalAdmission(
	expectedVersion: number,
	observation: RevisionConditionalAdmissionObservation,
): RevisionConditionalAdmission {
	if (!observation.subjectAvailable) {
		return { admitted: false, refusal: "subject_unavailable" }
	}
	if (!observation.subjectMatches) {
		return { admitted: false, refusal: "subject_mismatch" }
	}
	if (!observation.authorityAdmitted) {
		return { admitted: false, refusal: "authority_refused" }
	}
	if (!observation.proposalValid) {
		return { admitted: false, refusal: "proposal_invalid" }
	}
	if (observation.versionAtEffect !== expectedVersion) {
		return { admitted: false, refusal: "stale_revision" }
	}
	return { admitted: true }
}

// ---------------------------------------------------------------------------
// Effect result classification — F5/F6
// ---------------------------------------------------------------------------

export type RevisionConditionalOutcome =
	| "committed"
	| "no_op"
	| "rejected_stale"
	| "rejected_refused"
	| "rejected_unknown"
	| "cancelled"
	| "indeterminate"
	| "unavailable"

/** The observations the result classifier composes. */
export interface RevisionConditionalEffectObservation {
	/** The admission decision above. */
	readonly admitted: boolean
	/** The refusal cause when `admitted` is false. */
	readonly refusal?: RevisionConditionalRefusal
	/** Cancellation observed BEFORE the effect was dispatched (pre-effect). */
	readonly cancelledBeforeEffect: boolean
	/** The effect primitive was actually invoked. */
	readonly effectDispatched: boolean
	/** The host's completion boolean (true = the guarded apply committed). */
	readonly hostAccepted: boolean
	/** The buffer content actually differs from the frozen baseline. */
	readonly contentChanged: boolean
	/** The acknowledgement was ambiguous (e.g. no correlated result). */
	readonly acknowledgementAmbiguous: boolean
	/** The receiving-side guard observed the model version moved at effect. */
	readonly versionMovedAtEffect: boolean
}

/**
 * The single pure result classifier (F5 nonmutation of pre-effect rejection,
 * F6 terminal truth). Frozen precedence:
 *
 *   not-admitted             -> rejected_stale | rejected_refused
 *   cancelledBeforeEffect    -> cancelled
 *   !effectDispatched        -> unavailable
 *   acknowledgementAmbiguous -> indeterminate
 *   hostAccepted && changed  -> committed
 *   hostAccepted && !changed -> no_op
 *   !hostAccepted && moved   -> rejected_stale
 *   !hostAccepted && !moved  -> rejected_unknown  (a boolean failure is NOT
 *                                                  automatically labelled stale)
 *
 * A committed effect (hostAccepted && contentChanged) is NOT relabelled by a
 * late cancellation: cancellation is a separate observation that only acts
 * before dispatch.
 */
export function classifyRevisionConditionalOutcome(
	observation: RevisionConditionalEffectObservation,
): RevisionConditionalOutcome {
	if (!observation.admitted) {
		return observation.refusal === "stale_revision" ? "rejected_stale" : "rejected_refused"
	}
	if (observation.cancelledBeforeEffect) {
		return "cancelled"
	}
	if (!observation.effectDispatched) {
		return "unavailable"
	}
	if (observation.acknowledgementAmbiguous) {
		return "indeterminate"
	}
	if (observation.hostAccepted) {
		return observation.contentChanged ? "committed" : "no_op"
	}
	// hostAccepted === false: a boolean failure has multiple causes.
	return observation.versionMovedAtEffect ? "rejected_stale" : "rejected_unknown"
}

// ============================================================================
// W2 — the single-document adapter over the host's guarded editor primitive
// ============================================================================

/**
 * The minimal host surface the adapter composes. A real `vscode.TextEditor`
 * implementation is supplied by
 * `revision-conditional-editor-mutation-vscode-host.ts`; the witness test
 * supplies a faithful in-process fixture that models the exact installed-host
 * guard (`MainThreadTextEditor.applyEdits` version check).
 *
 * The host is responsible for the RECEIVING-SIDE conditional effect. The
 * adapter supplies the caller's expected revision and verifies it is still the
 * live version in the SAME synchronous turn as the effect dispatch.
 */
export interface RevisionConditionalEditorHost {
	/** Whether the named document is a currently open ordinary workspace document. */
	readonly subjectAvailable: boolean
	/** Stable within-process identity distinguishing close/reopen/replace. */
	readonly documentIncarnation: string
	/** The live buffer URI (string form). */
	readonly documentUri: string
	/** The live buffer version (`TextDocument.version`). */
	readonly version: number
	/** The live buffer line count. */
	readonly lineCount: number
	/** A content digest of the live buffer (for the no-op distinction). */
	contentDigest(): string
	/**
	 * Dispatch the bounded edits through the host's guarded editor primitive.
	 * Resolves to the host completion boolean (true = the guarded apply
	 * committed). The host captures the live document version synchronously at
	 * dispatch and rejects (false) if the model version moved by apply time.
	 */
	applyEdits(edits: readonly RevisionConditionalEdit[]): Promise<boolean>
	/** Whether cancellation was observed before dispatch. */
	isCancelled(): boolean
}

export interface RevisionConditionalResult {
	readonly outcome: RevisionConditionalOutcome
	readonly refusal?: RevisionConditionalRefusal
	/** True only when a committed buffer change is demonstrated. */
	readonly committed: boolean
	/** The expected baseline the proposal froze (never silently changed). */
	readonly expectedVersion: number
	/** The live version observed at the effect boundary. */
	readonly versionAtEffect: number
}

/**
 * Apply ONE admitted proposal to ONE named document through the host's
 * revision-conditional editor primitive.
 *
 * The synchronous-turn discipline: the live version and incarnation are
 * re-read and compared to the proposal's frozen baseline in the SAME turn
 * immediately before `host.applyEdits(...)` — no `await` between the check and
 * the dispatch — so the version the host captures equals the expected baseline.
 * The host's own receiving-side guard closes the remaining window (between
 * version capture and apply).
 *
 * On any refusal the effect is NOT dispatched. There is no blind retry, no
 * rebase and no alternative route after a stale/indeterminate result.
 */
export async function applyRevisionConditionalEdit(
	host: RevisionConditionalEditorHost,
	proposal: RevisionConditionalProposal,
	authority: { readonly admitted: boolean },
): Promise<RevisionConditionalResult> {
	const validation = validateRevisionConditionalProposal(proposal, host.lineCount)
	const expectedVersion = proposal.expectedVersion
	const subjectMatches = host.documentUri === proposal.documentUri && host.documentIncarnation === proposal.documentIncarnation
	const versionAtEffect = host.version

	const admission = decideRevisionConditionalAdmission(expectedVersion, {
		subjectAvailable: host.subjectAvailable,
		subjectMatches,
		authorityAdmitted: authority.admitted,
		proposalValid: validation.ok,
		versionAtEffect,
	})

	if (!admission.admitted) {
		const outcome = classifyRevisionConditionalOutcome({
			admitted: false,
			refusal: admission.refusal,
			cancelledBeforeEffect: false,
			effectDispatched: false,
			hostAccepted: false,
			contentChanged: false,
			acknowledgementAmbiguous: false,
			versionMovedAtEffect: false,
		})
		return {
			outcome,
			refusal: admission.refusal,
			committed: false,
			expectedVersion,
			versionAtEffect,
		}
	}

	if (host.isCancelled()) {
		return {
			outcome: classifyRevisionConditionalOutcome({
				admitted: true,
				cancelledBeforeEffect: true,
				effectDispatched: false,
				hostAccepted: false,
				contentChanged: false,
				acknowledgementAmbiguous: false,
				versionMovedAtEffect: false,
			}),
			committed: false,
			expectedVersion,
			versionAtEffect,
		}
	}

	const digestBefore = host.contentDigest()
	const hostAccepted = await host.applyEdits(proposal.edits)
	const digestAfter = host.contentDigest()
	const contentChanged = digestAfter !== digestBefore
	const versionMovedAtEffect = host.version !== expectedVersion

	const outcome = classifyRevisionConditionalOutcome({
		admitted: true,
		cancelledBeforeEffect: false,
		effectDispatched: true,
		hostAccepted,
		contentChanged,
		acknowledgementAmbiguous: false,
		versionMovedAtEffect,
	})

	return {
		outcome,
		committed: outcome === "committed",
		expectedVersion,
		versionAtEffect,
	}
}
