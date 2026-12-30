/**
 * ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01
 *
 * Host-owned, occurrence-bound admission binding for the deterministic
 * Prompt Admission Gate.
 *
 * Two call sites share ONE authority (the compiled Elm kernel through
 * `prompt-work-scope-admission.ts`):
 *
 *   1. PRIMARY — `evaluateFreshLocalTaskPromptAdmission` at the earliest
 *      local fresh-task ingress BEFORE fence advance, destructive task
 *      replacement, identity allocation, provider/session start and TWL.
 *   2. BOUNDARY — `consumePromptWorkScopeAdmissionForHostStart` at the common
 *      local host-start boundary immediately before TWL attach. It consumes
 *      the bound decision for the allocated session ONCE. A missing binding
 *      re-runs the SAME authority on the exact start bytes; a substituted or
 *      stale binding does NOT transfer its verdict.
 *
 * No second policy exists here.
 */

import { createHash } from "node:crypto"
import {
	hasStructuredActEnvelope,
	invokePromptWorkScopeAdmission,
	nextPromptWorkScopeOccurrenceId,
	type PromptWorkScopeAdmissionOutcome,
	type PromptWorkScopeVerdict,
} from "./prompt-work-scope-admission"

export interface PromptWorkScopeAdmissionGrant {
	readonly occurrenceId: string
	readonly verdict: PromptWorkScopeVerdict
	readonly reasonCode: string
	readonly suggestionCode: string
	readonly structured: boolean
}

export type PromptWorkScopeStartAdmission =
	| { readonly kind: "admit"; readonly grant: PromptWorkScopeAdmissionGrant; readonly source: "bound" | "boundary_evaluated" }
	| { readonly kind: "refuse"; readonly reason: string; readonly verdict: PromptWorkScopeVerdict | null }
	| { readonly kind: "not_applicable" }

interface BoundAdmission {
	readonly occurrenceId: string
	readonly promptSha256: string
	readonly verdict: PromptWorkScopeVerdict
	readonly reasonCode: string
	readonly suggestionCode: string
	readonly structured: boolean
	consumed: boolean
}

const _bindings = new Map<string, BoundAdmission>()

let _refusalCount = 0
let _admissionCount = 0

function sha256(value: string): string {
	return createHash("sha256").update(value, "utf8").digest("hex")
}

function isRejectVerdict(verdict: PromptWorkScopeVerdict): boolean {
	return verdict === "REJECT_OVERSCOPED" || verdict === "REJECT_INVALID_ACT"
}

export interface FreshLocalEvaluation {
	readonly kind: "admit" | "refuse"
	readonly grant: PromptWorkScopeAdmissionGrant | null
	readonly refusalReason: string | null
	readonly occurrenceId: string
}

function outcomeToEvaluation(outcome: PromptWorkScopeAdmissionOutcome, structuredRequest: boolean): FreshLocalEvaluation {
	if (outcome.kind === "structured_failure") {
		// Structured request + unavailable/malformed kernel ⇒ fail CLOSED.
		// Ordinary prose keeps the incumbent path.
		if (structuredRequest) {
			_refusalCount++
			return {
				kind: "refuse",
				grant: null,
				refusalReason: "admission_unavailable",
				occurrenceId: outcome.occurrenceId,
			}
		}
		_admissionCount++
		return {
			kind: "admit",
			grant: {
				occurrenceId: outcome.occurrenceId,
				verdict: "ADMIT_INCUMBENT",
				reasonCode: "incumbent_kernel_unavailable",
				suggestionCode: "none",
				structured: false,
			},
			refusalReason: null,
			occurrenceId: outcome.occurrenceId,
		}
	}
	if (isRejectVerdict(outcome.verdict)) {
		_refusalCount++
		return {
			kind: "refuse",
			grant: null,
			refusalReason: outcome.reasonCode,
			occurrenceId: outcome.occurrenceId,
		}
	}
	_admissionCount++
	return {
		kind: "admit",
		grant: {
			occurrenceId: outcome.occurrenceId,
			verdict: outcome.verdict,
			reasonCode: outcome.reasonCode,
			suggestionCode: outcome.suggestionCode,
			structured: outcome.structured,
		},
		refusalReason: null,
		occurrenceId: outcome.occurrenceId,
	}
}

