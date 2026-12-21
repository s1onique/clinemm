/**
 * ACT-CLINEMM-AA-03-C1 — THE OPERATOR SURFACE of the task-scoped evidence view.
 *
 * THE DEFECT THIS CLOSES (R1)
 * ---------------------------
 * AA-03 delivered the trusted grant ingress (`authorizeTaskEvidenceView`), the
 * host-owned grant registry and the model-facing `inspect_task_evidence` tool —
 * but NOTHING in production could reach the ingress. `authorizeTaskEvidenceView`
 * had exactly ONE caller outside its own module: the AA-03 test. The chain
 *
 *     ordinary operator control -> trusted operator confirmation -> host ingress
 *       -> task-bound grant -> model-facing read-only inspection
 *
 * was broken at its PRODUCER, so the capability was unreachable for a real
 * operator even when the feature was enabled.
 *
 * WHAT THIS MODULE IS
 * -------------------
 * The ONE production orchestration of the operator's own control surface
 * (registered as ordinary VS Code commands in `apps/vscode/src/extension.ts`).
 * It is not a second authority: it only PRESENTS the closed view vocabulary,
 * asks the trusted operator control for a deliberate decision and delegates the
 * decision to the incumbent trusted ingress. Every authority decision stays
 * where AA-03 put it — the ingress, the host registry and the disclosure
 * boundary in the tool.
 *
 * WHAT IT DELIBERATELY IS NOT
 * ---------------------------
 *   - it is NOT reachable by the model: it is an operator command handler, not
 *     a tool, and it takes no model-supplied argument;
 *   - it does NOT infer authority from a feature flag, task `ALL`, chat text,
 *     workspace content or available evidence;
 *   - it does NOT widen scope: the only selectable values are the three
 *     admitted view categories, and a grant is never replaced or extended
 *     without a fresh operator confirmation.
 *
 * The port (`TaskEvidenceViewOperatorPort`) is the seam: production binds it to
 * VS Code modal dialogs; a test binds it to a scripted operator. Both drive the
 * SAME function below, so a witness exercises the real handoff.
 */
import { resolveTaskEvidenceViewEnabled } from "../dogfood-feature-activation"
import { getTaskWorkLedgerBinding } from "./session-host"
import {
	readTaskEvidenceViewGrant,
	resolveTaskEvidenceViewGrantFacts,
	revokeTaskEvidenceViewGrant,
	type TaskEvidenceViewGrant,
} from "./task-evidence-grant"
import {
	authorizeTaskEvidenceView,
	type TaskEvidenceViewGrantConfirmationRequest,
	type TaskEvidenceViewGrantIngressOutcome,
} from "./task-evidence-grant-ingress"
import { isTaskEvidenceViewCategory, TASK_EVIDENCE_VIEW_CATEGORIES, type TaskEvidenceViewCategory } from "./task-evidence-view"

/**
 * The trusted operator control port. Production binds it to modal VS Code
 * dialogs in `extension.ts`; a witness binds it to a scripted operator. It is a
 * presentation port ONLY: it never decides anything.
 */
export interface TaskEvidenceViewOperatorPort {
	/** Present ONLY the admitted view categories and return the operator's choice. */
	readonly selectView: (candidates: readonly TaskEvidenceViewCategory[]) => Promise<TaskEvidenceViewCategory | undefined>
	/** The deliberate confirmation of one exact task-scoped view. */
	readonly confirmGrant: (request: TaskEvidenceViewGrantConfirmationRequest) => Promise<boolean>
	/** The deliberate confirmation of a revocation. */
	readonly confirmRevoke: (request: TaskEvidenceViewGrantRevocationRequest) => Promise<boolean>
	/** Operator-facing outcome/status text. Never authority. */
	readonly notify: (message: string) => void
}

/** The exact request a revocation control is asked to confirm. */
export interface TaskEvidenceViewGrantRevocationRequest {
	readonly sessionId: string
	readonly taskId: string
	readonly view: TaskEvidenceViewCategory
}

/**
 * ATTRIBUTABLE STATUS: what the host registry ACTUALLY holds for this task.
 * There is no UI-only grant state — this reads the registry itself.
 */
