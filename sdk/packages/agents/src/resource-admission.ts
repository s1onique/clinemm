/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 (HCE-02).
 *
 * Task-scoped resource-admission envelope for inference.
 *
 * The model performs engineering decisions; this host boundary enforces
 * operator-authorized resource limits. It is the smallest authoritative
 * admission seam: it does not route, plan, price or govern reasoning.
 *
 * DEFAULT OFF: an absent dimension is disabled; behavior is then identical to
 * a runtime without this module. A present `0` authorizes no admission. An
 * invalid value (negative or non-integer) is an explicit configuration
 * rejection at construction time.
 *
 * Lifetime: a single envelope is TASK-scoped. The task authority constructs it
 * once and passes the SAME instance to every runtime it creates for the task,
 * so TWL yield, same-item renewal, compaction, autonomous continuation, retry,
 * model switch, runtime recreation and same-task resumption never replenish it.
 * Restart durability is NOT established here; see the ACT report.
 */

import type {
	AgentResourceAdmissionDecision,
	AgentResourceBudget,
	AgentResourceDenialReason,
	AgentResourceLimits,
} from "@cline/shared";

/** Thrown when a configured limit is not a non-negative integer. */
export class ResourceLimitConfigError extends Error {
	constructor(field: string, value: number) {
		super(
			`Invalid resource limit ${field}=${value}: must be a non-negative integer`,
		);
		this.name = "ResourceLimitConfigError";
	}
}

/**
 * Thrown when the runtime attempts an admission the envelope denies. It is the
 * truthful non-success outcome surfaced through the existing run-failure path —
 * it never signifies completion, cancellation, or an attested obligation.
 */
export class ResourceAdmissionError extends Error {
	readonly reason: AgentResourceDenialReason;
	constructor(reason: AgentResourceDenialReason) {
		super(`Inference admission denied: ${reason}`);
		this.name = "ResourceAdmissionError";
		this.reason = reason;
	}
}

function validateLimit(field: string, value: number | undefined): void {
	if (value === undefined) return;
	if (!Number.isInteger(value) || value < 0) {
		throw new ResourceLimitConfigError(field, value);
	}
}

function defaultClock(): number {
	const perf = (globalThis as { performance?: { now?: () => number } })
		.performance;
	return perf?.now?.() ?? Date.now();
}

export class ResourceAdmissionEnvelope implements AgentResourceBudget {
	private maxLogicalRequests: number | undefined;
	private maxPhysicalAttempts: number | undefined;
	private maxElapsedMs: number | undefined;
	private readonly clock: () => number;
	private readonly startedAt: number;

	private logicalRequests = 0;
	private physicalAttempts = 0;
	private denialCount = 0;
	private providerQuotaExhausted = false;
	private lastQuotaReason: string | undefined;
	/**
	 * Set when the task-authority owner cannot restore the accounting of a task
	 * that was already authorized (cross-process restart). It denies inference
	 * with `RESOURCE_ACCOUNTING_UNAVAILABLE` until an EXPLICIT operator
	 * authorization arrives; it never silently mints a fresh allowance.
	 */
	private accountingUnavailable = false;

	constructor(limits?: AgentResourceLimits) {
		validateLimit("maxLogicalRequests", limits?.maxLogicalRequests);
		validateLimit("maxPhysicalAttempts", limits?.maxPhysicalAttempts);
		validateLimit("maxElapsedMs", limits?.maxElapsedMs);
		this.maxLogicalRequests = limits?.maxLogicalRequests;
		this.maxPhysicalAttempts = limits?.maxPhysicalAttempts;
		this.maxElapsedMs = limits?.maxElapsedMs;
		this.clock = limits?.clock ?? defaultClock;
		this.startedAt = this.clock();
	}

	/**
	 * An envelope for a task that WAS budgeted but whose accounting did not
	 * survive a restart. It denies every admission with
	 * `RESOURCE_ACCOUNTING_UNAVAILABLE` until the operator explicitly
	 * re-authorizes through {@link authorizeAfterRestartAccountingLoss}.
	 */
	static requiringOperatorAuthorization(
		reason?: string,
	): ResourceAdmissionEnvelope {
		const envelope = new ResourceAdmissionEnvelope();
		envelope.accountingUnavailable = true;
		envelope.lastQuotaReason = reason;
		return envelope;
	}

	/** True when any dimension currently blocks new admission. */
	get exhausted(): boolean {
		return (
			this.accountingUnavailable ||
			this.providerQuotaExhausted ||
			this.deadlineReached() ||
			(this.maxLogicalRequests !== undefined &&
				this.logicalRequests >= this.maxLogicalRequests) ||
			(this.maxPhysicalAttempts !== undefined &&
				this.physicalAttempts >= this.maxPhysicalAttempts)
		);
	}

	private deadlineReached(): boolean {
		if (this.maxElapsedMs === undefined) return false;
		return this.clock() - this.startedAt >= this.maxElapsedMs;
	}

