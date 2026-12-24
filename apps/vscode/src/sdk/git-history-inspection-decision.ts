/**
 * ACT-CLINEMM-SDT-06-NATIVE-BOUNDED-GIT-HISTORY-INSPECTION-01
 *
 * The PURE admission / stop-conservation / terminal-classification relation
 * consumed by the bounded read-only Git-history inspection
 * (`git-history-inspection.ts`, the `inspect_git_history` tool).
 *
 * It is small and side-effect free so that (a) production uses the SAME
 * predicates/transition function rather than a parallel reference copy and (b)
 * the executable Dafny model
 * (`tools/formal-verification/verification/sdt06.bounded-git-history.dfy`)
 * mirrors the exact same operand forms, events, counters, ceilings and terminal
 * precedence.
 *
 * Frozen status precedence (highest first):
 *   refused(authority_unavailable) > cancelled >
 *   truncated(with the single first-observed truncatedBy cause) >
 *   no_changes > complete
 *
 * `complete`/`no_changes` therefore require an EXPLICITLY OBSERVED exhaustion
 * of the declared scope with NO malformed/missing object, NO budget/time cut,
 * NO lost authority and NO cancellation. An intentional protected-path
 * exclusion is NOT a failure and never invalidates completeness — but it also
 * never permits an exhaustive `no_changes` claim, because protected entries are
 * outside the admitted domain.
 */

/** The four closed operations of the one `inspect_git_history` tool. */
export type GitHistoryMode = "commit" | "history" | "ancestry" | "changes"

/** The closed terminal status vocabulary produced by classification. */
export type GitHistoryStatus =
	| "complete"
	| "truncated"
	| "no_changes"
	| "not_found"
	| "unsupported_input"
	| "refused"
	| "cancelled"

/** Why a bounded Git-history result is not exhaustive. `undefined` = exhaustive. */
export type GitHistoryTruncationCause =
	| "limit"
	| "parent_budget"
	| "record_budget"
	| "byte_budget"
	| "time_budget"
	| "output_budget"
	| "malformed_frame"
	| "missing_object"
	| "incomplete_graph"
	| "process_error"
	/** The declared scope was NOT observed to be exhausted. */
	| "incomplete"

/** The three-valued ancestry answer. `unknown` is never collapsed into `false`. */
export type GitHistoryAncestryVerdict = "true" | "false" | "unknown"

// ---------------------------------------------------------------------------
// F1 — closed request operands
// ---------------------------------------------------------------------------

/**
 * The closed form of a caller-supplied revision operand. A revision operand is
 * ONLY the literal token `HEAD` or a FULL hexadecimal object id of the
 * repository's ACTUAL object format; abbreviation, ref names, expressions
 * (`HEAD~1`, `^{}`, `@{…}`, `rev:path`), ranges, pathspec magic, a leading dash
 * and whitespace/control injection are all `rejected`.
 */
export type GitRevisionOperandForm = "omitted" | "head" | "full_oid" | "rejected"

/** The closed form of a caller-supplied root-relative directory operand. */
export type GitDirectoryOperandForm = "omitted" | "relative_literal" | "rejected"

/**
 * Classify a raw revision operand against the repo's ACTUAL object id length.
 * Hexadecimal is accepted in either case and normalised by
 * `normalizeRevisionOperand`.
 */
export function classifyRevisionOperand(raw: unknown, oidLength: number): GitRevisionOperandForm {
	if (raw === undefined) return "omitted"
	if (typeof raw !== "string") return "rejected"
	if (raw === "HEAD") return "head"
	const expected = oidLength === 64 ? 64 : 40
	if (raw.length !== expected) return "rejected"
	for (let i = 0; i < raw.length; i += 1) {
		const code = raw.charCodeAt(i)
		const isDigit = code >= 0x30 && code <= 0x39
		const isLower = code >= 0x61 && code <= 0x66
		const isUpper = code >= 0x41 && code <= 0x46
		if (!isDigit && !isLower && !isUpper) return "rejected"
	}
	return "full_oid"
}

/**
 * SHAPE-ONLY pre-dispatch precheck: admits only a literal `HEAD` token or a
 * hexadecimal run of an object-id length (40 or 64). It needs NO repository
 * observation, so an injected/abbreviated/expression operand is refused BEFORE
 * any native dispatch at all.
 */
