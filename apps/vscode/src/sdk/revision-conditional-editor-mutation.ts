/**
 * ACT-CLINEMM-SDT-02-C1-REVISION-CONDITIONAL-EDITOR-MUTATION-AUTHORITY-01
 * ACT-CLINEMM-SDT-02-C1-C1-CONCRETE-NATIVE-ADAPTER-AND-TEMPORAL-CORRESPONDENCE-CLOSURE-01
 *
 * THE REVISION-CONDITIONAL SINGLE-DOCUMENT EDITOR-BUFFER MUTATION SEAM.
 *
 * The C1-C1 successor FREEZES an explicit five-phase temporal contract and
 * replaces the C1 acknowledgement-time readback with the receiving-side guard:
 *
 *   1. proposal baseline  — the frozen identity (URL + incarnation) and buffer
 *                           version the bounded edit plan was validated against;
 *   2. dispatch           — incumbent authority + subject/version admission in
 *                           ONE synchronous turn, then ONE host call bound to
 *                           the frozen baseline (no await in between);
 *   3. receiving-side guard — the installed host's own version check at the
 *                           effect boundary (a qualified HOST PREMISE);
 *   4. acknowledgement    — the correlated result of that host operation:
 *                           `accepted`, `rejected`, or `ambiguous`;
 *   5. later readback     — a SEPARATE observation, explicitly labelled, never
 *                           a historical guard value and never a commit receipt.
 *
 * The C1 defect this closes: `versionMovedAtEffect = host.version !==
 * expectedVersion` was computed AFTER awaiting `applyEdits`. A successful edit
 * advances the version itself, so that field was acknowledgement-time state —
 * not the receiving-side guard observation — and it contradicted the model's own
 * `GuardedHost(hostAccepted ==> !versionMovedAtEffect)` premise.
 *
 * WHAT THE HOST SUPPLIES (installed VSCodium, MainThreadTextEditor.applyEdits):
 *   `if (this._model.getVersionId() !== versionId || !this._codeEditor) return
 *   false` — a RECEIVING-SIDE guard that rejects WITHOUT applying when the model
 *   version moved after the version captured at `editor.edit(...)` dispatch.
 *   That premise is established by installed-host source inspection and the
 *   concrete binding in `revision-conditional-editor-mutation-vscode-host.ts`.
 *   It is NOT established or re-derived by this module from later readback.
 *
 * WHAT THIS MODULE DOES NOT DO:
 *   - it does not save, does not touch the filesystem and never claims the
 *     buffer and the disk agree;
 *   - it does not register a formatter, a model-facing tool or a public wire;
 *   - it is INTERNAL and DEFAULT-INACTIVE (SDT-02 formatter integration stays
 *     HOLD until a trusted proposal route exists);
 *   - it does not modify the incumbent disk-writing edit path.
 *
 * The pure decision relation mirrors, case for case, the executable Dafny
 * successor model
 * `tools/formal-verification/verification/sdt02c1c1.revision-conditional-lifecycle.dfy`
 * and, for the C1-C2 source-closure delta, the narrow successor
 * `tools/formal-verification/verification/sdt02c1c2.revision-conditional-source-closure.dfy`.
 */

import { createHash } from "node:crypto"

// ============================================================================
// W1 — frozen logical transaction
// ============================================================================

/** A single bounded replacement against 0-based UTF-16 line/character positions. */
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
 * or replaced document from the prior one at the same URI.
 */
export interface RevisionConditionalProposal {
	readonly operationId: string
	readonly documentUri: string
	readonly documentIncarnation: string
	readonly expectedVersion: number
	readonly edits: readonly RevisionConditionalEdit[]
}

/** The immutable baseline bound from observation all the way to guarded effect. */
export interface RevisionConditionalBaseline {
	readonly documentUri: string
	readonly documentIncarnation: string
	readonly version: number
}

/**
 * The document EOL observed from the host. `unsupported` means the host could
 * not establish an exact EOL at the admitted boundary: the validated plan
 * change fact then stays UNKNOWN, and an accepted edit is never reported as a
 * known changing effect.
 */
export type RevisionConditionalDocumentEol = "lf" | "crlf" | "unsupported"

/** One atomic observation of the live editor buffer at a named boundary. */
export interface RevisionConditionalDocumentSnapshot extends RevisionConditionalBaseline {
	/** 0-based UTF-16 length of each line, in document order. */
	readonly lineLengths: readonly number[]
	/** The frozen buffer text of the same observation. */
	readonly text: string
	/**
	 * The host-observed EOL of the same observation. The host line model
	 * excludes EOL bytes, so the frozen text must be split by THIS sequence,
	 * never by a hard-coded "\n".
	 */
	readonly eol: RevisionConditionalDocumentEol
}

/** Host-owned frozen limits. The proposal author cannot raise them. */
export const REVISION_CONDITIONAL_LIMITS = {
	maxEdits: 256,
	maxNewTextCharsPerEdit: 1_000_000,
	maxTotalNewTextChars: 2_000_000,
	/** Finite document bound: a proposal cannot address a buffer beyond this. */
	maxLineCount: 2_000_000,
	/** Finite process-local operation-lifetime bound (fail-closed, no eviction). */
	maxTrackedOperations: 64,
} as const

export type ProposalValidationReason =
	| "too_many_edits"
	| "edit_text_too_large"
	| "total_text_too_large"
	| "document_too_large"
	| "range_out_of_bounds"
	| "overlapping_edits"
	| "ambiguous_insertion"
	| "unsupported_eol"
	| "malformed_edit"

