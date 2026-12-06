/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 — CORRECTION-01 (W0).
 *
 * Task-scoped resource-admission ownership.
 *
 * The runtime host owns each task's lifetime (the host-owned session id), so it
 * — not the agent runtime and not the model — owns the ONE
 * `ResourceAdmissionEnvelope` that authorizes inference for that task.
 *
 * This class is deliberately tiny: it is an OWNERSHIP boundary, not a new
 * resource-governance subsystem. It only decides WHICH envelope a construction
 * call receives:
 *
 *   - first construction for a task id  -> create the task's independent envelope
 *   - recreation for the SAME task id   -> the SAME envelope (counters,
 *                                          elapsed origin, blockers conserved)
 *   - resumed task with no live envelope -> an envelope that DENIES inference
 *                                          until explicit operator authorization
 *   - resumed task that was PREVIOUSLY BUDGETED but is resumed with no limits
 *                                       -> an envelope that DENIES inference
 *                                          (fail closed; never silently unbounded)
 *   - no operator limits                -> `undefined` (DEFAULT OFF)
 */

import { ResourceAdmissionEnvelope } from "@cline/agents";
import type { AgentResourceLimits } from "@cline/shared";

/**
 * HCE-02 RESTART-AUTHORITY HOTFIX.
 *
 * Durable marker, stored in the task's existing session manifest metadata, that
 * records the ONE fact a restarted process cannot otherwise recover: this task
 * was previously BUDGETED. Without it, a restart that no longer carries the
 * operator's `CLINE_RESOURCE_*` environment cannot distinguish
 *   "previously budgeted task that must fail closed" from
 *   "genuinely unbudgeted task that must stay DEFAULT OFF".
 *
 * It is a marker of PRIOR authorization, never an authorization itself.
 */
export const TASK_RESOURCE_BUDGETED_METADATA_KEY = "task_resource_budget";

/** Read the durable "was budgeted" marker from persisted session metadata. */
export function wasTaskPreviouslyBudgeted(
	metadata: Record<string, unknown> | undefined,
): boolean {
	return metadata?.[TASK_RESOURCE_BUDGETED_METADATA_KEY] === "enabled";
}

/** Persist the durable "was budgeted" marker into session metadata. */
export function markTaskAsBudgeted(
	metadata: Record<string, unknown>,
): Record<string, unknown> {
	return {
		...metadata,
		[TASK_RESOURCE_BUDGETED_METADATA_KEY]: "enabled",
	};
}

export interface TaskResourceBudgetAcquireOptions {
	/**
	 * True when the task's transcript/artifacts are being RESUMED and this
	 * process holds no live accounting for it (cross-process restart).
	 */
	restored?: boolean;
	/**
	 * True when persisted session metadata records that this task was
	 * budgeted before the restart (see {@link wasTaskPreviouslyBudgeted}).
	 */
	previouslyBudgeted?: boolean;
	/**
	 * HCE-02 PERSISTENCE-BOUNDARY CORRECTION.
	 *
	 * True when authorization metadata COULD NOT BE READ at all (corrupt or
	 * transiently unreadable manifest) even though the task existed before this
	 * restart. This is deliberately distinct from an AUTHORITATIVE ABSENT marker
	 * (`previouslyBudgeted === false` with `metadataReadable === true`): absent
	 * marker means the task was never budgeted (DEFAULT OFF), whereas
	 * unavailable metadata means we CANNOT PROVE it was never budgeted and must
	 * therefore fail closed.
	 */
	authorizationMetadataUnavailable?: boolean;
}

export class TaskResourceBudgetAuthority {
	private readonly budgets = new Map<string, ResourceAdmissionEnvelope>();

	/**
	 * Resolve (or create) the ONE envelope owned by `taskId`.
	 */
	acquire(
		taskId: string,
		limits: AgentResourceLimits | undefined,
		options: TaskResourceBudgetAcquireOptions = {},
	): ResourceAdmissionEnvelope | undefined {
		const live = this.budgets.get(taskId);
		if (live) {
			return live;
		}
		if (!limits) {
			// HCE-02 RESTART-AUTHORITY HOTFIX: a task that was budgeted before
			// this restart must NOT silently become unbounded merely because
			// the restarted host no longer carries the operator's limits. The
			// persisted marker is the only authority that distinguishes that
			// case from a genuinely unbudgeted task (DEFAULT OFF below).
			//
			// HCE-02 PERSISTENCE-BOUNDARY CORRECTION: an ABSENT marker is only
			// trustworthy when the metadata was actually READABLE. If the
			// authorization metadata could not be read at all, we cannot prove
			// the task was never budgeted, so we must also fail closed. This
			// preserves DEFAULT OFF for a genuinely new / authoritatively
			// unbudgeted task (marker readable and absent).
			if (
				options.restored &&
				(options.previouslyBudgeted || options.authorizationMetadataUnavailable)
			) {
				const envelope =
					ResourceAdmissionEnvelope.requiringOperatorAuthorization(
						options.authorizationMetadataUnavailable && !options.previouslyBudgeted
							? "task authorization metadata is unavailable after restart; accounting cannot be proven and no resource limits were re-declared"
							: "task was budgeted before this restart; accounting is unavailable and no resource limits were re-declared",
					);
				this.budgets.set(taskId, envelope);
				return envelope;
			}
			return undefined;
		}
		const envelope =
			options.restored && limits.authorizeRestartAccountingLoss !== true
				? ResourceAdmissionEnvelope.requiringOperatorAuthorization(
						"resource accounting unavailable for a previously budgeted task after restart",
					)
				: new ResourceAdmissionEnvelope(limits);
		this.budgets.set(taskId, envelope);
		return envelope;
	}

	/** Read-only view of the envelope currently owned by a task, if any. */
	peek(taskId: string): ResourceAdmissionEnvelope | undefined {
		return this.budgets.get(taskId);
	}

	/** Number of task-owned envelopes (evidence/telemetry only). */
	get size(): number {
		return this.budgets.size;
	}
}