export interface TaskEvidenceViewGrantStatus {
	readonly sessionId: string
	readonly taskId: string
	readonly view: TaskEvidenceViewCategory
	/** The lifecycle state the authorization decision would be taken over. */
	readonly lifecycle: "active" | "revoked" | "expired" | "task_mismatch"
	readonly expiresAt: number | null
	/** Whether the capability is effectively enabled (availability, NOT authority). */
	readonly capabilityEnabled: boolean
}

/** Read the ACTUAL grant status for the current task, or undefined when none exists. */
export function describeTaskEvidenceViewGrantStatus(
	sessionId: string,
	options?: { readonly now?: () => number; readonly capabilityEnabled?: () => boolean },
): TaskEvidenceViewGrantStatus | undefined {
	const key = typeof sessionId === "string" ? sessionId.trim() : ""
	if (key.length === 0) return undefined
	const grant: TaskEvidenceViewGrant | undefined = readTaskEvidenceViewGrant(key)
	if (grant === undefined) return undefined
	const binding = getTaskWorkLedgerBinding(key)
	let bindingTaskId: string | null = null
	try {
		const model = binding?.coordinator.model()
		bindingTaskId = typeof model?.taskId === "string" ? model.taskId : null
	} catch {
		bindingTaskId = null
	}
	const facts = resolveTaskEvidenceViewGrantFacts({
		sessionId: key,
		taskId: bindingTaskId,
		now: options?.now?.(),
	})
	if (facts.grant === "absent") return undefined
	return {
		sessionId: key,
		taskId: grant.taskId,
		view: grant.view,
		lifecycle: facts.grant,
		expiresAt: grant.expiresAt,
		capabilityEnabled: (options?.capabilityEnabled ?? resolveTaskEvidenceViewEnabled)(),
	}
}

/** What the authorize control established, or precisely why it did nothing. */
export type TaskEvidenceViewAuthorizeControlOutcome =
	| { readonly kind: "no_active_task" }
	| { readonly kind: "capability_disabled"; readonly sessionId: string }
	| { readonly kind: "no_ledger_for_task"; readonly sessionId: string }
	| { readonly kind: "cancelled"; readonly sessionId: string }
	| TaskEvidenceViewGrantIngressOutcome

/**
 * THE OPERATOR AUTHORIZE CONTROL: present the admitted views, ask for ONE
 * deliberate confirmation and delegate the decision to the incumbent trusted
 * ingress. Nothing is granted on cancellation, unavailability or decline.
 */
export async function runAuthorizeTaskEvidenceViewControl(input: {
	/** The host-resolved ACTIVE task id (`controller.task.taskId`), never model input. */
	readonly activeTaskId: string | undefined
	readonly operator: TaskEvidenceViewOperatorPort
	readonly now?: () => number
	readonly capabilityEnabled?: () => boolean
}): Promise<TaskEvidenceViewAuthorizeControlOutcome> {
	const sessionId = typeof input.activeTaskId === "string" ? input.activeTaskId.trim() : ""
	if (sessionId.length === 0) {
		input.operator.notify(
			"ClineMM: no active task. Open the task whose evidence view you want to authorize, then run this command again.",
		)
		return { kind: "no_active_task" }
	}
	const capabilityEnabled = input.capabilityEnabled ?? resolveTaskEvidenceViewEnabled
	// ACT-CLINEMM-AA-03-C2 (G3): disabled availability establishes NO authority.
	// The interaction control refuses BEFORE presenting any view or modal, and
	// the trusted commitment boundary re-checks the same condition itself.
	if (!capabilityEnabled()) {
		input.operator.notify(
			"ClineMM: the task-scoped evidence view capability is DISABLED, so nothing was authorized and no grant was recorded.",
		)
		return { kind: "capability_disabled", sessionId }
	}
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) {
		input.operator.notify(
			"ClineMM: this task has no committed work ledger, so there is no task-scoped evidence view to authorize.",
		)
		return { kind: "no_ledger_for_task", sessionId }
	}
	const view = await input.operator.selectView(TASK_EVIDENCE_VIEW_CATEGORIES)
	if (view === undefined || !isTaskEvidenceViewCategory(view)) {
		input.operator.notify("ClineMM: no view was selected, so nothing was authorized.")
		return { kind: "cancelled", sessionId }
	}
	const outcome = await authorizeTaskEvidenceView({
		decision: {
			sessionId,
			view,
			reason: `operator-authorized: read-only "${view}" evidence view for this task`,
		},
		control: { confirm: (request) => input.operator.confirmGrant(request) },
		capabilityEnabled,
	})
	if (outcome.kind === "refused") {
		input.operator.notify(`ClineMM: nothing was authorized — ${outcome.detail}`)
		return outcome
	}
	const availability = capabilityEnabled()
		? "The capability is enabled, so the model may read this view while the grant stands."
		: "The capability was disabled immediately after the decision, so nothing is disclosed until it is enabled; the grant itself authorizes nothing on its own."
	if (outcome.registration === "already_applicable") {
		input.operator.notify(
			`ClineMM: this task already had a standing grant for the "${outcome.view}" evidence view; nothing changed. ${availability}`,
		)
		return outcome
	}
	input.operator.notify(
		`ClineMM: authorized model read-only inspection of the "${outcome.view}" evidence view for this task (task ${outcome.taskId}). ` +
			`It grants no write, approval, execution or settlement authority. ${availability}`,
	)
	return outcome
}

