/**
 * ACT-CLINEMM-AA-05-10-REPOSITORY-INSPECTION-WORKFLOW-QUALIFICATION-01
 *
 * A PURE, BOUNDED structured-data inspection kernel.
 *
 * WHY THIS EXISTS
 * ---------------
 * The live incident (ACT-CLINEMM-DHP-02-C3, ClineMM 4.1.26-90a2649c8) spent a
 * large part of its elapsed time in pending tool-approval cards. The recurring
 * inspection pattern was `run_commands` carrying a `python3 -c` / heredoc
 * script whose ENTIRE purpose was to read already-existing JSON: list keys,
 * count rows, print one record, show a bounded excerpt. The shell decision for
 * that request is a CORRECT ASK — arbitrary interpreter execution is not
 * structural inspection — and this ACT changes no shell decision.
 *
 * What was missing was a legitimate alternative: an operation that performs the
 * SAME bounded transformation over data the caller ALREADY holds.
 *
 * WHAT THIS KERNEL IS
 * -------------------
 * A bounded, deterministic, non-executable transformation of a JSON document
 * the caller SUPPLIES as text:
 *
 *   shape   — kind / key count / sorted key list / item count of a location
 *   count   — number of object keys, array items or string characters
 *   select  — exact dotted-path field selection (never an expression)
 *   record  — exact single-record match over an array by one exact field value
 *   excerpt — bounded compact text display of a location
 *
 * WHAT THIS KERNEL IS NOT (each one is an enforced boundary, not a comment)
 * ------------------------------------------------------------------------
 *  - It opens NO path, resolves NO reference, discovers NO resource: the only
 *    input data is the `content` string the caller passes in. There is no
 *    path, uri, ref, root or grant field anywhere in its request type.
 *  - It spawns NO subprocess, invokes NO program, contacts NO network and
 *    MUTATES NOTHING. Its imports are types only.
 *  - It is NOT an interpreter, NOT a shell surface and NOT an expression
 *    evaluator: the mode union is closed and every field selector is an EXACT
 *    key/index path. There is no `eval`, no `Function`, no template
 *    expansion, no regex, no predicate.
 *  - It is NOT an integrity verifier: it performs NO hashing and produces NO
 *    digest. A summary of projected, bounded or in-memory text is not evidence
 *    about an on-disk file and this module never claims otherwise.
 *  - It GRANTS NO AUTHORITY: data content, parsing success, review or
 *    diagnostics cannot authorize anything. The caller's existing authority —
 *    how the content was lawfully obtained — is what the operation rests on,
 *    and that authority is unchanged by the operation.
 *  - It DISCLOSES NOTHING NEW: the output is derived only from the caller's
 *    own input text and is bounded by an output budget.
 *
 * TRUTHFUL OUTCOMES
 * -----------------
 * `complete`, `truncated`, `malformed`, `missing`, `ambiguous`, `unsupported`
 * and `refused` are DISTINCT. A truncated display is never reported as a
 * complete value; an absent location is never reported as an empty one; an
 * ambiguous record match is never resolved by picking the first candidate.
 */

/** Closed mode union. Adding a member is a deliberate API change. */
export type StructuredInspectionMode = "shape" | "count" | "select" | "record" | "excerpt"

export const STRUCTURED_INSPECTION_MODES: readonly StructuredInspectionMode[] = ["shape", "count", "select", "record", "excerpt"]

/** JSON kind of an inspected value. */
export type StructuredInspectionKind = "object" | "array" | "string" | "number" | "boolean" | "null"

/** Truthful terminal status. */
export type StructuredInspectionStatus =
	/** The requested transformation completed and the output is whole. */
	| "complete"
	/** The requested transformation completed but the display was bounded. */
	| "truncated"
	/** The supplied text is not JSON (RFC 8259) — no data was produced. */
	| "malformed"
	/** The location / field / record does not exist. */
	| "missing"
	/** More than one candidate matched an exact single-record match. */
	| "ambiguous"
	/** The mode or the located value's kind cannot serve the request. */
	| "unsupported"
	/** The request itself was refused before any data work (budget, shape). */
	| "refused"

/** Stable reason codes. Never a free-text guess. */
export type StructuredInspectionReason =
	| "none"
	| "content_empty"
	| "content_over_budget"
	| "request_invalid"
	| "malformed_json"
	| "location_not_found"
	| "field_not_found"
	| "record_not_found"
	| "record_ambiguous"
	| "mode_unsupported_for_kind"
	| "output_budget_exceeded"