	/**
	 * Charge a logical inference operation, or deny it. Synchronous and atomic:
	 * the check and the increment cannot interleave with another admission on
	 * the JS event loop, so there is no check-then-await-then-increment race.
	 * A charged operation remains charged even if it later fails or is cancelled.
	 */
	admitLogicalRequest(): AgentResourceAdmissionDecision {
		if (this.accountingUnavailable) {
			return this.deny("RESOURCE_ACCOUNTING_UNAVAILABLE");
		}
		if (this.providerQuotaExhausted) {
			return this.deny("PROVIDER_QUOTA_EXHAUSTED");
		}
		if (this.deadlineReached()) {
			return this.deny("TASK_DEADLINE_EXHAUSTED");
		}
		if (
			this.maxLogicalRequests !== undefined &&
			this.logicalRequests >= this.maxLogicalRequests
		) {
			return this.deny("LOGICAL_REQUEST_LIMIT_EXHAUSTED");
		}
		this.logicalRequests += 1;
		return { ok: true };
	}

	/**
	 * Charge a provider-facing dispatch attempt, or deny it. Every dispatched
	 * retry the runtime issues counts as a physical attempt.
	 */
	admitPhysicalAttempt(): AgentResourceAdmissionDecision {
		if (this.accountingUnavailable) {
			return this.deny("RESOURCE_ACCOUNTING_UNAVAILABLE");
		}
		if (this.providerQuotaExhausted) {
			return this.deny("PROVIDER_QUOTA_EXHAUSTED");
		}
		if (this.deadlineReached()) {
			return this.deny("TASK_DEADLINE_EXHAUSTED");
		}
		if (
			this.maxPhysicalAttempts !== undefined &&
			this.physicalAttempts >= this.maxPhysicalAttempts
		) {
			return this.deny("PHYSICAL_ATTEMPT_LIMIT_EXHAUSTED");
		}
		this.physicalAttempts += 1;
		return { ok: true };
	}

	/**
	 * HCE-02 PERSISTENCE-BOUNDARY CORRECTION.
	 *
	 * Revoke admission authority for a task whose authorization could not be
	 * DURABLY recorded (the restart-authority marker write failed). A budgeted
	 * task that cannot record that it was budgeted would silently resume
	 * unbounded after a restart, so it must not consume inference until the
	 * marker is persisted or an operator explicitly re-authorizes. This reuses
	 * the EXISTING `RESOURCE_ACCOUNTING_UNAVAILABLE` denial authority; it adds
	 * no new subsystem and does not change any limit.
	 */
	markAccountingUnavailable(reason?: string): void {
		this.accountingUnavailable = true;
		if (reason) this.lastQuotaReason = reason;
	}

	/**
	 * Record a provider-declared quota/credit/plan exhaustion as a standing
	 * blocker. It is NOT auto-cleared: resolution requires an explicit operator
	 * authorization (a new envelope / larger limit), never automatic polling.
	 */
	markProviderQuotaExhausted(reason?: string): void {
		this.providerQuotaExhausted = true;
		if (reason) this.lastQuotaReason = reason;
	}

	/**
	 * OPERATOR-OWNED authorization boundary (never reachable from the model).
	 *
	 * Extends/replaces ONLY the numeric limits named in `limits`. Consumed
	 * logical requests, consumed physical attempts, the elapsed-time origin,
	 * unrelated limits and unrelated standing blockers are ALL preserved. It
	 * therefore never mints a fresh allowance for the same task and never
	 * reopens a closed dimension it was not asked to change.
	 */
	authorizeOperatorLimits(limits: AgentResourceLimits): void {
		validateLimit("maxLogicalRequests", limits.maxLogicalRequests);
		validateLimit("maxPhysicalAttempts", limits.maxPhysicalAttempts);
		validateLimit("maxElapsedMs", limits.maxElapsedMs);
		if (limits.maxLogicalRequests !== undefined) {
			this.maxLogicalRequests = limits.maxLogicalRequests;
		}
		if (limits.maxPhysicalAttempts !== undefined) {
			this.maxPhysicalAttempts = limits.maxPhysicalAttempts;
		}
		if (limits.maxElapsedMs !== undefined) {
			this.maxElapsedMs = limits.maxElapsedMs;
		}
	}

	/**
	 * OPERATOR-OWNED clearance of a provider-declared quota blocker. It clears
	 * exactly that standing blocker; every other counter, limit and blocker is
	 * left untouched.
	 */
	clearProviderQuotaBlocker(): void {
		this.providerQuotaExhausted = false;
		this.lastQuotaReason = undefined;
	}

	/**
	 * EXPLICIT operator re-authorization for a task whose in-process accounting
	 * could not be restored after a restart. This is the ONLY way the
	 * `RESOURCE_ACCOUNTING_UNAVAILABLE` denial is lifted; nothing in the
	 * runtime can call it.
	 */
	authorizeAfterRestartAccountingLoss(limits?: AgentResourceLimits): void {
		if (limits) {
			this.authorizeOperatorLimits(limits);
		}
		this.accountingUnavailable = false;
	}

	/** True when admissions are blocked pending explicit operator authorization. */
	get requiresOperatorAuthorization(): boolean {
		return this.accountingUnavailable;
	}

	private deny(reason: AgentResourceDenialReason): AgentResourceAdmissionDecision {
		this.denialCount += 1;
		return { ok: false, reason };
	}

	snapshot(): {
		logicalRequests: number;
		physicalAttempts: number;
		providerQuotaExhausted: boolean;
		denialCount: number;
	} {
		return {
			logicalRequests: this.logicalRequests,
			physicalAttempts: this.physicalAttempts,
			providerQuotaExhausted: this.providerQuotaExhausted,
			denialCount: this.denialCount,
		};
	}

	/** Last recorded provider quota-exhaustion detail, for evidence. */
	get providerQuotaReason(): string | undefined {
		return this.lastQuotaReason;
	}
}