/** What the revoke control established. */
export type TaskEvidenceViewRevokeControlOutcome =
	| { readonly kind: "no_active_task" }
	| { readonly kind: "no_grant"; readonly sessionId: string }
	| { readonly kind: "declined"; readonly sessionId: string; readonly view: TaskEvidenceViewCategory }
	| {
			readonly kind: "revoked"
			readonly sessionId: string
			readonly taskId: string
			readonly view: TaskEvidenceViewCategory
	  }

/**
 * THE OPERATOR REVOKE CONTROL: show the ACTUAL standing grant for the active
 * task, ask for a deliberate confirmation, and revoke it. A declined
 * confirmation changes nothing.
 */
export async function runRevokeTaskEvidenceViewControl(input: {
	readonly activeTaskId: string | undefined
	readonly operator: TaskEvidenceViewOperatorPort
	readonly now?: () => number
	readonly capabilityEnabled?: () => boolean
}): Promise<TaskEvidenceViewRevokeControlOutcome> {
	const sessionId = typeof input.activeTaskId === "string" ? input.activeTaskId.trim() : ""
	if (sessionId.length === 0) {
		input.operator.notify(
			"ClineMM: no active task. Open the task whose evidence-view grant you want to revoke, then run this command again.",
		)
		return { kind: "no_active_task" }
	}
	const status = describeTaskEvidenceViewGrantStatus(sessionId, {
		now: input.now,
		capabilityEnabled: input.capabilityEnabled,
	})
	if (status === undefined) {
		input.operator.notify("ClineMM: this task has no recorded evidence-view grant, so there is nothing to revoke.")
		return { kind: "no_grant", sessionId }
	}
	const confirmed = await input.operator.confirmRevoke({
		sessionId,
		taskId: status.taskId,
		view: status.view,
	})
	if (!confirmed) {
		input.operator.notify(`ClineMM: the "${status.view}" evidence-view grant was NOT revoked; it is unchanged.`)
		return { kind: "declined", sessionId, view: status.view }
	}
	const existed = revokeTaskEvidenceViewGrant(sessionId)
	const after = readTaskEvidenceViewGrant(sessionId)
	if (!existed || after === undefined || after.revoked !== true) {
		input.operator.notify(
			"ClineMM: the evidence-view grant could not be revoked; no inspection is admitted by a grant the registry does not report as revoked.",
		)
		return { kind: "no_grant", sessionId }
	}
	input.operator.notify(
		`ClineMM: revoked the "${status.view}" evidence-view grant for this task. Further inspections of it are refused.`,
	)
	return { kind: "revoked", sessionId, taskId: status.taskId, view: status.view }
}