/** Bounded limits. Every one of them is enforced below. */
export interface StructuredInspectionLimits {
	readonly maxInputChars: number
	readonly maxOutputChars: number
	readonly maxSelectedFields: number
	readonly maxLocationDepth: number
	readonly maxRecordScan: number
}

export const DEFAULT_STRUCTURED_INSPECTION_LIMITS: StructuredInspectionLimits = {
	maxInputChars: 262_144,
	maxOutputChars: 4_096,
	maxSelectedFields: 32,
	maxLocationDepth: 12,
	maxRecordScan: 4_096,
}

/**
 * A location inside the document: an exact key (string) or array index
 * (number) per step. It is NOT a path on any filesystem and it resolves
 * against the supplied document only.
 */
export type StructuredLocationStep = string | number

export interface StructuredInspectionRequest {
	/** Caller occurrence identity for this pure operation. */
	readonly operationId: string
	/** The JSON text the caller already holds. The ONLY data input. */
	readonly content: string
	readonly mode: StructuredInspectionMode
	/** Exact location inside the document (default: the document root). */
	readonly location?: readonly StructuredLocationStep[]
	/** `select`: exact dotted field paths, resolved from `location`. */
	readonly fields?: readonly string[]
	/** `record`: the single exact field→value match over the array at `location`. */
	readonly match?: { readonly field: string; readonly value: string }
}

export interface StructuredInspectionShape {
	readonly kind: StructuredInspectionKind
	/** Object key count, when the value is an object. */
	readonly keyCount?: number
	/** Sorted object keys (bounded; see `keysTruncated`). */
	readonly keys?: readonly string[]
	readonly keysTruncated?: boolean
	/** Array item count, when the value is an array. */
	readonly itemCount?: number
	/** String character count, when the value is a string. */
	readonly charCount?: number
}

export interface StructuredInspectionField {
	readonly field: string
	readonly outcome: "present" | "absent"
	/** Bounded display text of the value, when present. */
	readonly value?: string
	readonly valueTruncated?: boolean
}

export interface StructuredInspectionResult {
	readonly operationId: string
	readonly mode: StructuredInspectionMode
	readonly status: StructuredInspectionStatus
	readonly reason: StructuredInspectionReason
	/** Total characters emitted in the product fields. */
	readonly emittedChars: number
	readonly truncated: boolean
	/**
	 * Explicit statement of the data scope this result was derived from. It is
	 * always the caller's own supplied text — this operation never reaches any
	 * resource of its own.
	 */
	readonly dataScope: "caller_supplied_content_only"
	/** `shape` (and `count`, `select`, `record`, `excerpt` when located). */
	readonly shape?: StructuredInspectionShape
	/** `count`. */
	readonly count?: number
	/** `select`. */
	readonly fields?: readonly StructuredInspectionField[]
	/** `record`: the single matched record, bounded-displayed. */
	readonly record?: string
	readonly recordTruncated?: boolean
	/** `excerpt`: bounded compact text display of the located value. */
	readonly excerpt?: string
}

function kindOf(value: unknown): StructuredInspectionKind {
	if (value === null) return "null"
	if (Array.isArray(value)) return "array"
	switch (typeof value) {
		case "string":
			return "string"
		case "number":
			return "number"
		case "boolean":
			return "boolean"
		default:
			return "object"
	}
}

/** Deterministic compact serialization. Never throws on a JSON value. */
function compact(value: unknown): string {
	try {
		return JSON.stringify(value) ?? "null"
	} catch {
		return "null"
	}
}

/** Bounded display of one value: an explicit truncation marker, never a silent cut. */
function boundedDisplay(value: unknown, budget: number): { text: string; truncated: boolean } {
	const text = compact(value)
	if (text.length <= budget) {
		return { text, truncated: false }
	}
	return { text: text.slice(0, Math.max(0, budget)), truncated: true }
}