export type ProposalValidation = { readonly ok: true } | { readonly ok: false; readonly reason: ProposalValidationReason }

function compareStart(a: RevisionConditionalEdit, b: RevisionConditionalEdit): number {
	if (a.startLine !== b.startLine) return a.startLine - b.startLine
	if (a.startCharacter !== b.startCharacter) return a.startCharacter - b.startCharacter
	if (a.endLine !== b.endLine) return a.endLine - b.endLine
	return a.endCharacter - b.endCharacter
}

/**
 * The validated bounded proposal predicate (C1-F3), evaluated against the
 * ACTUAL frozen UTF-16 line lengths of the selected baseline — not merely its
 * line count. Every rejection is exact: the host's own range normalization or
 * clamping is never accepted as a substitute for validating the original plan.
 *
 * `lineLengths[i]` is the 0-based UTF-16 length of line `i` of the frozen
 * snapshot. A proposal is valid only when every edit addresses an existing
 * line, every character offset lies within that line, no two edits overlap,
 * no two edits share a start position (an ambiguous same-position insertion
 * is refused rather than ordered arbitrarily), no edit introduces a CR (an
 * EOL change the host would silently normalize) and the host-owned caps hold.
 */
export function validateRevisionConditionalProposal(
	proposal: RevisionConditionalProposal,
	lineLengths: readonly number[],
): ProposalValidation {
	const lineCount = lineLengths.length
	if (lineCount > REVISION_CONDITIONAL_LIMITS.maxLineCount) {
		return { ok: false, reason: "document_too_large" }
	}
	if (proposal.edits.length > REVISION_CONDITIONAL_LIMITS.maxEdits) {
		return { ok: false, reason: "too_many_edits" }
	}
	let totalChars = 0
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
		if (edit.newText.includes("\r")) {
			return { ok: false, reason: "unsupported_eol" }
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
		const startLineLength = lineLengths[edit.startLine] as number
		const endLineLength = lineLengths[edit.endLine] as number
		if (edit.startCharacter > startLineLength || edit.endCharacter > endLineLength) {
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
	const ordered = [...proposal.edits].sort(compareStart)
	for (let i = 1; i < ordered.length; i++) {
		const previous = ordered[i - 1] as RevisionConditionalEdit
		const current = ordered[i] as RevisionConditionalEdit
		if (current.startLine === previous.startLine && current.startCharacter === previous.startCharacter) {
			return { ok: false, reason: "ambiguous_insertion" }
		}
		if (
			current.startLine < previous.endLine ||
			(current.startLine === previous.endLine && current.startCharacter < previous.endCharacter)
		) {
			return { ok: false, reason: "overlapping_edits" }
		}
	}
	return { ok: true }
}

// ---------------------------------------------------------------------------
// W2-B — exact line/EOL model and the validated plan change fact (C1-F6, C2-F4)
// ---------------------------------------------------------------------------

/** The host EOL sequence, or `undefined` when it cannot be established. */
function eolSequence(eol: RevisionConditionalDocumentEol): string | undefined {
	if (eol === "lf") return "\n"
	if (eol === "crlf") return "\r\n"
	return undefined
}

/**
 * Split the frozen baseline text by the EXACT host EOL sequence. `undefined`
 * when the text is not EOL-consistent (a lone LF inside a CRLF document, or a
 * CR inside an LF document): the host line model then cannot be matched
 * exactly and the plan change fact stays UNKNOWN.
 */
function splitByEol(text: string, eol: RevisionConditionalDocumentEol): string[] | undefined {
	const sequence = eolSequence(eol)
	if (sequence === undefined) return undefined
	const lines = text.split(sequence)
	if (sequence === "\r\n" && lines.some((line) => line.includes("\n") || line.includes("\r"))) return undefined
	if (sequence === "\n" && lines.some((line) => line.includes("\r"))) return undefined
	return lines
}

/**
 * The text the installed host actually inserts. The installed bundle
 * (`workbench.desktop.main.js`) normalizes inserted line endings to the
 * document EOL: `insertText.replace(/\r\n|\r|\n/g, eol)`. Validation already
 * refuses a `\r` in `newText`, so only LF needs normalizing here.
 */
function normalizeInsertedText(newText: string, eol: RevisionConditionalDocumentEol): string | undefined {
	const sequence = eolSequence(eol)
	if (sequence === undefined) return undefined
	return newText.replace(/\r\n|\r|\n/g, sequence)
}

/**
 * Apply a VALIDATED (non-overlapping, in-bounds) plan to the frozen baseline
 * text under the host's exact line/EOL semantics, from last edit to first so
 * earlier coordinates stay valid. Returns `undefined` when the plan cannot be
 * applied exactly — an UNESTABLISHED fact, never a guess.
 */
export function computePlannedResultLines(
	baselineText: string,
	eol: RevisionConditionalDocumentEol,
	edits: readonly RevisionConditionalEdit[],
): string[] | undefined {
	const sequence = eolSequence(eol)
	const lines = splitByEol(baselineText, eol)
	if (sequence === undefined || lines === undefined) return undefined
	const ordered = [...edits].sort(compareStart)
	for (let i = ordered.length - 1; i >= 0; i--) {
		const edit = ordered[i] as RevisionConditionalEdit
		const startLine = lines[edit.startLine]
		const endLine = lines[edit.endLine]
		if (startLine === undefined || endLine === undefined) return undefined
		if (edit.startCharacter > startLine.length || edit.endCharacter > endLine.length) return undefined
		const inserted = normalizeInsertedText(edit.newText, eol)
		if (inserted === undefined) return undefined
		const replaced = startLine.slice(0, edit.startCharacter) + inserted + endLine.slice(edit.endCharacter)
		lines.splice(edit.startLine, edit.endLine - edit.startLine + 1, ...replaced.split(sequence))
	}
	return lines
}

/** The three distinct validated plan change facts (C2-F4). */
export type RevisionConditionalPlanChange = "proven_no_change" | "proven_change" | "unknown"

/**
 * The exact validated plan change fact against the frozen snapshot under the
 * observed EOL. `proven_no_change` and `proven_change` are PROVEN facts;
 * `unknown` is unestablished and must never be projected to a known changing
 * effect just because the host accepted the edit.
 */
export function planChangeFact(
	baselineText: string,
	eol: RevisionConditionalDocumentEol,
	edits: readonly RevisionConditionalEdit[],
): RevisionConditionalPlanChange {
	const baselineLines = splitByEol(baselineText, eol)
	if (baselineLines === undefined) return "unknown"
	const result = computePlannedResultLines(baselineText, eol, edits)
	if (result === undefined) return "unknown"
	const identical = result.length === baselineLines.length && result.every((line, index) => line === baselineLines[index])
	return identical ? "proven_no_change" : "proven_change"
}

/**
 * Boolean view of the same fact under the given EOL (default LF for the
 * incumbent one-argument callers). `undefined` when the fact is not
 * established; the adapter uses `planChangeFact` directly so an unestablished
 * fact can never be read as "changing".
 */
export function isPlanNoOp(
	baselineText: string,
	edits: readonly RevisionConditionalEdit[],
	eol: RevisionConditionalDocumentEol = "lf",
): boolean | undefined {
	const fact = planChangeFact(baselineText, eol, edits)
	if (fact === "unknown") return undefined
	return fact === "proven_no_change"
}

// ---------------------------------------------------------------------------
// Admission (pre-dispatch) — C1-F1/F2/F3
// ---------------------------------------------------------------------------

export type RevisionConditionalRefusal =
	| "subject_unavailable"
	| "subject_mismatch"
	| "authority_refused"
	| "proposal_invalid"
	| "stale_revision"
	| "operation_identity_reused"
	| "operation_limit_reached"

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
	/** The live buffer version observed at the dispatch boundary. */
	readonly versionAtEffect: number
}

export type RevisionConditionalAdmission =
	| { readonly admitted: true }
	| { readonly admitted: false; readonly refusal: RevisionConditionalRefusal }

/**
 * The single pure admission decision (C1-F1 subject/authority conservation,
 * C1-F2 exact revision-conditional admission, C1-F3 validated bounded proposal).
 *
 * Frozen refusal precedence:
 *   subject_unavailable > subject_mismatch > authority_refused >
 *   proposal_invalid > stale_revision > admitted.
 *
 * `stale_revision` is produced ONLY from this exact pre-dispatch baseline
 * comparison — never from a later readback and never from a bare host `false`.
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
// Effect result classification — C1-F5/F6
// ---------------------------------------------------------------------------

export type RevisionConditionalOutcome =
	| "committed"
	| "no_op"
	| "accepted_change_unknown"
	| "rejected_stale"
	| "rejected_refused"
	| "rejected_unknown"
	| "cancelled"
	| "indeterminate"
	| "unavailable"

/**
 * A refusal the HOST made locally, BEFORE it invoked the native editor
 * primitive. It is an exact host observation of its own pre-dispatch check —
 * it is NOT a receiving-side guard observation and must never be reported as
 * one.
 */
export type RevisionConditionalLocalRefusal = "none" | "stale_before_native" | "subject_changed"

/**
 * Whether the native editor primitive was actually invoked. `unknown` when the
 * binding cannot observe it: a consumed adapter dispatch slot is not evidence
 * that the native call occurred.
 */
export type RevisionConditionalNativeInvocation = "invoked" | "not_invoked" | "unknown"

/**
 * The correlated result of the DISPATCHED host operation.
 *  - `accepted`  : the host reported the guarded apply committed;
 *  - `rejected`  : the host returned a definitive false for the dispatched call;
 *  - `ambiguous` : no correlated acknowledgement was obtained (e.g. an
 *                  exception after dispatch);
 *  - `none`      : nothing was dispatched.
 */
export type RevisionConditionalAcknowledgement = "accepted" | "rejected" | "ambiguous" | "none"

/**
 * The observations the result classifier composes. Every field is a
 * RECEIVING-SIDE observation; the classifier never reads a post-await
 * `host.version` and no field is derived from later readback.
 */
export interface RevisionConditionalEffectObservation {
	/** The admission decision above. */
	readonly admitted: boolean
	/** The refusal cause when `admitted` is false. */
	readonly refusal?: RevisionConditionalRefusal
	/** Cancellation observed BEFORE the effect was dispatched (pre-effect). */
	readonly cancelledBeforeEffect: boolean
	/** The effect primitive was actually invoked. */
	readonly dispatched: boolean
	/** The correlated host acknowledgement of that dispatch. */
	readonly acknowledgement: RevisionConditionalAcknowledgement
	/**
	 * True ONLY when the selected host contract establishes that the
	 * RECEIVING-SIDE version guard rejected the apply. A bare `false` from the
	 * host does NOT establish this, neither does a newer later readback, and a
	 * LOCAL pre-native refusal of the host binding is a different observation.
	 */
	readonly receivingGuardRejected: boolean
	/**
	 * The host's own LOCAL pre-native refusal, when it made one. `none`
	 * otherwise (including when the native call was made and rejected).
	 */
	readonly localRefusal: RevisionConditionalLocalRefusal
	/** The validated plan change fact: proven no-change, proven change, unknown. */
	readonly planChange: RevisionConditionalPlanChange
}

/**
 * The single pure result classifier (C1-F5 nonmutation of pre-effect
 * rejection, C1-F6 / C2-F3 / C2-F4 terminal epistemic truth). Frozen
 * precedence:
 *
 *   not-admitted                       -> rejected_stale | rejected_refused
 *   cancelledBeforeEffect              -> cancelled
 *   !dispatched                        -> unavailable
 *   localRefusal === stale_before_native -> rejected_stale  (typed pre-native)
 *   localRefusal === subject_changed     -> rejected_refused (typed pre-native)
 *   acknowledgement === "ambiguous"    -> indeterminate
 *   acknowledgement === "accepted"     -> proven_no_change  ? no_op
 *                                         proven_change     ? committed
 *                                         unknown           ? accepted_change_unknown
 *   acknowledgement === "rejected"     -> receivingGuardRejected
 *                                          ? rejected_stale : rejected_unknown
 *   acknowledgement === "none"         -> indeterminate  (defensive: dispatched
 *                                          with no correlated acknowledgement)
 *
 * A confirmed acceptance is NOT relabelled by a late cancellation, a later
 * readback change, or a missing later readback. A bare false acknowledgement
 * is NOT relabelled stale by a newer readback. A LOCAL pre-native refusal is
 * NOT a receiving-side guard rejection. An UNKNOWN plan change fact is NOT a
 * known changing effect.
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
	if (!observation.dispatched) {
		return "unavailable"
	}
	if (observation.localRefusal === "stale_before_native") {
		return "rejected_stale"
	}
	if (observation.localRefusal === "subject_changed") {
		return "rejected_refused"
	}
	if (observation.acknowledgement === "ambiguous") {
		return "indeterminate"
	}
	if (observation.acknowledgement === "accepted") {
		if (observation.planChange === "proven_no_change") return "no_op"
		if (observation.planChange === "proven_change") return "committed"
		return "accepted_change_unknown"
	}
	if (observation.acknowledgement === "rejected") {
		return observation.receivingGuardRejected ? "rejected_stale" : "rejected_unknown"
	}
	return "indeterminate"
}

// ============================================================================
// W1 (C2-F1) — immutable plan identity bound to the operation
// ============================================================================

/**
 * The immutable bounded plan. Frozen from the caller's proposal BEFORE any
 * `await`, so a mutable caller array/object can never change the meaning of an
 * already-validated operation across an await.
 */
export function freezeRevisionConditionalPlan(edits: readonly RevisionConditionalEdit[]): readonly RevisionConditionalEdit[] {
	return edits.map((edit) => ({
		startLine: edit.startLine,
		startCharacter: edit.startCharacter,
		endLine: edit.endLine,
		endCharacter: edit.endCharacter,
		newText: edit.newText,
	}))
}

/** The identity of one submitted plan, as the registry binds it. */
export interface RevisionConditionalPlanBinding {
	/** Canonical, bounded identity of the exact plan (see `planIdentityKey`). */
	readonly key: string
	/**
	 * False when the plan exceeded the bounded hashing caps: its identity then
	 * cannot be established, and a second submission for the same operation id
	 * is refused (fail-closed) rather than treated as the same plan.
	 */
	readonly bounded: boolean
}

/**
 * The canonical, UNAMBIGUOUS identity encoding of a bounded plan.
 *
 * Every field is length-prefixed or a decimal integer, so no delimiter can be
 * confused with content (the predecessor concatenated `uri|incarnation|
 * version`, where a `|` in a URI made two different subjects collide).
 *
 * ACT-CLINEMM-SDT-02-C2 W1 identity-encoding correction — EXACT UTF-16 code-unit
 * encoding. The predecessor hashed the length-framed canonical string as UTF-8.
 * A JavaScript string is a sequence of UTF-16 code units, and UTF-8 transcoding
 * of an UNPAIRED surrogate replaces it with U+FFFD — so two distinct plans whose
 * only difference is an unpaired surrogate (U+D800 vs U+D801) hashed to the SAME
 * digest. That is ENCODING NON-INJECTIVITY, not a SHA-256 collision.
 *
 * This version encodes the same length-framed canonical string to UTF-16LE
 * (two little-endian bytes per code unit), preserving EVERY code unit exactly —
 * including unpaired surrogates and astral surrogate pairs — before hashing, and
 * bumps the encoding domain to `sdt02c2.plan.v2` so a digest from the old lossy
 * domain can never be confused with a new one.
 *
 * Shape validation: a plan whose coordinates are not finite integers, or whose
 * replacement text is not a string, has NO establishable identity, so the
 * binding fails closed (`bounded: false`) instead of admitting a lossy digest.
 *
 * The encoding is hashed with SHA-256 only to bound registry retention: the
 * plan text can be up to the host caps, and a fixed 32-byte identity per
 * tracked operation keeps the registry storage bounded. COLLISION ASSUMPTION:
 * identity is plain string equality of the hex digest; SHA-256 is assumed
 * collision-resistant (no cryptographic-uniqueness theorem of plan equality is
 * claimed, and the digest is never treated as a proof of the plan's content).
 */
export function planIdentityKey(edits: readonly RevisionConditionalEdit[]): RevisionConditionalPlanBinding {
	const parts: string[] = [`sdt02c2.plan.v2`, `n${edits.length}`]
	let totalChars = 0
	let bounded = edits.length <= REVISION_CONDITIONAL_LIMITS.maxEdits
	for (const edit of edits) {
		// Exact scalar/coordinate shape: a non-finite or non-integer coordinate,
		// or a non-string replacement, cannot establish an exact plan identity.
		if (
			!Number.isInteger(edit.startLine) ||
			!Number.isInteger(edit.startCharacter) ||
			!Number.isInteger(edit.endLine) ||
			!Number.isInteger(edit.endCharacter) ||
			typeof edit.newText !== "string"
		) {
			bounded = false
			break
		}
		const text = edit.newText
		totalChars += text.length
		if (totalChars > REVISION_CONDITIONAL_LIMITS.maxTotalNewTextChars) bounded = false
		if (!bounded) break
		parts.push(
			`e${signed(edit.startLine)}:${signed(edit.startCharacter)}:${signed(edit.endLine)}:${signed(
				edit.endCharacter,
			)}:t${text.length}:${text}`,
		)
	}
	if (!bounded) return { key: "unbounded", bounded: false }
	// EXACT UTF-16LE code-unit encoding (identity-encoding correction).
	const canonical = parts.join(";")
	return { key: createHash("sha256").update(Buffer.from(canonical, "utf16le")).digest("hex"), bounded: true }
}

/**
 * ACT-CLINEMM-SDT-02-C2 W1 — freeze the ENTIRE operation envelope into a NEW
 * object detached from the caller BEFORE any asynchronous boundary.
 *
 * A caller that later mutates its own proposal object (or its edits array)
 * across the awaited provider / mutation boundary can no longer substitute the
 * trusted operation id, document URI, incarnation or expected revision that a
 * completed result and the registry record refer to. The frozen plan is already
 * an immutable copy; the scalar identity fields are copied by value.
 */
export function freezeRevisionConditionalEnvelope(proposal: RevisionConditionalProposal): RevisionConditionalProposal {
	return {
		operationId: proposal.operationId,
		documentUri: proposal.documentUri,
		documentIncarnation: proposal.documentIncarnation,
		expectedVersion: proposal.expectedVersion,
		edits: freezeRevisionConditionalPlan(proposal.edits),
	}
}

function signed(n: number): string {
	return Number.isFinite(n) ? String(n) : "nan"
}

/** The canonical, unambiguous identity of one frozen baseline. */
function baselineIdentityKey(baseline: RevisionConditionalBaseline): string {
	return JSON.stringify([baseline.documentUri, baseline.documentIncarnation, baseline.version])
}

// ============================================================================
// W2-B — the PRODUCTION operation lifecycle (C1-F4)
// ============================================================================

export type RevisionConditionalOperationState = "open" | "dispatched" | "terminal"

export interface RevisionConditionalResult {
	readonly operationId: string
	readonly outcome: RevisionConditionalOutcome
	readonly refusal?: RevisionConditionalRefusal
	/** True only when a confirmed accepted changing effect is demonstrated. */
	readonly committed: boolean
	/** The frozen baseline revision the proposal named (never silently changed). */
	readonly expectedVersion: number
	/** The revision observed at the dispatch boundary (or at refusal). */
	readonly versionAtDispatch: number
	/** The correlated acknowledgement dimension of the dispatch. */
	readonly dispatched: boolean
	readonly acknowledgement: RevisionConditionalAcknowledgement
	readonly receivingGuardRejected: boolean
	/** The host's own local pre-native refusal, `none` when it made none. */
	readonly localRefusal: RevisionConditionalLocalRefusal
	/**
	 * Whether the native editor primitive was invoked. `not_invoked` after a
	 * pre-dispatch refusal; `unknown` whenever it cannot be observed — a
	 * consumed adapter dispatch slot is never promoted to a native invocation.
	 */
	readonly nativeInvoked: RevisionConditionalNativeInvocation
	/** Host-owned correlated receipt when the host supplies one. */
	readonly receipt?: string
	/**
	 * A SEPARATE later readback observation. It is never a historical guard
	 * value and never a commit receipt; independent edits, undo or reopen may
	 * have intervened. Absent when no readback was obtained.
	 */
	readonly laterReadback?: RevisionConditionalLaterReadback
	/** True when this result is a replay of an already-terminal operation. */
	readonly duplicateObservation: boolean
}

/** The later-readback boundary: explicitly labelled, explicitly non-causal. */
export interface RevisionConditionalLaterReadback {
	readonly boundary: "later_readback"
	readonly documentUri: string
	readonly documentIncarnation: string
	readonly version: number
	readonly textEqualsBaseline: boolean
}

interface OperationRecord {
	readonly operationId: string
	readonly baselineKey: string
	/** Canonical identity of the EXACT validated plan this operation bound. */
	readonly planKey: string
	/** False when the bound plan's identity could not be established exactly. */
	readonly planBounded: boolean
	state: RevisionConditionalOperationState
	dispatchCount: number
	inflight?: Promise<RevisionConditionalResult>
	result?: RevisionConditionalResult
}

export type RevisionConditionalReservation =
	| { readonly kind: "new" }
	| { readonly kind: "duplicate_pending"; readonly inflight: Promise<RevisionConditionalResult> }
	| { readonly kind: "duplicate_terminal"; readonly result: RevisionConditionalResult }
	| { readonly kind: "identity_conflict" }
	| { readonly kind: "limit_reached" }

/**
 * The process-local, host-owned single-operation lifecycle.
 *
 * Guarantees for the declared PROCESS-LOCAL lifetime of the qualified
 * operation (no restart-wide exactly-once and no durable delivery):
 *  - RESERVATION happens before any asynchronous dispatch, so two concurrent
 *    calls for the same operation identity can never both reserve and invoke;
 *  - an operation that REACHED DISPATCH stays consumed even when the host
 *    rejected it or its acknowledgement was lost;
 *  - refused / cancelled / completed operations are TERMINAL and absorb every
 *    later observation by returning the recorded result;
 *  - an obsolete or reused identifier whose baseline differs from the admitted
 *    one is `identity_conflict` and can never reopen a retired operation;
 *  - the registry is BOUNDED and fails CLOSED at capacity — no blind identifier
 *    eviction could ever reauthorize a consumed operation.
 *
 * Independent operations (distinct identities) remain independent.
 */
export class RevisionConditionalOperationRegistry {
	private readonly records = new Map<string, OperationRecord>()
	private readonly maxOperations: number

	constructor(maxOperations: number = REVISION_CONDITIONAL_LIMITS.maxTrackedOperations) {
		this.maxOperations = maxOperations
	}

	size(): number {
		return this.records.size
	}

	stateOf(operationId: string): RevisionConditionalOperationState | undefined {
		return this.records.get(operationId)?.state
	}

	dispatchCountOf(operationId: string): number {
		return this.records.get(operationId)?.dispatchCount ?? 0
	}

	/**
	 * Reserve the single admitted identity. Synchronous by construction: no
	 * await may occur between reservation and dispatch.
	 *
	 * The operation id is bound to the EXACT frozen baseline AND the immutable
	 * validated plan identity. A same-id submission with a DIFFERENT plan is
	 * `identity_conflict` — whether the original operation is pending, terminal,
	 * rejected, indeterminate or cancelled — so a different plan can never
	 * dispatch again or inherit the original plan's receipt.
	 */
	reserve(
		operationId: string,
		baseline: RevisionConditionalBaseline,
		plan: RevisionConditionalPlanBinding,
	): RevisionConditionalReservation {
		const baselineKey = baselineIdentityKey(baseline)
		const existing = this.records.get(operationId)
		if (existing !== undefined) {
			// A plan whose identity could not be established is never treated as
			// the same plan: fail closed instead of replaying an unrelated receipt.
			if (!plan.bounded || !existing.planBounded) {
				return { kind: "identity_conflict" }
			}
			if (existing.baselineKey !== baselineKey || existing.planKey !== plan.key) {
				return { kind: "identity_conflict" }
			}
			if (existing.result !== undefined) {
				return { kind: "duplicate_terminal", result: existing.result }
			}
			if (existing.inflight !== undefined) {
				return { kind: "duplicate_pending", inflight: existing.inflight }
			}
			return { kind: "new" }
		}
		if (this.records.size >= this.maxOperations) {
			return { kind: "limit_reached" }
		}
		this.records.set(operationId, {
			operationId,
			baselineKey,
			planKey: plan.key,
			planBounded: plan.bounded,
			state: "open",
			dispatchCount: 0,
		})
		return { kind: "new" }
	}

	/** Record the in-flight promise so duplicate submits share it. */
	trackInflight(operationId: string, inflight: Promise<RevisionConditionalResult>): void {
		const record = this.records.get(operationId)
		if (record !== undefined && record.result === undefined) {
			record.inflight = inflight
		}
	}

	/**
	 * Consume the single dispatch slot. Returns false when the operation is not
	 * `open` — a terminal or already-dispatched operation can never dispatch
	 * again.
	 */
	consumeDispatch(operationId: string): boolean {
		const record = this.records.get(operationId)
		if (record === undefined || record.state !== "open") return false
		record.state = "dispatched"
		record.dispatchCount += 1
		return true
	}

	/** Enter the terminal phase with the epistemic truth. */
	complete(operationId: string, result: RevisionConditionalResult): void {
		const record = this.records.get(operationId)
		if (record === undefined) return
		record.state = "terminal"
		record.result = result
		record.inflight = undefined
	}
}

// ============================================================================
// W2-A — the single-document adapter over the host's guarded editor primitive
// ============================================================================

/**
 * The correlated result of ONE dispatched guarded host operation.
 *
 * `receivingGuardRejected` may be set ONLY by a host binding whose selected
 * contract establishes that the installed receiving-side guard rejected the
 * apply (the installed `MainThreadTextEditor.applyEdits` version check). A host
 * that cannot establish the cause leaves it absent — the adapter then reports
 * `rejected_unknown`, never `rejected_stale`.
 */
export interface RevisionConditionalHostDispatchResult {
	readonly acknowledgement: "accepted" | "rejected"
	/**
	 * True ONLY when the host contract POSITIVELY establishes that its
	 * receiving-side guard rejected the apply. A host's own LOCAL pre-native
	 * refusal is reported through `localRefusal` instead, and a bare `false`
	 * acknowledgement leaves this absent.
	 */
	readonly receivingGuardRejected?: boolean
	/**
	 * The host's own local refusal made BEFORE the native primitive was
	 * invoked. Absent or `"none"` means no local refusal was made.
	 */
	readonly localRefusal?: RevisionConditionalLocalRefusal
	/**
	 * Whether the host actually invoked its native editor primitive. Absent
	 * means the host cannot observe it — the adapter then reports `unknown`
	 * rather than promoting a consumed dispatch slot to a native invocation.
	 */
	readonly nativeInvoked?: boolean
	/** Host-owned correlated receipt, when the host supplies one. */
	readonly receipt?: string
}

/**
 * The minimal host surface the adapter composes. The concrete VS Code binding
 * is `revision-conditional-editor-mutation-vscode-host.ts`.
 *
 * The host owns the RECEIVING-SIDE conditional effect and the atomic
 * observation of the live buffer; the adapter owns admission, the frozen
 * baseline and the single dispatch.
 */
export interface RevisionConditionalEditorHost {
	/** Whether the bound document is currently an open ordinary workspace document. */
	readonly subjectAvailable: boolean
	/**
	 * ONE atomic observation of the live editor buffer at this boundary. The
	 * adapter treats it as the frozen baseline and never re-reads a newer
	 * version to replace it.
	 */
	snapshot(): RevisionConditionalDocumentSnapshot | undefined
	/**
	 * Dispatch the bounded edits through the host's guarded editor primitive,
	 * BOUND to the supplied baseline. Must reject without applying when the live
	 * version differs from `baseline.version`.
	 */
	applyEdits(
		baseline: RevisionConditionalBaseline,
		edits: readonly RevisionConditionalEdit[],
	): Promise<RevisionConditionalHostDispatchResult>
	/** Whether cancellation was observed before dispatch. */
	isCancelled(): boolean
}

/** Incumbent authority observation for this operation. */
export interface RevisionConditionalAuthority {
	readonly admitted: boolean
}

function terminalResult(
	proposal: RevisionConditionalProposal,
	versionAtDispatch: number,
	outcome: RevisionConditionalOutcome,
	extra: Partial<RevisionConditionalResult> = {},
): RevisionConditionalResult {
	return {
		operationId: proposal.operationId,
		outcome,
		committed: outcome === "committed",
		expectedVersion: proposal.expectedVersion,
		versionAtDispatch,
		dispatched: false,
		acknowledgement: "none",
		receivingGuardRejected: false,
		localRefusal: "none",
		nativeInvoked: "not_invoked",
		duplicateObservation: false,
		...extra,
	}
}

/**
 * Apply ONE admitted proposal to ONE named document through the host's
 * revision-conditional editor primitive, under the process-local operation
 * lifecycle in `registry`.
 *
 * Synchronous-turn discipline: the reservation, the baseline observation, the
 * admission decision and the `host.applyEdits(baseline, ...)` dispatch all
 * happen in the SAME synchronous turn — no `await` between the version
 * observation and the dispatch, so the version the host captures is the
 * proposal's frozen baseline. The host's own receiving-side guard closes the
 * remaining window (between its version capture and its apply).
 *
 * There is no blind retry, no rebase and no alternative route after a stale,
 * unknown or indeterminate result; the operation stays consumed.
 */
export async function applyRevisionConditionalEdit(
	registry: RevisionConditionalOperationRegistry,
	host: RevisionConditionalEditorHost,
	rawProposal: RevisionConditionalProposal,
	authority: RevisionConditionalAuthority,
): Promise<RevisionConditionalResult> {
	// ACT-CLINEMM-SDT-02-C2 W1 — freeze the ENTIRE operation envelope (trusted
	// operation id, document URI/incarnation, expected revision and the plan)
	// into a NEW object detached from the caller BEFORE any await. Every
	// post-await registry completion and result field below refers to THIS
	// captured identity, never to the caller's mutable proposal object.
	const proposal = freezeRevisionConditionalEnvelope(rawProposal)

	const baseline: RevisionConditionalBaseline = {
		documentUri: proposal.documentUri,
		documentIncarnation: proposal.documentIncarnation,
		version: proposal.expectedVersion,
	}

	// --- the IMMUTABLE plan and its canonical identity --------------------
	// Frozen from the captured envelope before any await: a caller that mutates
	// its array/objects later cannot change the meaning of this operation.
	const frozenEdits = freezeRevisionConditionalPlan(proposal.edits)
	const planBinding = planIdentityKey(frozenEdits)

	// --- reservation BEFORE any asynchronous dispatch ---------------------
	const reservation = registry.reserve(proposal.operationId, baseline, planBinding)
	if (reservation.kind === "duplicate_terminal") {
		return { ...reservation.result, duplicateObservation: true }
	}
	if (reservation.kind === "duplicate_pending") {
		const replayed = await reservation.inflight
		return { ...replayed, duplicateObservation: true }
	}
	if (reservation.kind === "identity_conflict") {
		return terminalResult(proposal, -1, "rejected_refused", { refusal: "operation_identity_reused" })
	}
	if (reservation.kind === "limit_reached") {
		return terminalResult(proposal, -1, "rejected_refused", { refusal: "operation_limit_reached" })
	}

	// --- ONE atomic baseline observation, same synchronous turn ----------
	const snapshot = host.subjectAvailable ? host.snapshot() : undefined
	const versionAtDispatch = snapshot !== undefined ? snapshot.version : -1
	const proposalValid =
		snapshot !== undefined &&
		validateRevisionConditionalProposal({ ...proposal, edits: frozenEdits }, snapshot.lineLengths).ok
	const subjectMatches =
		snapshot !== undefined &&
		snapshot.documentUri === proposal.documentUri &&
		snapshot.documentIncarnation === proposal.documentIncarnation

	const admission = decideRevisionConditionalAdmission(proposal.expectedVersion, {
		subjectAvailable: host.subjectAvailable && snapshot !== undefined,
		subjectMatches,
		authorityAdmitted: authority.admitted,
		proposalValid,
		versionAtEffect: versionAtDispatch,
	})

	if (!admission.admitted) {
		const outcome = classifyRevisionConditionalOutcome({
			admitted: false,
			refusal: admission.refusal,
			cancelledBeforeEffect: false,
			dispatched: false,
			acknowledgement: "none",
			receivingGuardRejected: false,
			localRefusal: "none",
			planChange: "unknown",
		})
		const result = terminalResult(proposal, versionAtDispatch, outcome, { refusal: admission.refusal })
		registry.complete(proposal.operationId, result)
		return result
	}

	if (host.isCancelled()) {
		const outcome = classifyRevisionConditionalOutcome({
			admitted: true,
			cancelledBeforeEffect: true,
			dispatched: false,
			acknowledgement: "none",
			receivingGuardRejected: false,
			localRefusal: "none",
			planChange: "unknown",
		})
		const result = terminalResult(proposal, versionAtDispatch, outcome)
		registry.complete(proposal.operationId, result)
		return result
	}

	// --- exact validated plan change fact under the OBSERVED EOL ----------
	// The fact is proven no-change / proven change / unknown. `unknown` is kept
	// as `unknown`: an accepted edit with an unestablished fact is never
	// reported as a known changing effect.
	const frozenText = snapshot !== undefined ? snapshot.text : ""
	const planChange: RevisionConditionalPlanChange =
		snapshot === undefined ? "unknown" : planChangeFact(frozenText, snapshot.eol, frozenEdits)

	// --- consume the SINGLE dispatch slot ---------------------------------
	if (!registry.consumeDispatch(proposal.operationId)) {
		const result = terminalResult(proposal, versionAtDispatch, "rejected_refused", {
			refusal: "operation_identity_reused",
		})
		registry.complete(proposal.operationId, result)
		return result
	}

	const dispatch = runGuardedDispatch(
		registry,
		host,
		proposal,
		baseline,
		frozenEdits,
		versionAtDispatch,
		frozenText,
		planChange,
	)
	registry.trackInflight(proposal.operationId, dispatch)
	return dispatch
}

/**
 * The single dispatched host operation. Created synchronously so that its
 * `host.applyEdits` call happens in the same turn as the admission decision.
 */
function runGuardedDispatch(
	registry: RevisionConditionalOperationRegistry,
	host: RevisionConditionalEditorHost,
	proposal: RevisionConditionalProposal,
	baseline: RevisionConditionalBaseline,
	frozenEdits: readonly RevisionConditionalEdit[],
	versionAtDispatch: number,
	frozenText: string,
	planChange: RevisionConditionalPlanChange,
): Promise<RevisionConditionalResult> {
	return (async (): Promise<RevisionConditionalResult> => {
		let acknowledgement: RevisionConditionalAcknowledgement = "none"
		let receivingGuardRejected = false
		let localRefusal: RevisionConditionalLocalRefusal = "none"
		let nativeInvoked: RevisionConditionalNativeInvocation = "unknown"
		let receipt: string | undefined
		try {
			// The SAME captured, validated, immutable plan that was bound to the
			// operation is dispatched — never a later mutable copy.
			const dispatchResult = await host.applyEdits(baseline, frozenEdits)
			acknowledgement = dispatchResult.acknowledgement
			receivingGuardRejected = dispatchResult.receivingGuardRejected === true
			localRefusal = dispatchResult.localRefusal ?? "none"
			nativeInvoked =
				dispatchResult.nativeInvoked === true
					? "invoked"
					: dispatchResult.nativeInvoked === false
						? "not_invoked"
						: "unknown"
			receipt = dispatchResult.receipt
		} catch {
			// An exception AFTER dispatch is not proof that no effect happened.
			acknowledgement = "ambiguous"
			receivingGuardRejected = false
			localRefusal = "none"
			nativeInvoked = "unknown"
		}

		const outcome = classifyRevisionConditionalOutcome({
			admitted: true,
			cancelledBeforeEffect: false,
			dispatched: true,
			acknowledgement,
			receivingGuardRejected,
			localRefusal,
			planChange,
		})

		// A SEPARATE later readback observation. It never changes the outcome and
		// a missing readback cannot downgrade a confirmed acceptance.
		let laterReadback: RevisionConditionalLaterReadback | undefined
		try {
			const later = host.subjectAvailable ? host.snapshot() : undefined
			if (later !== undefined) {
				laterReadback = {
					boundary: "later_readback",
					documentUri: later.documentUri,
					documentIncarnation: later.documentIncarnation,
					version: later.version,
					textEqualsBaseline: later.text === frozenText,
				}
			}
		} catch {
			laterReadback = undefined
		}

		const result: RevisionConditionalResult = {
			operationId: proposal.operationId,
			outcome,
			committed: outcome === "committed",
			expectedVersion: proposal.expectedVersion,
			versionAtDispatch,
			dispatched: true,
			acknowledgement,
			receivingGuardRejected,
			localRefusal,
			nativeInvoked,
			...(receipt !== undefined ? { receipt } : {}),
			...(laterReadback !== undefined ? { laterReadback } : {}),
			duplicateObservation: false,
		}
		registry.complete(proposal.operationId, result)
		return result
	})()
}