export function classifyRevisionOperandShape(raw: unknown): GitRevisionOperandForm {
	if (raw === undefined) return "omitted"
	if (typeof raw !== "string") return "rejected"
	if (raw === "HEAD") return "head"
	const len = raw.length
	if (len !== 40 && len !== 64) return "rejected"
	for (let i = 0; i < len; i += 1) {
		const code = raw.charCodeAt(i)
		const isDigit = code >= 0x30 && code <= 0x39
		const isLower = code >= 0x61 && code <= 0x66
		const isUpper = code >= 0x41 && code <= 0x46
		if (!isDigit && !isLower && !isUpper) return "rejected"
	}
	return "full_oid"
}

/** Normalise an ADMITTED revision operand. `HEAD` stays `HEAD`; hex lowercases. */
export function normalizeRevisionOperand(raw: string): string {
	return raw === "HEAD" ? "HEAD" : raw.toLowerCase()
}

/**
 * Classify a caller-supplied directory operand. Only a literal relative POSIX
 * subtree path is admitted: no absolute path, no `..`/`.` segment, no `.git`
 * metadata selector, no backslash, no control character, no trailing slash and
 * no leading dash (a dash could be parsed as an option by a host that composed
 * it into argv — this host never does, and refuses it anyway).
 */
export function classifyDirectoryOperand(raw: unknown, maxChars: number): GitDirectoryOperandForm {
	if (raw === undefined) return "omitted"
	if (typeof raw !== "string") return "rejected"
	if (raw.length === 0 || raw.length > maxChars) return "rejected"
	if (raw.startsWith("/") || raw.endsWith("/")) return "rejected"
	for (let i = 0; i < raw.length; i += 1) {
		const code = raw.charCodeAt(i)
		if (code < 0x20 || code === 0x7f) return "rejected"
		if (code === 0x5c) return "rejected"
	}
	const segments = raw.split("/")
	for (const segment of segments) {
		if (segment.length === 0) return "rejected"
		if (segment === "." || segment === "..") return "rejected"
		if (segment === ".git") return "rejected"
		if (segment.startsWith("-")) return "rejected"
	}
	return "relative_literal"
}

// ---------------------------------------------------------------------------
// F2 — ancestry truth table
// ---------------------------------------------------------------------------

/**
 * The exact ancestry truth table over the ACTUAL native exit observation and
 * the observed completeness of the relevant graph.
 *
 * `zero`  — the native query SUCCEEDED with a positive path -> proved `true`.
 * `one`   — the native query SUCCEEDED with a negative answer -> `false` ONLY
 *           when the relevant graph is established complete; otherwise
 *           `unknown` (a shallow/partial boundary is not negative evidence).
 * `other` — spawn failure, signal, timeout, malformed output -> `unknown`.
 */
export function classifyAncestry(exit: "zero" | "one" | "other", graphComplete: boolean): GitHistoryAncestryVerdict {
	if (exit === "zero") return "true"
	if (exit === "one") return graphComplete ? "false" : "unknown"
	return "unknown"
}

/**
 * Positive membership witness: an explicit commit OBJECT is admitted into the
 * captured-HEAD-reachable committed history only on an OBSERVED positive
 * reachability answer. Any other answer refuses WITHOUT disclosing whether the
 * object exists (no side-channel existence oracle).
 */
export function membershipAdmitted(reachable: "yes" | "no" | "unknown"): boolean {
	return reachable === "yes"
}

// ---------------------------------------------------------------------------
// F3/F4 — bounded process / resource / stop conservation
// ---------------------------------------------------------------------------

/** Host-owned frozen ceilings (the caller can only narrow a row limit). */
export interface GitHistoryDecisionCeilings {
	/** Effective returned-row limit (1..host ceiling); never raised by the model. */
	readonly rowLimit: number
	readonly maxInvocations: number
	readonly maxExaminedRecords: number
	/** Aggregate charged stdout byte ceiling across the whole operation. */
	readonly maxAggregateBytes: number
	/** Ceiling on the serialized model-visible response, in UTF-8 bytes. */
	readonly maxOutputChars: number
	/** Reserved terminal-envelope bytes inside `maxOutputChars`. */
	readonly envelopeReserve: number
}