function resolveLocation(
	root: unknown,
	location: readonly StructuredLocationStep[] | undefined,
	maxDepth: number,
): { found: true; value: unknown } | { found: false } {
	if (location === undefined || location.length === 0) {
		return { found: true, value: root }
	}
	if (location.length > maxDepth) {
		return { found: false }
	}
	let current: unknown = root
	for (const step of location) {
		if (typeof step === "number") {
			if (!Array.isArray(current)) return { found: false }
			if (!Number.isInteger(step) || step < 0 || step >= current.length) return { found: false }
			current = current[step]
			continue
		}
		if (typeof step !== "string") return { found: false }
		if (kindOf(current) !== "object") return { found: false }
		const record = current as Record<string, unknown>
		if (!Object.prototype.hasOwnProperty.call(record, step)) return { found: false }
		current = record[step]
	}
	return { found: true, value: current }
}

/** Exact dotted-path lookup. A dotted path is a sequence of exact keys; no expression. */
function resolveDotted(
	root: unknown,
	path: string,
	maxDepth: number,
): { found: true; value: unknown } | { found: false } {
	if (path.length === 0) return { found: false }
	const steps = path.split(".")
	if (steps.length > maxDepth) return { found: false }
	let current: unknown = root
	for (const step of steps) {
		if (kindOf(current) !== "object") return { found: false }
		const record = current as Record<string, unknown>
		if (!Object.prototype.hasOwnProperty.call(record, step)) return { found: false }
		current = record[step]
	}
	return { found: true, value: current }
}

/**
 * `shape` is itself bounded: the key list is capped so that a wide object can
 * never turn a shape request into unbounded disclosure. `keysTruncated` states
 * honestly that the list shown is not the whole key set.
 */
const MAX_SHAPE_KEYS = 128

function buildShape(value: unknown, kind: StructuredInspectionKind): StructuredInspectionShape {
	if (kind === "array") {
		return { kind, itemCount: (value as unknown[]).length }
	}
	if (kind === "string") {
		return { kind, charCount: (value as string).length }
	}
	if (kind === "object") {
		const keys = Object.keys(value as Record<string, unknown>).sort()
		const shown = keys.slice(0, MAX_SHAPE_KEYS)
		return {
			kind,
			keyCount: keys.length,
			keys: shown,
			...(shown.length < keys.length ? { keysTruncated: true } : {}),
		}
	}
	return { kind }
}

function refused(
	operationId: string,
	mode: StructuredInspectionMode,
	reason: StructuredInspectionReason,
): StructuredInspectionResult {
	return {
		operationId,
		mode,
		status: "refused",
		reason,
		emittedChars: 0,
		truncated: false,
		dataScope: "caller_supplied_content_only",
	}
}

function failure(
	operationId: string,
	mode: StructuredInspectionMode,
	status: "malformed" | "missing" | "ambiguous" | "unsupported",
	reason: StructuredInspectionReason,
	shape?: StructuredInspectionShape,
): StructuredInspectionResult {
	return {
		operationId,
		mode,
		status,
		reason,
		emittedChars: 0,
		truncated: false,
		dataScope: "caller_supplied_content_only",
		...(shape === undefined ? {} : { shape }),
	}
}

/**
 * The pure entry point. Deterministic: the same request over the same content
 * always yields the same result, and no global, environment, clock, filesystem
 * or process state participates.
 */
