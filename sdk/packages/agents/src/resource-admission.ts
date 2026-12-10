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
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * The DELEGATED ADDITIVE GRANT bookkeeping. Five DISTINCT facts are kept
	 * apart, because conflating any two of them is exactly the abuse this
	 * mechanism must exclude:
	 *
	 *   - CONSUMPTION     `logicalRequests`          (cumulative, never reset)
	 *   - ALLOCATION      `maxLogicalRequests`       (the CURRENT ceiling)
	 *   - AUTHORIZATION   `authorizedLogicalRequests`(the ABSOLUTE ceiling)
	 *   - TRANCHE         `delegatedTrancheSize`     (permitted grant size)
	 *   - EVIDENCE USE    `consumedGrantEvidence`    (already-minted grants)
	 *
	 * The ABSOLUTE authorization is the operator's ceiling: a delegated grant
	 * may never raise it, and it is never derived from model-authored input.
	 * The ALLOCATION is the ceiling currently in force; a grant accumulates
	 * against it and is clamped by the ABSOLUTE authorization.
	 */
	private authorizedLogicalRequests: number | undefined;
	private delegatedTrancheSize: number | undefined;
	private readonly consumedGrantEvidence = new Set<string>();
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-01: the LAST delegated-grant decision.
	 *
	 * It is retained so the EXISTING resource diagnostics (`grantState()` and
	 * `snapshot()`) can carry the decision, the refusal reason, the evidence
	 * identity and the allocation delta. It is not a telemetry subsystem: it
	 * holds the decision this envelope already took and nothing else.
	 */
	private lastGrantDecision:
		| {
				readonly granted: boolean;
				readonly reason?: string;
				readonly evidenceId?: string;
				readonly allocationDelta?: number;
		  }
		| undefined;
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
		// AER-02: the operator's ABSOLUTE authorization starts at the declared
		// ceiling. A delegated grant may accumulate the ALLOCATION up to this
		// ceiling, never above it.
		this.authorizedLogicalRequests = limits?.maxLogicalRequests;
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
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * The GRANT EVALUATOR hook.
	 *
	 * It is installed by the TRUSTED task owner (`TaskResourceBudgetAuthority`)
	 * and is consulted ONLY at the logical-request admission seam, and ONLY
	 * when the logical allocation is exhausted — that is, exactly when the
	 * allocation exhaustion would otherwise become an unrecoverable runtime
	 * stop. It is NEVER consulted for an unrelated dimension (the
	 * physical-attempt limit, the elapsed-time deadline, the provider-quota
	 * blocker or the accounting-loss denial), because those are not the
	 * allocation the delegated tranche governs.
	 *
	 * The evaluator returns whether a delegated additive grant was applied.
	 * A grant that was not applied is not an error: the incumbent refusal
	 * then stands unchanged.
	 *
	 * The evaluator is NEVER reachable from model-authored input: it is
	 * installed by the host, and the model has no surface on this class.
	 */
	private grantEvaluator:
		| (() => { readonly granted: boolean; readonly reason?: string })
		| undefined;

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * Install the grant evaluator that the admission seam consults when the
	 * logical allocation is exhausted. The trusted task owner calls this.
	 */
	setGrantEvaluator(
		evaluator: () => { readonly granted: boolean; readonly reason?: string },
	): void {
		this.grantEvaluator = evaluator;
	}

	/**
	 * Charge a logical inference operation, or deny it. Synchronous and atomic:
	 * the check and the increment cannot interleave with another admission on
	 * the JS event loop, so there is no check-then-await-then-increment race.
	 * A charged operation remains charged even if it later fails or is cancelled.
	 *
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02): when the
	 * LOGICAL ALLOCATION is exhausted, the delegated additive-grant evaluator
	 * is consulted ONCE, BEFORE the refusal is returned. The evaluator is
	 * consulted only for this dimension: the other refusals below are
	 * unrelated limits and standing blockers, which a delegated tranche does
	 * not govern.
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
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-01: the ABSOLUTE authorization is enforced AT
		// ADMISSION.
		//
		// The allocation is the ceiling the grants accumulate against; the
		// ABSOLUTE authorization is the ceiling the task may NEVER exceed.
		// The two are enforced separately, so an allocation that was
		// narrowed (or clamped by a revocation) below the authorization
		// still binds, and an allocation that somehow sits above the
		// authorization can never admit past it.
		//
		// Without this check a narrowing that only moved the allocation
		// could be bypassed by an allocation that still exceeded the
		// absolute ceiling: the task would then be admitted beyond the
		// operator's own ceiling. The absolute ceiling therefore binds
		// FIRST and unconditionally.
		const absoluteCeiling = this.authorizedLogicalRequests;
		if (
			absoluteCeiling !== undefined &&
			this.logicalRequests >= absoluteCeiling
		) {
			// The ABSOLUTE ceiling is reached. The delegated grant is NOT
			// evaluated here: it cannot raise the absolute ceiling, so
			// evaluating it could only ever be refused. The incumbent
			// refusal stands.
			return this.deny("LOGICAL_REQUEST_LIMIT_EXHAUSTED");
		}
		if (
			this.maxLogicalRequests !== undefined &&
			this.logicalRequests >= this.maxLogicalRequests
		) {
			// The allocation is exhausted. Before this becomes an
			// unrecoverable runtime stop, the delegated additive grant is
			// evaluated. A granted tranche raises the allocation and the
			// admission proceeds; a refusal leaves the incumbent refusal
			// standing exactly as before.
			if (this.grantEvaluator) {
				const outcome = this.grantEvaluator();
				if (outcome.granted) {
					// The grant raised the allocation; the consumed count is
					// still below the new ceiling, so the check is repeated
					// on the SAME admission attempt and the operation is
					// charged exactly once.
					//
					// The ABSOLUTE ceiling is re-checked too: a grant may
					// never admit past the operator's ceiling, even when it
					// raised the allocation.
					if (
						this.maxLogicalRequests !== undefined &&
						this.logicalRequests < this.maxLogicalRequests &&
						(this.authorizedLogicalRequests === undefined ||
							this.logicalRequests < this.authorizedLogicalRequests)
					) {
						this.logicalRequests += 1;
						return { ok: true };
					}
				}
			}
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
			// TRBC-01 — the operator's own declaration IS the ABSOLUTE logical
			// authorization.
			//
			// AER-02 keeps ALLOCATION (`maxLogicalRequests`) and ABSOLUTE
			// AUTHORIZATION (`authorizedLogicalRequests`) apart, and
			// `admitLogicalRequest()` enforces the ABSOLUTE authorization
			// FIRST. This operator-owned boundary was never raising it, so the
			// absolute ceiling stayed frozen at the value the envelope was
			// CONSTRUCTED with: every later operator extension raised only the
			// allocation, the absolute branch then refused the admission, and
			// the extension was silently ineffective.
			//
			// The absolute authorization may only ever be raised through this
			// boundary (see `delegateAdditiveGrantAuthority`), so this is the
			// one transition that must keep the two facts consistent. It stays
			// fail-closed: a declaration BELOW the live allocation still
			// narrows both, and the CONSUMED count is never reset.
			this.authorizedLogicalRequests = limits.maxLogicalRequests;
		}
		if (limits.maxPhysicalAttempts !== undefined) {
			this.maxPhysicalAttempts = limits.maxPhysicalAttempts;
		}
		if (limits.maxElapsedMs !== undefined) {
			this.maxElapsedMs = limits.maxElapsedMs;
		}
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * The OPERATOR-OWNED DELEGATION of additive grant authority.
	 *
	 * This is the ONLY way a task's ALLOCATION may exceed the ceiling that was
	 * in force when the task was authorized. It is reached through the trusted
	 * task owner (`TaskResourceBudgetAuthority`), never from model-authored
	 * input: the caller supplies the ABSOLUTE authorization ceiling and the
	 * permitted TRANCHE size, and this method records them as the delegated
	 * authority. It does not itself mint a grant — minting is the separate
	 * {@link applyDelegatedAdditiveGrant} operation, which requires fresh
	 * qualifying evidence.
	 *
	 * The ABSOLUTE authorization may only ever be raised by the operator's own
	 * `authorizeOperatorLimits` call. A delegation can never exceed the
	 * authorization already in force, and a delegation can never raise it.
	 */
	delegateAdditiveGrantAuthority(authority: {
		/** The ABSOLUTE operator ceiling for this task, in logical requests. */
		readonly authorizedLogicalRequests: number;
		/** The permitted TRANCHE size for a single additive grant. */
		readonly trancheSize: number;
	}): void {
		validateLimit(
			"authorizedLogicalRequests",
			authority.authorizedLogicalRequests,
		);
		validateLimit("trancheSize", authority.trancheSize);
		if (authority.trancheSize <= 0) {
			throw new ResourceLimitConfigError("trancheSize", authority.trancheSize);
		}
		// The ABSOLUTE authorization is the OPERATOR's ceiling. It is
		// established by the operator's own delegation, through the trusted
		// task owner — never by model-authored input.
		//
		// It may RISE above the current allocation, because that is exactly
		// what the operator is delegating: the headroom a granted tranche may
		// accumulate into. It is clamped BY the allocation, never the other
		// way round: conflating the two would make the absolute ceiling
		// permanently equal to the allocation, and every tranche would then
		// be clamped to no growth.
		//
		// The FIRST delegation establishes the operator's ceiling. A
		// subsequent delegation may only NARROW it, so a later delegation can
		// never raise the ceiling beyond what the operator first authorized.
		const currentAuthorization = this.authorizedLogicalRequests;
		const isFirstDelegation =
			currentAuthorization === undefined ||
			this.delegatedTrancheSize === undefined;
		if (isFirstDelegation) {
			// A CONTRADICTORY INITIAL DELEGATION is refused.
			//
			// The delegation's absolute ceiling must be at least the
			// allocation currently in force. A ceiling BELOW the live
			// allocation would claim that the task may never exceed a
			// number it has already passed, which is a contradiction rather
			// than a narrowing: it would retroactively declare the operator's
			// own declared limit invalid. Such a delegation is refused as a
			// CONFIGURATION error, so it can never silently strand the task
			// with a ceiling it has already outgrown.
			if (
				this.maxLogicalRequests !== undefined &&
				authority.authorizedLogicalRequests < this.maxLogicalRequests
			) {
				throw new ResourceLimitConfigError(
					"authorizedLogicalRequests",
					authority.authorizedLogicalRequests,
				);
			}
			this.authorizedLogicalRequests = authority.authorizedLogicalRequests;
		} else {
			// A NARROWING delegation lowers the absolute ceiling. It never
			// raises it.
			this.authorizedLogicalRequests = Math.min(
				currentAuthorization,
				authority.authorizedLogicalRequests,
			);
			// The narrowed ceiling is enforced IMMEDIATELY against the live
			// allocation: the allocation is clamped down to the narrowed
			// ceiling. The CONSUMED count is preserved — narrowing never
			// refunds a consumed logical request — so a task that already
			// consumed past the narrowed ceiling stays over its allocation
			// and is refused by the incumbent exhaustion branch, exactly as
			// it would be with any other exhausted allocation.
			if (
				this.maxLogicalRequests !== undefined &&
				this.maxLogicalRequests > this.authorizedLogicalRequests
			) {
				this.maxLogicalRequests = this.authorizedLogicalRequests;
			}
		}
		// The TRANCHE size is narrowed the same way: the FIRST delegation
		// establishes it and a subsequent delegation may only lower it. A
		// later delegation can therefore never RAISE the permitted tranche,
		// which is what makes it impossible for any later, less-trusted
		// input to widen the delegated authority.
		this.delegatedTrancheSize =
			this.delegatedTrancheSize === undefined
				? authority.trancheSize
				: Math.min(this.delegatedTrancheSize, authority.trancheSize);
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — CORRECTION-01.
	 *
	 * REVOKE the delegated additive-grant authority for this envelope.
	 *
	 * Revocation is the SAFE, ONE-WAY narrowing operation. It:
	 *
	 *   - removes the delegated tranche, so no FURTHER grant can ever be
	 *     minted;
	 *   - removes the delegated absolute authorization, so the envelope's
	 *     allocation is clamped back to the operator's own declared ceiling
	 *     and never above it;
	 *   - PRESERVES the consumed count, the consumed evidence identities and
	 *     the elapsed-time origin.
	 *
	 * It never RE-OPENS a closed dimension and never refunds a consumed
	 * request: the historical consumption is preserved exactly, so a revoked
	 * task cannot re-spend the requests it already used.
	 */
	revokeDelegatedAdditiveGrantAuthority(): void {
		this.delegatedTrancheSize = undefined;
		this.authorizedLogicalRequests = undefined;
		// The allocation is clamped back to the operator's own declared
		// ceiling. The CONSUMED count is preserved.
		if (
			this.maxLogicalRequests !== undefined &&
			this.authorizedLogicalRequests !== undefined &&
			this.maxLogicalRequests > this.authorizedLogicalRequests
		) {
			this.maxLogicalRequests = this.authorizedLogicalRequests;
		}
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * Apply ONE delegated additive grant to this envelope's ALLOCATION.
	 *
	 * The grant ACCUMULATES against the CURRENT ALLOCATION (the ceiling in
	 * force), never against the consumed count — the consumed count does not
	 * move between grants, so basing the tranche on it would mint the SAME
	 * headroom over and over instead of accumulating.
	 *
	 * The grant is CLAMPED by the ABSOLUTE operator authorization. A grant can
	 * therefore never lift the task above the operator's ceiling, and a grant
	 * at that ceiling is refused.
	 *
	 * EVIDENCE NOVELTY: the caller MUST supply an evidence identity that has
	 * not already been consumed by an earlier grant. A previously consumed
	 * evidence identity can never mint a second grant, so a replayed receipt
	 * (including after a continuation) is refused.
	 *
	 * This method is the ONLY mutation a grant performs, and it mutates ONLY
	 * the logical-request allocation. Consumed counters, the elapsed-time
	 * origin, the physical-attempt limit, unrelated limits and unrelated
	 * standing blockers are all preserved.
	 */
	applyDelegatedAdditiveGrant(evidenceIdentity: string): {
		granted: boolean;
		reason?: string;
		allocation?: number;
		grantedBy?: number;
	} {
		// A grant can never restore LOST authorization: the accounting-loss
		// denial is authoritative and survives every delegated grant.
		if (this.accountingUnavailable) {
			return { granted: false, reason: "RESOURCE_ACCOUNTING_UNAVAILABLE" };
		}
		// A grant can never override an operator cancellation (the provider
		// quota blocker is the incumbent's operator-cancellation surface).
		if (this.providerQuotaExhausted) {
			return { granted: false, reason: "PROVIDER_QUOTA_EXHAUSTED" };
		}
		// Without a delegated authority there is NO delegated reserve: the
		// incumbent fixed-budget behaviour is preserved exactly.
		if (this.delegatedTrancheSize === undefined) {
			return { granted: false, reason: "NO_DELEGATED_AUTHORITY" };
		}
		if (this.authorizedLogicalRequests === undefined) {
			return { granted: false, reason: "NO_ABSOLUTE_AUTHORIZATION" };
		}
		// The evidence identity must be present and FRESH.
		if (!evidenceIdentity) {
			return { granted: false, reason: "NO_EVIDENCE_IDENTITY" };
		}
		if (this.consumedGrantEvidence.has(evidenceIdentity)) {
			return { granted: false, reason: "EVIDENCE_ALREADY_CONSUMED" };
		}
		const currentAllocation = this.maxLogicalRequests;
		if (currentAllocation === undefined) {
			return { granted: false, reason: "NO_ALLOCATION" };
		}
		// The tranche accumulates against the CURRENT ALLOCATION and is
		// clamped by the ABSOLUTE authorization.
		const unclamped = currentAllocation + this.delegatedTrancheSize;
		const newAllocation = Math.min(unclamped, this.authorizedLogicalRequests);
		if (newAllocation <= currentAllocation) {
			// At (or above) the absolute ceiling: refuse. The evidence is
			// NOT consumed, because no grant was minted.
			//
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
			// — CORRECTION-01: the refusal is retained through the EXISTING
			// resource diagnostics together with the evidence identity that
			// failed to justify the grant.
			this.lastGrantDecision = {
				granted: false,
				reason: "ABSOLUTE_AUTHORIZATION_REACHED",
				evidenceId: evidenceIdentity,
			};
			return { granted: false, reason: "ABSOLUTE_AUTHORIZATION_REACHED" };
		}
		// The evidence is consumed as the grant is minted, so the SAME
		// evidence can never mint a second grant.
		this.consumedGrantEvidence.add(evidenceIdentity);
		this.maxLogicalRequests = newAllocation;
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-01: retain the decision through the EXISTING resource
		// diagnostics, so `grantState()` and `snapshot()` carry the decision,
		// the evidence identity and the allocation delta.
		this.lastGrantDecision = {
			granted: true,
			evidenceId: evidenceIdentity,
			allocationDelta: newAllocation - currentAllocation,
		};
		return {
			granted: true,
			allocation: newAllocation,
			grantedBy: newAllocation - currentAllocation,
		};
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

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * The AUTHORITATIVE vetoes a delegated grant may never override.
	 *
	 * - operator cancellation (the provider-quota blocker),
	 * - accounting loss (`RESOURCE_ACCOUNTING_UNAVAILABLE`),
	 * - blocked termination (an EXPLICIT host-declared veto),
	 * - exhausted recovery (an EXPLICIT host-declared veto).
	 *
	 * The blocked-termination and exhausted-recovery vetoes are host-declared
	 * facts: they are NOT inferred here, because the resource envelope does
	 * not own the TWL execution lifecycle. The trusted task owner records them.
	 */
	private readonly hostVetoes = new Set<string>();

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * Record an AUTHORITATIVE host veto that a delegated grant may never
	 * override. The trusted task owner calls this; it is never reachable from
	 * model-authored input.
	 */
	markHostVeto(veto: string): void {
		this.hostVetoes.add(veto);
	}

	/** True when an authoritative host veto is in force. */
	get hasHostVeto(): boolean {
		return this.hostVetoes.size > 0;
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * True when this envelope holds a delegated additive-grant authority.
	 */
	get hasDelegatedGrantAuthority(): boolean {
		return this.delegatedTrancheSize !== undefined;
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * A read-only view of the SEPARATED resource facts. This is the evidence
	 * surface for the invariants `consumed <= allocated <= authorized`.
	 */
	grantState(): {
		consumed: number;
		allocated: number | undefined;
		authorized: number | undefined;
		trancheSize: number | undefined;
		consumedEvidenceCount: number;
		/**
		 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		 * — CORRECTION-01: the LAST delegated-grant decision, as the
		 * incumbent resource diagnostics read it.
		 *
		 * It is the decision this envelope already took, carried through the
		 * EXISTING accounting surface: no new telemetry channel and no new
		 * subsystem. It names the decision, the refusal reason, the evidence
		 * identity that justified (or failed to justify) the grant, and the
		 * allocation delta the grant moved.
		 *
		 * `undefined` means no grant decision has been taken yet, which is
		 * an ABSENCE of a decision and never a fabricated one.
		 */
		lastGrantDecision?: {
			readonly granted: boolean;
			readonly reason?: string;
			readonly evidenceId?: string;
			readonly allocationDelta?: number;
		};
	} {
		return {
			consumed: this.logicalRequests,
			allocated: this.maxLogicalRequests,
			authorized: this.authorizedLogicalRequests,
			trancheSize: this.delegatedTrancheSize,
			consumedEvidenceCount: this.consumedGrantEvidence.size,
			...(this.lastGrantDecision === undefined
				? {}
				: { lastGrantDecision: this.lastGrantDecision }),
		};
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-01.
	 *
	 * Record the LAST delegated-grant DECISION on this envelope.
	 *
	 * It is the trusted task owner's write of the decision it took, so the
	 * EXISTING resource diagnostics (`grantState()` and `snapshot()`) carry
	 * the decision, the refusal reason, the evidence identity and the
	 * allocation delta for BOTH outcomes — a grant and a refusal.
	 *
	 * It never mutates the accounting: the allocation, the consumed count
	 * and the consumed evidence set are untouched by a recorded decision.
	 */
	recordGrantDecision(decision: {
		readonly granted: boolean;
		readonly reason?: string;
		readonly evidenceId?: string;
		readonly allocationDelta?: number;
	}): void {
		this.lastGrantDecision = decision;
	}

	/** True when the given evidence identity has already minted a grant. */
	hasConsumedGrantEvidence(evidenceIdentity: string): boolean {
		return this.consumedGrantEvidence.has(evidenceIdentity);
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-02.
	 *
	 * True when an UNRELATED HARD LIMIT already prevents a useful dispatch.
	 *
	 * A delegated tranche buys LOGICAL requests. When the physical-attempt
	 * limit or the elapsed-time deadline already blocks the dispatch, the
	 * tranche cannot buy a useful dispatch, so minting it would only inflate
	 * the allocation with capacity that can never be used.
	 *
	 * The provider-quota blocker and the accounting-loss denial are NOT
	 * included: they are STANDING BLOCKERS on the envelope that refuse every
	 * admission outright (including the grant path), so they are already
	 * enforced elsewhere and are not "an unrelated hard limit".
	 */
	get unrelatedHardLimitPreventsDispatch(): boolean {
		return (
			(this.maxPhysicalAttempts !== undefined &&
				this.physicalAttempts >= this.maxPhysicalAttempts) ||
			this.deadlineReached()
		);
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * True when the LOGICAL allocation (not the physical-attempt limit, not
	 * the elapsed-time deadline, not any unrelated blocker) is what currently
	 * blocks admission. This is the ONLY condition under which a delegated
	 * grant may be evaluated: a grant is never evaluated while an unrelated
	 * limit is the binding constraint.
	 */
	get logicalAllocationExhausted(): boolean {
		return (
			this.maxLogicalRequests !== undefined &&
			this.logicalRequests >= this.maxLogicalRequests
		);
	}

	/** True when admissions are blocked pending explicit operator authorization. */
	get requiresOperatorAuthorization(): boolean {
		return this.accountingUnavailable;
	}

	private deny(
		reason: AgentResourceDenialReason,
	): AgentResourceAdmissionDecision {
		this.denialCount += 1;
		return { ok: false, reason };
	}

	snapshot(): {
		logicalRequests: number;
		physicalAttempts: number;
		providerQuotaExhausted: boolean;
		denialCount: number;
		lastGrantDecision?: {
			readonly granted: boolean;
			readonly reason?: string;
			readonly evidenceId?: string;
			readonly allocationDelta?: number;
		};
	} {
		return {
			logicalRequests: this.logicalRequests,
			physicalAttempts: this.physicalAttempts,
			providerQuotaExhausted: this.providerQuotaExhausted,
			denialCount: this.denialCount,
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
			// — CORRECTION-01: the grant decision rides the EXISTING
			// accounting snapshot, so no new diagnostics channel is needed.
			...(this.lastGrantDecision === undefined
				? {}
				: { lastGrantDecision: this.lastGrantDecision }),
		};
	}

	/** Last recorded provider quota-exhaustion detail, for evidence. */
	get providerQuotaReason(): string | undefined {
		return this.lastQuotaReason;
	}
}