/** Monotone bounded counters plus observed-completion flags. */
export interface GitHistoryDecisionState {
	readonly invocations: number
	readonly readBytes: number
	readonly examinedRecords: number
	/** Rows admitted into the model-visible result. */
	readonly emittedRows: number
	readonly outputBytes: number
	/** Records parsed but excluded by the per-path disclosure boundary. */
	readonly filteredProtected: number
	readonly truncatedBy: GitHistoryTruncationCause | undefined
	readonly authorityLost: boolean
	readonly cancelled: boolean
	readonly exhausted: boolean
}

export const INITIAL_GIT_HISTORY_DECISION_STATE: GitHistoryDecisionState = Object.freeze({
	invocations: 0,
	readBytes: 0,
	examinedRecords: 0,
	emittedRows: 0,
	outputBytes: 0,
	filteredProtected: 0,
	truncatedBy: undefined,
	authorityLost: false,
	cancelled: false,
	exhausted: false,
})

/**
 * True once a terminal state has been selected (further events are absorbed).
 * SUCCESSFUL EXHAUSTION is a terminal state: once the declared scope was
 * observed exhausted, no later event may admit new work, disclose a row or
 * re-classify the outcome.
 */
export function isGitHistoryTerminal(state: GitHistoryDecisionState): boolean {
	return state.authorityLost || state.cancelled || state.truncatedBy !== undefined || state.exhausted
}

/** Abstract inspection events — observations only, never environment claims. */
export type GitHistoryDiscoveryEvent =
	| { readonly kind: "invocation_reserved" }
	| { readonly kind: "bytes_charged"; readonly cost: number }
	| { readonly kind: "record_examined" }
	| { readonly kind: "row_admitted"; readonly cost: number }
	| { readonly kind: "protected_excluded" }
	| { readonly kind: "parent_budget_cut" }
	| { readonly kind: "byte_budget" }
	| { readonly kind: "malformed_frame" }
	| { readonly kind: "missing_object" }
	| { readonly kind: "incomplete_graph" }
	| { readonly kind: "process_error" }
	| { readonly kind: "time_budget_cut" }
	| { readonly kind: "authority_loss" }
	| { readonly kind: "cancelled" }
	| { readonly kind: "exhausted" }

export interface GitHistoryStepResult {
	readonly state: GitHistoryDecisionState
	/** Whether the admission succeeded (for the reservation / charge / row events). */
	readonly admitted: boolean
	readonly cause?: GitHistoryTruncationCause
}

/**
 * The single pure transition function. It never admits work that would exceed a
 * frozen ceiling (it records the truthfully-corresponding cut cause instead),
 * and it absorbs every event after a terminal state has been selected.
 */
