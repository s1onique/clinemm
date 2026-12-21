/**
 * ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01 — THE TRUSTED OPERATOR
 * GRANT INGRESS for the read-only `inspect_task_evidence` view.
 *
 * WHAT THIS IS. The ONLY production producer of a task-scoped evidence-view
 * grant. It turns a STRUCTURED, DELIBERATE operator decision into a recorded
 * grant, exactly like the incumbent operator-disposition ingress:
 *
 *   - it resolves the ACTIVE task's committed ledger binding;
 *   - it refuses unless the named view is an admitted category;
 *   - it requires a MODAL operator confirmation naming the exact task and view;
 *   - only then does it record the grant through the host-only primitive.
 *
 * WHAT IT IS NOT.
 *   - it does NOT infer authority from chat text, workspace content, tool
 *     output, a model assertion or task `ALL`;
 *   - the model cannot reach it: it is not in the tool schema and takes no
 *     model-supplied argument;
 *   - it grants NO execution, approval, write, renewal or settlement authority.
 */

import { getTaskWorkLedgerBinding } from "./session-host"
import {
	readTaskEvidenceViewGrant,
	recordTaskEvidenceViewGrant,
	type TaskEvidenceViewGrantRegistrationResult,
} from "./task-evidence-grant"
import { isTaskEvidenceViewCategory, type TaskEvidenceViewCategory } from "./task-evidence-view"

export interface TaskEvidenceViewGrantConfirmationRequest {
	readonly sessionId: string
	readonly taskId: string
	readonly view: TaskEvidenceViewCategory
	readonly reason: string
}

/** The trusted operator control port (scripted in tests, a modal in production). */
export interface TaskEvidenceViewGrantControl {
	confirm(request: TaskEvidenceViewGrantConfirmationRequest): Promise<boolean>
}

export interface TaskEvidenceViewGrantDecision {
	readonly sessionId: string
	readonly view: TaskEvidenceViewCategory
	readonly reason: string
	readonly expiresAt?: number | null
}

export type TaskEvidenceViewGrantIngressOutcome =
	| {
			readonly kind: "recorded"
			readonly sessionId: string
			readonly taskId: string
			readonly view: TaskEvidenceViewCategory
			readonly registration: "recorded" | "already_applicable"
	  }
	| { readonly kind: "refused"; readonly reason: string; readonly detail: string }

/**
 * THE TRUSTED FACTS THE COMMITMENT DECISION IS TAKEN OVER.
 *
 * Every field is established by HOST authority AFTER the asynchronous operator
 * confirmation answered: nothing here is inferred from the request's earlier
 * state, from chat text or from the model.
 */
export interface TaskEvidenceGrantCommitFacts {
	/** The operator positively confirmed THIS exact request. */
	readonly operatorConfirmed: boolean
	/** A live ledger binding is still registered for the session. */
	readonly bindingPresent: boolean
	/** That binding is the SAME registration OCCURRENCE the request was presented over. */
	readonly bindingOccurrenceCurrent: boolean
	/** The committed task identity is unchanged. */
	readonly taskIdentityUnchanged: boolean
	/** A standing grant exists for a DIFFERENT view or a DIFFERENT task identity. */
	readonly conflictingStandingGrant: boolean
}

/** Stable refusal vocabulary of the commitment boundary. */
export type TaskEvidenceGrantCommitRefusal =
	| "operator_declined"
	| "task_unbound_before_commit"
	| "binding_superseded"
	| "task_identity_changed"
	| "existing_grant_conflict"

export type TaskEvidenceGrantCommitDecision =
	| { readonly commit: true }
	| { readonly commit: false; readonly reason: TaskEvidenceGrantCommitRefusal }

/**
 * THE PURE COMMITMENT DECISION (ACT-CLINEMM-AA-03-C1, W4 / L1–L5).
 *
 * Fail closed, in frozen precedence: confirmation -> binding present -> binding
 * OCCURRENCE current -> task identity unchanged -> no conflicting standing
 * grant. Only a positively confirmed, still-current request over an unchanged
 * subject commits a grant; every other combination commits NOTHING, so an
 * invalidated in-flight decision can never create or restore authority.
 */
export function decideTaskEvidenceGrantCommit(facts: TaskEvidenceGrantCommitFacts): TaskEvidenceGrantCommitDecision {
	if (!facts.operatorConfirmed) return { commit: false, reason: "operator_declined" }
	if (!facts.bindingPresent) return { commit: false, reason: "task_unbound_before_commit" }
	if (!facts.bindingOccurrenceCurrent) return { commit: false, reason: "binding_superseded" }
	if (!facts.taskIdentityUnchanged) return { commit: false, reason: "task_identity_changed" }
	if (facts.conflictingStandingGrant) return { commit: false, reason: "existing_grant_conflict" }
	return { commit: true }
}

