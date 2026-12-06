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
 *   - no operator limits                -> `undefined` (DEFAULT OFF)
 */

import { ResourceAdmissionEnvelope } from "@cline/agents";
import type { AgentResourceLimits } from "@cline/shared";

export interface TaskResourceBudgetAcquireOptions {
	/**
	 * True when the task's transcript/artifacts are being RESUMED and this
	 * process holds no live accounting for it (cross-process restart).
	 */
	restored?: boolean;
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