export function runStructuredDataInspection(
	request: StructuredInspectionRequest,
	limits: StructuredInspectionLimits = DEFAULT_STRUCTURED_INSPECTION_LIMITS,
): StructuredInspectionResult {
	const { operationId, mode } = request

	if (typeof request.content !== "string" || request.content.length === 0) {
		return refused(operationId, mode, "content_empty")
	}
	if (request.content.length > limits.maxInputChars) {
		return refused(operationId, mode, "content_over_budget")
	}
	if (!STRUCTURED_INSPECTION_MODES.includes(mode)) {
		return refused(operationId, mode, "request_invalid")
	}
	if (request.fields !== undefined && request.fields.length > limits.maxSelectedFields) {
		return refused(operationId, mode, "request_invalid")
	}

	let root: unknown
	try {
		root = JSON.parse(request.content)
	} catch {
		return failure(operationId, mode, "malformed", "malformed_json")
	}

	const located = resolveLocation(root, request.location, limits.maxLocationDepth)
	if (!located.found) {
		return failure(operationId, mode, "missing", "location_not_found")
	}
	const value = located.value
	const kind = kindOf(value)

	if (mode === "shape") {
		const shape = buildShape(value, kind)
		const keysText = shape.keys === undefined ? "" : compact(shape.keys)
		if (keysText.length > limits.maxOutputChars) {
			return failure(operationId, mode, "unsupported", "output_budget_exceeded", shape)
		}
		const keysTruncated = shape.keysTruncated === true
		return {
			operationId,
			mode,
			status: keysTruncated ? "truncated" : "complete",
			reason: "none",
			emittedChars: keysText.length,
			truncated: keysTruncated,
			dataScope: "caller_supplied_content_only",
			shape,
		}
	}

	if (mode === "count") {
		const shape = buildShape(value, kind)
		const count = shape.keyCount ?? shape.itemCount ?? shape.charCount
		if (count === undefined) {
			return failure(operationId, mode, "unsupported", "mode_unsupported_for_kind", shape)
		}
		return {
			operationId,
			mode,
			status: "complete",
			reason: "none",
			emittedChars: String(count).length,
			truncated: false,
			dataScope: "caller_supplied_content_only",
			shape,
			count,
		}
	}

	if (mode === "select") {
		const requested = request.fields ?? []
		if (requested.length === 0) {
			return refused(operationId, mode, "request_invalid")
		}
		const perFieldBudget = Math.max(32, Math.floor(limits.maxOutputChars / requested.length))
		const fields: StructuredInspectionField[] = []
		let emitted = 0
		let anyAbsent = false
		let anyTruncated = false
		for (const field of requested) {
			const hit = resolveDotted(value, field, limits.maxLocationDepth)
			if (!hit.found) {
				anyAbsent = true
				fields.push({ field, outcome: "absent" })
				continue
			}
			const display = boundedDisplay(hit.value, perFieldBudget)
			anyTruncated = anyTruncated || display.truncated
			emitted += display.text.length
			fields.push({
				field,
				outcome: "present",
				value: display.text,
				...(display.truncated ? { valueTruncated: true } : {}),
			})
		}
		if (emitted > limits.maxOutputChars) {
			return failure(operationId, mode, "unsupported", "output_budget_exceeded")
		}
		const status: StructuredInspectionStatus = anyAbsent ? "missing" : anyTruncated ? "truncated" : "complete"
		return {
			operationId,
			mode,
			status,
			reason: anyAbsent ? "field_not_found" : "none",
			emittedChars: emitted,
			truncated: anyTruncated,
			dataScope: "caller_supplied_content_only",
			shape: buildShape(value, kind),
			fields,
		}
	}

	if (mode === "record") {
		const match = request.match
		if (match === undefined || match.field.length === 0) {
			return refused(operationId, mode, "request_invalid")
		}
		if (kind !== "array") {
			return failure(operationId, mode, "unsupported", "mode_unsupported_for_kind", buildShape(value, kind))
		}
		const items = value as unknown[]
		const scanLimit = Math.min(items.length, limits.maxRecordScan)
		const hits: unknown[] = []
		for (let index = 0; index < scanLimit; index += 1) {
			const candidate = items[index]
			if (kindOf(candidate) !== "object") continue
			const recordValue = (candidate as Record<string, unknown>)[match.field]
			if (typeof recordValue !== "string" && typeof recordValue !== "number" && typeof recordValue !== "boolean") {
				continue
			}
			if (String(recordValue) === match.value) hits.push(candidate)
		}
		if (hits.length === 0) {
			// A bounded scan that did not reach the end cannot claim absence.
			if (scanLimit < items.length) {
				return failure(operationId, mode, "unsupported", "output_budget_exceeded")
			}
			return failure(operationId, mode, "missing", "record_not_found", buildShape(value, kind))
		}
		if (hits.length > 1) {
			return failure(operationId, mode, "ambiguous", "record_ambiguous", buildShape(value, kind))
		}
		const display = boundedDisplay(hits[0], limits.maxOutputChars)
		return {
			operationId,
			mode,
			status: display.truncated ? "truncated" : "complete",
			reason: "none",
			emittedChars: display.text.length,
			truncated: display.truncated,
			dataScope: "caller_supplied_content_only",
			shape: buildShape(value, kind),
			record: display.text,
			...(display.truncated ? { recordTruncated: true } : {}),
		}
	}

	// mode === "excerpt"
	const display = boundedDisplay(value, limits.maxOutputChars)
	return {
		operationId,
		mode,
		status: display.truncated ? "truncated" : "complete",
		reason: "none",
		emittedChars: display.text.length,
		truncated: display.truncated,
		dataScope: "caller_supplied_content_only",
		shape: buildShape(value, kind),
		excerpt: display.text,
	}
}