/**
 * PRIMARY admission evaluation for one fresh local task prompt. Exactly one
 * bounded local kernel call; no provider call, no command, no filesystem scan.
 */
export async function evaluateFreshLocalTaskPromptAdmission(prompt: string): Promise<FreshLocalEvaluation> {
	const structuredRequest = hasStructuredActEnvelope(prompt)
	const occurrenceId = nextPromptWorkScopeOccurrenceId("pag-fresh")
	const outcome = await invokePromptWorkScopeAdmission({
		occurrenceId,
		lifecycle: "fresh_local",
		prompt,
		structuredRequest,
	})
	return outcomeToEvaluation(outcome, structuredRequest)
}

/**
 * Bind an admitted decision to the allocated session id. The bound decision is
 * consumed exactly once at the host-start boundary.
 */
export function bindPromptWorkScopeAdmissionForSession(
	sessionId: string,
	prompt: string,
	grant: PromptWorkScopeAdmissionGrant,
): void {
	const trimmed = sessionId.trim()
	if (trimmed.length === 0) return
	_bindings.set(trimmed, {
		occurrenceId: grant.occurrenceId,
		promptSha256: sha256(prompt),
		verdict: grant.verdict,
		reasonCode: grant.reasonCode,
		suggestionCode: grant.suggestionCode,
		structured: grant.structured,
		consumed: false,
	})
}

/**
 * BOUNDARY enforcement. Called at the common local fresh host-start boundary
 * with the exact start prompt bytes. Returns `not_applicable` for non-fresh
 * starts (restore / resume / no prompt) — those lifecycles are never
 * reclassified as new ACTs.
 */
export async function consumePromptWorkScopeAdmissionForHostStart(input: {
	readonly sessionId: string | undefined
	readonly prompt: string | undefined
}): Promise<PromptWorkScopeStartAdmission> {
	const sessionId = input.sessionId?.trim() ?? ""
	const prompt = typeof input.prompt === "string" ? input.prompt : ""
	if (sessionId.length === 0 || prompt.trim().length === 0) {
		return { kind: "not_applicable" }
	}
	const promptDigest = sha256(prompt)
	const bound = _bindings.get(sessionId)
	if (bound && !bound.consumed && bound.promptSha256 === promptDigest) {
		bound.consumed = true
		_bindings.delete(sessionId)
		if (isRejectVerdict(bound.verdict)) {
			_refusalCount++
			return { kind: "refuse", reason: bound.reasonCode, verdict: bound.verdict }
		}
		return {
			kind: "admit",
			grant: {
				occurrenceId: bound.occurrenceId,
				verdict: bound.verdict,
				reasonCode: bound.reasonCode,
				suggestionCode: bound.suggestionCode,
				structured: bound.structured,
			},
			source: "bound",
		}
	}
	// Stale (already consumed) or substituted (different bytes) or absent
	// binding: NO verdict transfer. Consult the SAME authority on the exact
	// bytes at this boundary.
	if (bound) _bindings.delete(sessionId)
	const structuredRequest = hasStructuredActEnvelope(prompt)
	const overview = await invokePromptWorkScopeAdmission({
		occurrenceId: nextPromptWorkScopeOccurrenceId("pag-boundary"),
		lifecycle: "fresh_local",
		prompt,
		structuredRequest,
	})
	const evaluation = outcomeToEvaluation(overview, structuredRequest)
	if (evaluation.kind === "refuse") {
		return {
			kind: "refuse",
			reason: evaluation.refusalReason ?? "admission_refused",
			verdict: structuredRequest ? "REJECT_INVALID_ACT" : null,
		}
	}
	return {
		kind: "admit",
		grant: evaluation.grant as PromptWorkScopeAdmissionGrant,
		source: "boundary_evaluated",
	}
}

export interface PromptWorkScopeAdmissionBindingCounters {
	readonly refusals: number
	readonly admissions: number
	readonly outstandingBindings: number
}

export function getPromptWorkScopeAdmissionBindingCounters(): PromptWorkScopeAdmissionBindingCounters {
	return {
		refusals: _refusalCount,
		admissions: _admissionCount,
		outstandingBindings: _bindings.size,
	}
}

export function resetPromptWorkScopeAdmissionBindingsForTests(): void {
	_bindings.clear()
	_refusalCount = 0
	_admissionCount = 0
}
