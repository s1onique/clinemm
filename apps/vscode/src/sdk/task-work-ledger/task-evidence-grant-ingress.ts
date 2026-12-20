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
import { recordTaskEvidenceViewGrant, type TaskEvidenceViewGrantRegistrationResult } from "./task-evidence-grant"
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
 * The production operator ingress: ask the trusted operator control, and only
 * then apply the decision.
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
	if (!confirmed) {
		return {
			kind: "refused",
			reason: "operator_declined",
			detail: "The operator did not confirm the grant, so nothing was authorized.",
		}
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