export function stepGitHistoryDiscovery(
	state: GitHistoryDecisionState,
	event: GitHistoryDiscoveryEvent,
	ceilings: GitHistoryDecisionCeilings,
): GitHistoryStepResult {
	// ACT-CLINEMM-SDT-06-C2 (F5): an observed authority loss is the ONE event
	// that is NEVER absorbed by an already-selected terminal outcome. A prior
	// completion, truncation, exhaustion or cancellation is DOMINATED by a
	// later observed authority/storage-identity loss, because a result produced
	// under lost authority may never be published. It latches permanently: once
	// `authorityLost` is true, no later event can revive or re-classify.
	if (event.kind === "authority_loss") {
		if (state.authorityLost) return { state, admitted: false }
		return { state: { ...state, authorityLost: true }, admitted: false }
	}
	if (isGitHistoryTerminal(state)) return { state, admitted: false }
	switch (event.kind) {
		case "invocation_reserved": {
			if (state.invocations >= ceilings.maxInvocations) {
				return { state: { ...state, truncatedBy: "incomplete" }, admitted: false, cause: "incomplete" }
			}
			return { state: { ...state, invocations: state.invocations + 1 }, admitted: true }
		}
		case "bytes_charged": {
			if (state.readBytes + event.cost > ceilings.maxAggregateBytes) {
				return { state: { ...state, truncatedBy: "byte_budget" }, admitted: false, cause: "byte_budget" }
			}
			return { state: { ...state, readBytes: state.readBytes + event.cost }, admitted: true }
		}
		case "record_examined": {
			if (state.examinedRecords >= ceilings.maxExaminedRecords) {
				return { state: { ...state, truncatedBy: "record_budget" }, admitted: false, cause: "record_budget" }
			}
			return { state: { ...state, examinedRecords: state.examinedRecords + 1 }, admitted: true }
		}
		case "row_admitted": {
			if (state.emittedRows >= ceilings.rowLimit) {
				return { state: { ...state, truncatedBy: "limit" }, admitted: false, cause: "limit" }
			}
			if (state.outputBytes + event.cost + ceilings.envelopeReserve > ceilings.maxOutputChars) {
				return { state: { ...state, truncatedBy: "output_budget" }, admitted: false, cause: "output_budget" }
			}
			return {
				state: {
					...state,
					emittedRows: state.emittedRows + 1,
					outputBytes: state.outputBytes + event.cost,
				},
				admitted: true,
			}
		}
		case "protected_excluded":
			return { state: { ...state, filteredProtected: state.filteredProtected + 1 }, admitted: false }
		case "parent_budget_cut":
			return { state: { ...state, truncatedBy: "parent_budget" }, admitted: false, cause: "parent_budget" }
		case "byte_budget":
			return { state: { ...state, truncatedBy: "byte_budget" }, admitted: false, cause: "byte_budget" }
		case "malformed_frame":
			return { state: { ...state, truncatedBy: "malformed_frame" }, admitted: false, cause: "malformed_frame" }
		case "missing_object":
			return { state: { ...state, truncatedBy: "missing_object" }, admitted: false, cause: "missing_object" }
		case "incomplete_graph":
			return { state: { ...state, truncatedBy: "incomplete_graph" }, admitted: false, cause: "incomplete_graph" }
		case "process_error":
			return { state: { ...state, truncatedBy: "process_error" }, admitted: false, cause: "process_error" }
		case "time_budget_cut":
			return { state: { ...state, truncatedBy: "time_budget" }, admitted: false, cause: "time_budget" }
		case "cancelled":
			return { state: { ...state, cancelled: true }, admitted: false }
		case "exhausted":
			return { state: { ...state, exhausted: true }, admitted: false }
	}
}

export interface GitHistoryClassification {
	readonly status: GitHistoryStatus
	readonly truncatedBy?: GitHistoryTruncationCause
	readonly reason?: "authority_unavailable" | "cancelled"
}

/**
 * The single pure terminal classification.
 *
 * `complete`/`no_changes` require an EXPLICITLY OBSERVED exhaustion
 * (`state.exhausted === true`). A state that was never observed to be exhausted
 * is reported as `truncated` with the dedicated `incomplete` cause — an honest
 * non-success, never a manufactured completeness.
 *
 * `no_changes` additionally requires that NO eligible record was excluded by
 * the disclosure boundary: a protected entry is outside the admitted domain and
 * is therefore never evidence of global absence.
 */
export function classifyGitHistory(state: GitHistoryDecisionState, mode: GitHistoryMode): GitHistoryClassification {
	if (state.authorityLost) return { status: "refused", reason: "authority_unavailable" }
	if (state.cancelled) return { status: "cancelled", reason: "cancelled" }
	if (state.truncatedBy !== undefined) return { status: "truncated", truncatedBy: state.truncatedBy }
	if (!state.exhausted) return { status: "truncated", truncatedBy: "incomplete" }
	if (mode === "changes" && state.emittedRows === 0 && state.filteredProtected === 0) {
		return { status: "no_changes" }
	}
	return { status: "complete" }
}

// ---------------------------------------------------------------------------
// F5 — final publication authority
// ---------------------------------------------------------------------------

/** The publication-boundary authority observation. */
export interface GitHistoryPublication {
	/** The host says the ORIGINAL binding is live and current. */
	readonly bindingCurrent: boolean
	/** The authorized root + requested subtree + every retained row path is permitted now. */
	readonly perimeterPermitted: boolean
}

/**
 * The FINAL PUBLICATION DECISION, applied synchronously after the awaited
 * kernel result and before finalization/return. An authority loss suppresses
 * EVERY accumulated row, identity and count — it never silently drops rows to
 * claim `no_changes`/`complete`, and it dominates prior cancellation/truncation.
 */
export function gitHistoryPublishPermitted(publication: GitHistoryPublication): boolean {
	return publication.bindingCurrent && publication.perimeterPermitted
}
