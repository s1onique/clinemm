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
import {
	AdditiveGrantAuthority,
	type AdditiveGrantCommittedStateReader,
	type AdditiveGrantDecision,
	type AdditiveGrantDelegation,
	type AdditiveGrantEvidenceIdentity,
	type AdditiveGrantVeto,
	type AdditiveGrantVetoReader,
} from "./task-resource-additive-grant-authority";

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
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * The DELEGATED ADDITIVE GRANT authority this task owner holds for its
	 * tasks. The task owner is the TRUSTED boundary: it is the only party
	 * that reaches the incumbent `authorizeOperatorLimits` surface, and it is
	 * the only party that installs the operator's delegated tranche
	 * authority. The worker model has no surface here at all.
	 */
	private readonly grantAuthority = new AdditiveGrantAuthority();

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
						options.authorizationMetadataUnavailable &&
							!options.previouslyBudgeted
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

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * Install the OPERATOR'S DELEGATED additive-grant authority for a task.
	 *
	 * This is the TRUSTED path. The delegation carries the ABSOLUTE operator
	 * authorization ceiling and the permitted TRANCHE size, and it is applied
	 * to the task's ONE live envelope. It never raises the authorization above
	 * what the operator already declared, and it never mints a grant by
	 * itself: minting requires fresh, qualifying, authoritative evidence
	 * through {@link evaluateAdditiveGrant}.
	 *
	 * Calling this for a task with NO live envelope installs the delegation
	 * for the task; the grant itself still requires the live envelope, so a
	 * delegation can never resurrect a task that has no envelope.
	 */
	delegateAdditiveGrantAuthority(
		taskId: string,
		delegation: AdditiveGrantDelegation,
	): void {
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-02: a REVOKED task is NOT automatically re-delegated.
		//
		// The host re-installs the operator's delegation on every session
		// start, so an unguarded re-delegation silently restored a revoked
		// authority. A revoked task therefore keeps NO delegated authority
		// until the revocation is explicitly lifted.
		if (this.grantAuthority.isRevoked(taskId)) {
			return;
		}
		this.grantAuthority.delegate(taskId, delegation);
		const envelope = this.budgets.get(taskId);
		if (envelope) {
			envelope.delegateAdditiveGrantAuthority({
				authorizedLogicalRequests: delegation.authorizedLogicalRequests,
				trancheSize: delegation.trancheSize,
			});
		}
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * Record an AUTHORITATIVE veto that a delegated grant may never
	 * override. The trusted task owner records these; they are never inferred
	 * from a count, a model declaration or a ledger revision.
	 */
	markAdditiveGrantVeto(taskId: string, veto: AdditiveGrantVeto): void {
		this.grantAuthority.markVeto(taskId, veto);
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-02.
	 *
	 * REVOKE the delegated additive-grant authority for a task.
	 *
	 * The revocation is AUTHORITATIVE across BOTH owners:
	 *
	 *   - the TASK OWNER's delegation is removed, so the grant authority
	 *     holds no delegation for the task and no further grant can be
	 *     decided; and
	 *   - the ENVELOPE's delegated tranche and delegated absolute
	 *     authorization are removed, so the allocation is clamped back to
	 *     the operator's own declared ceiling.
	 *
	 * CORRECTION-01 exposed the envelope's revocation alone, so the host's
	 * AUTOMATIC re-delegation on the next session start immediately undid
	 * it and the grant authority kept its delegation. The revocation is
	 * therefore recorded on the task owner as well, and the owner's
	 * delegation is what the host's re-delegation path consults.
	 *
	 * The CONSUMPTION and the consumed evidence identities are PRESERVED:
	 * a revoked task cannot re-spend the requests it already used, and the
	 * evidence it already consumed stays consumed.
	 *
	 * The revocation is recorded so a subsequent re-delegation is
	 * EXPLICIT: the operator's own delegation path may re-establish the
	 * authority, but only through the deliberate delegation call.
	 */
	revokeAdditiveGrantAuthority(taskId: string): void {
		this.grantAuthority.revoke(taskId);
		const envelope = this.budgets.get(taskId);
		if (envelope) {
			envelope.revokeDelegatedAdditiveGrantAuthority();
		}
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * Evaluate and, if it qualifies, apply ONE delegated additive grant for a
	 * task.
	 *
	 * The grant is applied to the task's ONE live envelope, and the whole
	 * read-decide-apply sequence is SERIALIZED against the relevant
	 * admission and cancellation authority, so a duplicate or concurrent
	 * decision can never oversubscribe the allocation.
	 *
	 * @param taskId The host-owned task/session id.
	 * @param evidence The committed evidence identity and its progress facts.
	 */
	evaluateAdditiveGrant(
		taskId: string,
		evidence: AdditiveGrantEvidenceIdentity,
	): AdditiveGrantDecision {
		const envelope = this.budgets.get(taskId);
		if (!envelope) {
			// No live envelope means no task-owned allocation to extend.
			return { granted: false, reason: "NO_DELEGATED_AUTHORITY" };
		}
		return this.grantAuthority.evaluateAndApply(taskId, envelope, evidence);
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * Install the PRODUCTION logical-request admission-seam grant evaluator on
	 * a task's envelope.
	 *
	 * This is what makes the delegated grant reachable at the real admission
	 * seam: the envelope consults the evaluator ONLY when the logical
	 * allocation is exhausted — that is, exactly when the exhaustion would
	 * otherwise become an unrecoverable runtime stop.
	 *
	 * The `resolveEvidence` resolver is host-owned and reads the COMMITTED TWL
	 * state. It is invoked only at the exhausted-allocation moment, so a task
	 * that is not exhausted never resolves evidence.
	 */
	installAdditiveGrantEvaluator(
		taskId: string,
		resolveEvidence: () => AdditiveGrantEvidenceIdentity | undefined,
	): void {
		const envelope = this.budgets.get(taskId);
		if (!envelope) {
			// No live envelope means there is no admission seam to extend.
			return;
		}
		this.grantAuthority.installAdmissionSeamEvaluator(
			taskId,
			envelope,
			resolveEvidence,
		);
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * Install the PRODUCTION admission-seam evaluator that reads the COMMITTED
	 * TWL allocation state through the host's committed-evidence boundary.
	 *
	 * This is the production wiring of the delegated grant: the reader is
	 * host-owned and returns the COMMITTED item, so the grant is decided
	 * against committed authority rather than an optimistic fallback.
	 */
	installCommittedStateAdditiveGrantEvaluator(
		taskId: string,
		readCommittedState: AdditiveGrantCommittedStateReader,
		readVetoes?: AdditiveGrantVetoReader,
	): void {
		const envelope = this.budgets.get(taskId);
		if (!envelope) {
			// No live envelope means there is no admission seam to extend.
			return;
		}
		this.grantAuthority.installCommittedStateAdmissionSeamEvaluator(
			taskId,
			envelope,
			readCommittedState,
			readVetoes,
		);
	}

	/** The delegated additive-grant authority this owner holds (evidence only). */
	get additiveGrantAuthority(): AdditiveGrantAuthority {
		return this.grantAuthority;
	}

	/** Number of task-owned envelopes (evidence/telemetry only). */
	get size(): number {
		return this.budgets.size;
	}
}