/** Operator-facing explanation of a commitment-boundary refusal (total). */
function commitRefusalDetail(reason: TaskEvidenceGrantCommitRefusal): string {
	switch (reason) {
		case "operator_declined":
			return "The operator did not confirm the grant, so nothing was authorized."
		case "task_unbound_before_commit":
			return "The task's ledger binding was released while the confirmation was open, so nothing was authorized."
		case "binding_superseded":
			return (
				"The task's ledger binding was replaced while the confirmation was open, so the confirmed subject is no " +
				"longer the current one and nothing was authorized. Run the control again to decide about the current task."
			)
		case "task_identity_changed":
			return (
				"The task identity changed while the confirmation was open, so the confirmed subject no longer matches and " +
				"nothing was authorized."
			)
		case "existing_grant_conflict":
			return (
				"This task already has a standing grant for a different view or task identity. Revoke it first, then " +
				"authorize the view you want: a grant is never widened or silently replaced."
			)
	}
}

/**
 * The production operator ingress: ask the trusted operator control, and only
 * then apply the decision.
 *
 * ACT-CLINEMM-AA-03-C1 (R2) — THE COMMITMENT BOUNDARY.
 *
 * The operator confirmation is ASYNCHRONOUS, so the subject is not trustworthy
 * merely because it was valid when the request was presented. Everything the
 * grant would bind — the registered binding OCCURRENCE, the committed task
 * identity and any pre-existing grant — is re-established from trusted host
 * authority AFTER the confirmation answers and BEFORE anything is recorded:
 *
 *   - the session must still have a live ledger binding;
 *   - it must be the SAME registered binding object (a re-registered or replaced
 *     binding is a different lifecycle occurrence, even if the id string and the
 *     committed task id are unchanged);
 *   - the committed task identity must be unchanged;
 *   - an existing ACTIVE grant for a different task or a different view is never
 *     silently replaced or widened — the operator must revoke it first.
 *
 * Any of those failing commits NOTHING. Uncertainty produces a refusal, never
 * an automatic grant.
 */
export async function authorizeTaskEvidenceView(input: {
	readonly decision: TaskEvidenceViewGrantDecision
	readonly control: TaskEvidenceViewGrantControl
}): Promise<TaskEvidenceViewGrantIngressOutcome> {
	const sessionId = typeof input.decision.sessionId === "string" ? input.decision.sessionId.trim() : ""
	if (sessionId.length === 0) {
		return { kind: "refused", reason: "no_task_named", detail: "The decision names no task, so it authorizes nothing." }
	}
	if (!isTaskEvidenceViewCategory(input.decision.view)) {
		return { kind: "refused", reason: "view_not_admitted", detail: "That view category is not admitted." }
	}
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) {
		return {
			kind: "refused",
			reason: "no_ledger_for_task",
			detail: "That task has no committed ledger binding, so there is no evidence to view.",
		}
	}
	let taskId = ""
	try {
		taskId = binding.coordinator.model().taskId
	} catch {
		return {
			kind: "refused",
			reason: "committed_ledger_unreadable",
			detail: "The task's committed ledger could not be read, so nothing was authorized.",
		}
	}
	if (typeof taskId !== "string" || taskId.trim().length === 0) {
		return {
			kind: "refused",
			reason: "no_task_identity",
			detail: "The task has no committed task identity, so nothing was authorized.",
		}
	}
	const confirmed = await input.control.confirm({
		sessionId,
		taskId,
		view: input.decision.view,
		reason: input.decision.reason,
	})
	// --- THE COMMITMENT BOUNDARY: re-establish the subject from host authority.
	//
	// Every fact below is read AFTER the asynchronous confirmation answered. The
	// binding is compared by REGISTRATION OCCURRENCE (object identity), not by its
	// id string: a re-registered binding for the same id string is a different
	// lifecycle occurrence and cannot inherit this confirmation.
	const currentBinding = confirmed ? getTaskWorkLedgerBinding(sessionId) : undefined
	const bindingPresent = currentBinding !== undefined
	const bindingOccurrenceCurrent = bindingPresent && currentBinding === binding
	let currentTaskId = taskId
	if (bindingPresent && bindingOccurrenceCurrent) {
		try {
			currentTaskId = currentBinding.coordinator.model().taskId
		} catch {
			return {
				kind: "refused",
				reason: "committed_ledger_unreadable",
				detail: "The task's committed ledger could not be read at commit time, so nothing was authorized.",
			}
		}
	}
	const existing = readTaskEvidenceViewGrant(sessionId)
	const conflictingStandingGrant =
		existing !== undefined && !existing.revoked && (existing.view !== input.decision.view || existing.taskId !== taskId)
	const commit = decideTaskEvidenceGrantCommit({
		operatorConfirmed: confirmed,
		bindingPresent,
		bindingOccurrenceCurrent,
		taskIdentityUnchanged: currentTaskId === taskId,
		conflictingStandingGrant,
	})
	if (!commit.commit) {
		return { kind: "refused", reason: commit.reason, detail: commitRefusalDetail(commit.reason) }
	}
	const registration: TaskEvidenceViewGrantRegistrationResult = recordTaskEvidenceViewGrant({
		sessionId,
		taskId,
		view: input.decision.view,
		reason: input.decision.reason,
		expiresAt: input.decision.expiresAt ?? null,
	})
	if (registration.kind === "refused") {
		return { kind: "refused", reason: registration.reason, detail: registration.detail }
	}
	return {
		kind: "recorded",
		sessionId,
		taskId,
		view: registration.view,
		registration: registration.kind,
	}
}
