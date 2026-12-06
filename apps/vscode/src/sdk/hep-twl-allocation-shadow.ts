/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3) — the DEFAULT-OFF TWL
 * ALLOCATION shadow runtime.
 *
 * It attaches the trusted policy host to the REAL TWL allocation decision
 * boundary and observes it. It NEVER decides anything.
 *
 * THE EXECUTION RELATIONSHIP
 * --------------------------
 *
 *     incumbent  = the existing allocation decision (the kernel commits it)
 *     effective  = incumbent
 *     candidate  = boundedShadowEvaluation(immutableObservation)
 *
 * The production path does NOT await the candidate: the allocation seam's
 * observation call is SYNCHRONOUS and returns nothing, so the production
 * path continues immediately. The candidate is computed afterwards, on a
 * bounded worker, started from a deferred MACROTASK.
 *
 * This is what keeps subprocess evaluation OFF the synchronous Elm
 * transition path: the Elm kernel's transition is committed inside the
 * coordinator's serialized operation chain, and the shadow is only ever
 * enqueued from that chain's pre-check — never awaited there, and never
 * run inline.
 *
 * THE CANDIDATE HAS NO AUTHORITY
 * -------------------------------
 * The candidate has NO reference, callback or capability that can change
 * the effective decision: the host's `observe` entry point never adopts a
 * candidate, and the receipt this runtime publishes is a REPORT, not a
 * decision. The effective decision is the incumbent on EVERY outcome —
 * agreement, disagreement, timeout, rejection or drop.
 *
 * DEFAULT OFF
 * -----------
 * The runtime is only constructed when the operator has explicitly opted
 * in. With the opt-in absent, the runtime does not exist, so there is no
 * evaluator child, no policy compilation, no policy registry read and no
 * enqueued shadow work.
 *
 * THIS IS NOT THE PROGRESS-SENSITIVE-RENEWAL POLICY (PSR01)
 * ---------------------------------------------------------
 * PSR01 REFUSES a same-item renewal whose budget is exhausted, and it can
 * only say "no". This shadow OBSERVES whether a better ALTERNATIVE to the
 * renewal appears to exist, and it can only say "here is a candidate
 * recommendation". The two have disjoint questions and disjoint effects,
 * and neither can change the other.
 */

import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { type AdmissionRegistry, DEFAULT_LIMITS, type ExecutionLimits, TrustedPolicyHost } from "@cline/policy-host"
import { recordCompletionIncident } from "../shared/completion-incident-flight-recorder"
import type { TWLAllocationAdvisoryRecommendation } from "./task-work-ledger/allocation-advisory"

/**
 * The environment variable that arms the TWL allocation shadow.
 *
 * It reuses the repository's established DEFAULT-OFF experimental
 * env-selector shape, so it introduces no new configuration subsystem.
 *
 * The value must be exactly `"1"` to arm the shadow. Anything else — or an
 * absent variable — leaves it DISARMED (fail closed).
 */
export const HEP_TWL_ALLOCATION_SHADOW_ENV_VAR = "CLINEMM_EXPERIMENTAL_HEP_TWL_ALLOCATION_SHADOW" as const

/** The value that arms the TWL allocation shadow. */
export const HEP_TWL_ALLOCATION_SHADOW_ENV_VALUE = "1"

/**
 * Resolve whether the TWL allocation shadow is ARMED.
 *
 * Fail closed: only the exact value `"1"` arms it.
 */
export function resolveHepTwlAllocationShadowMode(env: NodeJS.ProcessEnv = process.env): { armed: boolean } {
	const raw = env[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR]
	return { armed: raw === HEP_TWL_ALLOCATION_SHADOW_ENV_VALUE }
}

/** The bounded concurrency and queue capacity of the shadow runtime. */
export interface HepTwlAllocationShadowLimits {
	/** How many shadow evaluations may run at once. */
	readonly maxConcurrent: number
	/** How many shadow observations may WAIT for a worker. */
	readonly maxQueue: number
}

/** The bounded limits used by default. */
export const DEFAULT_HEP_TWL_ALLOCATION_SHADOW_LIMITS: HepTwlAllocationShadowLimits = {
	maxConcurrent: 2,
	maxQueue: 16,
}

/**
 * The classification of a shadow observation's OUTCOME.
 *
 * There is deliberately NO "applied" disposition: an accepted shadow
 * candidate is NEVER classified as an applied production decision.
 */
export type HepTwlAllocationShadowDisposition =
	| "SHADOW_AGREEMENT"
	| "SHADOW_DISAGREEMENT"
	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the advisory ABSTAINED.
	 *
	 * The policy returned `USE_DEFAULT`: it has no informed opinion, so it
	 * neither agrees nor disagrees with the incumbent. It is deliberately
	 * NOT counted as an agreement.
	 */
	| "SHADOW_ABSTENTION"
	| "SHADOW_REJECTED"
	| "SHADOW_TIMEOUT"
	| "SHADOW_CANCELLED"
	| "SHADOW_DROPPED"
	| "SHADOW_UNATTRIBUTABLE"

/**
 * The attribution class of an observation.
 *
 * It is decided ONCE, at the observation boundary, and it travels with the
 * work item. It is never re-derived at publication time.
 */

/**
 * The context ONE allocation observation is reported with.
 *
 * It carries the identities the coordinator knows at the decision boundary.
 * The runtime resolves the task id and the epoch itself, through its
 * injected providers.
 */
export interface TWLAllocationShadowContext {
	/** The host session the allocation belongs to. */
	readonly sessionId: string | undefined
	/** The work item whose renewal is being considered. */
	readonly itemId: string | undefined
	/** The committed ledger revision the decision was made against. */
	readonly revision: number | undefined
	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the AUTHORITATIVE
	 * disposition of the proposal, when the coordinator can correlate it.
	 *
	 * It is `undefined` at the observation boundary — the PSR01 gate and
	 * the commit outcome happen AFTER it — and it is supplied by the
	 * coordinator when the outcome is known. When it cannot be correlated
	 * safely, the receipt reports the disposition as "unavailable" rather
	 * than guessing one.
	 */
	readonly authoritativeDisposition?: HepTwlAllocationShadowAuthoritativeDisposition
}

/**
 * The identity of ONE allocation observation, captured AT THE OBSERVATION
 * BOUNDARY.
 *
 * Every field is resolved exactly ONCE, here. When a field is ABSENT it
 * stays ABSENT: it is never replaced with the session id, a placeholder, or
 * any other stand-in.
 */
export interface HepTwlAllocationShadowObservationIdentity {
	/** The extension-owned TASK identity. */
	readonly taskId: string | undefined
	/** The host SESSION the allocation belongs to. */
	readonly sessionId: string | undefined
	/** The authoritative execution EPOCH. */
	readonly epoch: number | undefined
	/** The work item whose renewal is being considered. */
	readonly itemId: string | undefined
	/** The committed ledger revision the decision was made against. */
	readonly revision: number | undefined
}

/**
 * The immutable observation of ONE allocation decision.
 *
 * Every field is observed from committed, kernel-owned state at the
 * decision boundary. The receipt does NOT claim these are the
 * evaluation-time or commit-time values.
 */
export interface HepTwlAllocationShadowObservation {
	/** Whether this decision is a SAME-ITEM RENEWAL. */
	readonly isSameItemRenewal: boolean
	/** The incumbent's committed blockers. */
	readonly incumbentBlockers: number
	/** Whether the host owes the incumbent a verdict. */
	readonly incumbentOwnedWait: boolean
	/** The incumbent's DISTINCT host-authoritative receipt identities. */
	readonly incumbentDistinctReceiptIds: number
	/** The incumbent's DISTINCT NEGATIVE host-authoritative receipt identities. */
	readonly incumbentNegativeReceiptIds: number
	/** Whether the host can observe the incumbent's evidence. */
	readonly incumbentObservationCovered: boolean
	/** Whether the incumbent has model-declared progress (WEAK evidence). */
	readonly incumbentDeclaredProgress: boolean
	/** The number of INDEPENDENT eligible alternatives. */
	readonly independentAlternativeCount: number
	/** The incumbent's own child count. */
	readonly incumbentChildCount: number
	/** The incumbent's committed renewal count (EXERCISE, never PROGRESS). */
	readonly incumbentRenewalCount: number
	/** The incumbent's committed expiry count (EXERCISE, never PROGRESS). */
	readonly incumbentExpiryCount: number
}

/**
 * The attribution class of an observation.
 *
 * It is decided ONCE, at the observation boundary, and it travels with the
 * work item. It is never re-derived at publication time.
 */
export type HepTwlAllocationShadowAttribution = "FULLY_ATTRIBUTABLE" | "EPOCH_UNRESOLVED" | "UNATTRIBUTABLE"

/** The FULL attribution class is `classifyHepTwlAllocationShadowAttribution`. */
export const isAttributableHepTwlAllocationShadowIdentity = (identity: {
	readonly taskId: string | undefined
	readonly sessionId: string | undefined
	readonly epoch: number | undefined
}): boolean => classifyHepTwlAllocationShadowAttribution(identity) === "FULLY_ATTRIBUTABLE"

/**
 * Classify the attribution of ONE observation.
 *
 * The three classes are three DIFFERENT facts, and the export must be able
 * to tell them apart instead of presenting all three as "nothing
 * happened".
 */
export function classifyHepTwlAllocationShadowAttribution(identity: {
	readonly taskId: string | undefined
	readonly sessionId: string | undefined
	readonly epoch: number | undefined
}): HepTwlAllocationShadowAttribution {
	if (identity.taskId === undefined || identity.sessionId === undefined) return "UNATTRIBUTABLE"
	if (identity.epoch === undefined) return "EPOCH_UNRESOLVED"
	return "FULLY_ATTRIBUTABLE"
}
/** The frozen identities every shadow receipt carries. */
export interface HepTwlAllocationShadowIdentities {
	readonly policySourceSha256: string
	readonly evaluatorClosureDigest: string
	readonly contractDigest: string
	readonly verificationDomain: string
	readonly invariantContract: string
}

/**
 * The AUTHORITATIVE DISPOSITION of an allocation proposal.
 *
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): it is the outcome the
 * production authority actually produced, never the action that was
 * merely proposed.
 */
export type HepTwlAllocationShadowAuthoritativeDisposition =
	/** The proposal COMMITTED: the proposed action took effect. */
	| "committed"
	/** An authority REFUSED the proposal: the proposed action did NOT take effect. */
	| "refused"
	/** The proposal did not commit. */
	| "not_committed"
	/**
	 * The outcome could not be correlated safely.
	 *
	 * It is reported as unavailable rather than guessed: an uncorrelated
	 * outcome is NEVER reported as a commitment.
	 */
	| "unavailable"

/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the ACTUAL transport
 * limits the shadow evaluator ran under.
 *
 * Every limit the transport enforces is represented, so a receipt can
 * establish the byte, timing, concurrency and cardinality bounds that were
 * actually in force — not merely the two timing ones.
 */
export interface HepTwlAllocationShadowTransportLimits {
	readonly maxCompileMs: number
	readonly maxEvaluateMs: number
	readonly maxSourceBytes: number
	readonly maxInputBytes: number
	readonly maxOutputBytes: number
	readonly maxIpcBytes: number
	readonly maxConcurrentEvaluators: number
	readonly maxCollectionCardinality: number
}

/**
 * The receipt one shadow observation produces.
 *
 * The receipt is a REPORT. It is never a decision, and it never claims that
 * anything was applied.
 */
export interface HepTwlAllocationShadowReceipt {
	readonly disposition: HepTwlAllocationShadowDisposition
	readonly attribution: HepTwlAllocationShadowAttribution
	readonly taskId: string | undefined
	readonly sessionId: string | undefined
	readonly epoch: number | undefined
	/** The work item the observation was about. */
	readonly itemId: string | undefined
	/** The committed ledger revision the observation was made against. */
	readonly invocationRevision: number | undefined
	readonly hookName: string
	/**
	 * THE PROPOSED ACTION: what the production path was PROPOSING at the
	 * observation boundary.
	 *
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): this is a
	 * PROPOSAL-TIME observation, never an authoritative disposition. A
	 * same-item renewal PROPOSES "RENEW", but the proposal may still be
	 * REFUSED by the PSR01 renewal gate, or fail to commit.
	 */
	readonly proposalTimeAction: string
	/**
	 * THE AUTHORITATIVE DISPOSITION of the proposal, as far as it could be
	 * correlated.
	 *
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the predecessor
	 * reported the incumbent as an unconditional "RENEW", which is FALSE
	 * whenever the proposal was refused: a refused renewal renews
	 * nothing. The disposition is now one of:
	 *
	 *   - "committed"   the proposal committed and the incumbent action stands;
	 *   - "refused"     an authority REFUSED the proposal, so the proposed
	 *                   action did NOT take effect;
	 *   - "not_committed" the proposal did not commit;
	 *   - "unavailable" the outcome could not be correlated safely, so it
	 *                   is reported as unavailable rather than guessed.
	 */
	readonly authoritativeDisposition: HepTwlAllocationShadowAuthoritativeDisposition
	/**
	 * The authoritative EFFECTIVE decision, when it is known.
	 *
	 * It is the action that actually took effect. It is NEVER fabricated:
	 * when the outcome is unknown it is `null`, and the receipt says so.
	 */
	readonly effectiveDecision: string | null
	/** The shadow candidate, when one was produced. */
	readonly candidate: string | null
	readonly evaluatorMs: number | null
	readonly hostVisibleMs: number
	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the ACTUAL transport
	 * limits that were in force.
	 *
	 * The predecessor reported only the two TIMING limits, so a receipt
	 * could not establish the byte, concurrency or cardinality bounds the
	 * evaluator actually ran under. Every limit the transport enforces is
	 * reported here.
	 */
	readonly budget: HepTwlAllocationShadowTransportLimits
	readonly reason: string | undefined
	readonly policySourceSha256: string
	readonly evaluatorClosureDigest: string
	readonly contractDigest: string
	readonly verificationDomain: string
	readonly invariantContract: string
	readonly admissionDisposition: string
	readonly guardDisposition: string
	readonly queueDisposition: string
	readonly executionMode: string
	readonly evidenceClassification: string
	/**
	 * The AUTHORITATIVE INPUT PROVENANCE, as OBSERVED at the decision
	 * boundary.
	 */
	readonly inputProvenance: HepTwlAllocationShadowObservation
	/**
	 * Whether the shadow candidate AGREES with, or DISAGREES with, the
	 * incumbent's unconditional same-item renewal.
	 *
	 * This is the DISCRIMINATOR the ACT exists to measure. The incumbent
	 * renews the same item; a candidate that recommends YIELD,
	 * DECOMPOSITION or BLOCKER ESCALATION DISAGREES with it.
	 */
	readonly advisoryAgreement: "agreement" | "disagreement" | "abstention" | "not_evaluated"
	/** The advisory's recommendation, when one was produced. */
	readonly advisoryRecommendation: TWLAllocationAdvisoryRecommendation | null
	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the EXPLICIT
	 * LIMITATIONS of the eligibility PROXY the observation's
	 * "INDEPENDENT eligible alternatives" count was derived through.
	 *
	 * It is carried on the RECEIPT, deliberately NOT inside the policy's
	 * input: the transport strictly validates the policy input against the
	 * hook's declared contract, so a disclosure field inside it would be
	 * rejected as an unknown input field and no candidate would ever be
	 * produced. The disclosure belongs to the OBSERVATION, not to the
	 * policy's input contract.
	 *
	 * The proxy is not a second authority: the kernel still decides whether
	 * a `select_item` is committed. So the reader can never read the count
	 * as the kernel's own eligibility judgement.
	 */
	readonly eligibilityProxyLimitations: readonly string[]
}
/** What the runtime needs in order to evaluate one observation. */
export interface HepTwlAllocationShadowEvaluationInput {
	readonly source: string
	readonly identity: HepTwlAllocationShadowObservationIdentity
	readonly attribution: HepTwlAllocationShadowAttribution
	readonly hookName: string
	readonly revision: number
	/**
	 * The PROPOSAL-TIME action: what the production path was proposing.
	 *
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): it is a proposal, NOT
	 * an authoritative disposition.
	 */
	readonly proposalTimeAction: string
	/**
	 * The AUTHORITATIVE disposition of the proposal, when it is known.
	 *
	 * It is `undefined` when the outcome could not be correlated safely,
	 * and the receipt then reports the disposition as "unavailable".
	 */
	readonly authoritativeDisposition: HepTwlAllocationShadowAuthoritativeDisposition | undefined
	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the EXPLICIT
	 * LIMITATIONS of the eligibility proxy the observation's independent
	 * alternative count was derived through.
	 *
	 * It is carried alongside the observation, deliberately NOT inside the
	 * policy's input: the transport strictly validates the policy input
	 * against the hook's declared contract.
	 */
	readonly eligibilityProxyLimitations: readonly string[]
	readonly observation: HepTwlAllocationShadowObservation
}

/** The receipt publisher. It is INJECTED, so the carrier is decided by the existing Flight Recorder integration. */
export type HepTwlAllocationShadowReceiptPublisher = (receipt: HepTwlAllocationShadowReceipt) => void

/**
 * The DEFAULT-OFF TWL allocation shadow runtime.
 *
 * It is BOUNDED in every direction:
 *
 *   - bounded QUEUE: at most `maxQueue` observations may wait;
 *   - bounded CONCURRENCY: at most `maxConcurrent` evaluations may run;
 *   - bounded LATENCY: the host's own evaluation budget applies.
 *
 * When the queue is exhausted, the observation is DROPPED with an explicit
 * `SHADOW_DROPPED` receipt. Production execution is never delayed to
 * preserve shadow telemetry.
 */
export class HepTwlAllocationShadowRuntime {
	private readonly host: TrustedPolicyHost
	private readonly publisher: HepTwlAllocationShadowReceiptPublisher
	private readonly limits: HepTwlAllocationShadowLimits
	/** The PACKAGED policy source this runtime evaluates. */
	private readonly policySource: string
	/** The frozen identities every receipt carries. */
	private readonly identities: HepTwlAllocationShadowIdentities
	/** The EFFECTIVE evaluator budget that was in force. */
	private readonly budget: HepTwlAllocationShadowTransportLimits
	/** The extension-owned TASK identity resolver. */
	private readonly taskIdProvider: (() => string | undefined) | undefined
	/** The AUTHORITATIVE execution epoch resolver. */
	private readonly epochProvider: (() => number | undefined) | undefined
	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the EXPLICIT
	 * LIMITATIONS of the eligibility proxy every receipt discloses.
	 */
	private readonly eligibilityProxyLimitations: readonly string[]
	private readonly queue: HepTwlAllocationShadowEvaluationInput[] = []
	private active = 0
	private disposed = false
	private droppedCount = 0
	private completedCount = 0
	private pumpScheduled = false
	/** The receipts THIS RUNTIME published, per attribution class. */
	private readonly publishedAttributionCounts: Record<HepTwlAllocationShadowAttribution, number> = {
		FULLY_ATTRIBUTABLE: 0,
		EPOCH_UNRESOLVED: 0,
		UNATTRIBUTABLE: 0,
	}

	constructor(options: {
		host: TrustedPolicyHost
		/** The PACKAGED policy source. Never a workspace-authored policy. */
		policySource: string
		identities: HepTwlAllocationShadowIdentities
		executionLimits?: ExecutionLimits
		taskIdProvider?: () => string | undefined
		epochProvider?: () => number | undefined
		publisher: HepTwlAllocationShadowReceiptPublisher
		limits?: HepTwlAllocationShadowLimits
		/**
		 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the EXPLICIT
		 * limitations of the eligibility proxy every receipt discloses.
		 */
		eligibilityProxyLimitations?: readonly string[]
	}) {
		this.host = options.host
		this.policySource = options.policySource
		this.identities = options.identities
		this.taskIdProvider = options.taskIdProvider
		this.epochProvider = options.epochProvider
		this.publisher = options.publisher
		this.limits = options.limits ?? DEFAULT_HEP_TWL_ALLOCATION_SHADOW_LIMITS
		this.eligibilityProxyLimitations = options.eligibilityProxyLimitations ?? []
		const executionLimits = options.executionLimits ?? DEFAULT_LIMITS
		// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the receipt reports
		// the ACTUAL transport limits, not just the two timing ones, so a
		// receipt can establish the byte, concurrency and cardinality bounds
		// the evaluator really ran under.
		this.budget = {
			maxCompileMs: executionLimits.maxCompileMs,
			maxEvaluateMs: executionLimits.maxEvaluateMs,
			maxSourceBytes: executionLimits.maxSourceBytes,
			maxInputBytes: executionLimits.maxInputBytes,
			maxOutputBytes: executionLimits.maxOutputBytes,
			maxIpcBytes: executionLimits.maxIpcBytes,
			maxConcurrentEvaluators: executionLimits.maxConcurrentEvaluators,
			maxCollectionCardinality: executionLimits.maxCollectionCardinality,
		}
	}

	/** The number of observations dropped because the queue was exhausted. */
	get dropped(): number {
		return this.droppedCount
	}

	/** The number of observations that produced a receipt. */
	get completed(): number {
		return this.completedCount
	}

	/** The number of observations waiting for a worker. */
	get queued(): number {
		return this.queue.length
	}

	/** The number of evaluations currently running. */
	get inFlight(): number {
		return this.active
	}

	/** The receipts this runtime published, per attribution class. */
	get attributionCounts(): Readonly<Record<HepTwlAllocationShadowAttribution, number>> {
		return { ...this.publishedAttributionCounts }
	}

	/**
	 * Report the authoritative allocation decision.
	 *
	 * SYNCHRONOUS by contract: it captures the observation, schedules the
	 * bounded work and returns. The production path never awaits a shadow
	 * evaluation, and no subprocess evaluation ever runs on the
	 * synchronous Elm transition path.
	 */
	observeAllocationDecision(
		observation: HepTwlAllocationShadowObservation,
		context: {
			readonly sessionId: string | undefined
			readonly itemId: string | undefined
			readonly revision: number | undefined
			/**
			 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the
			 * AUTHORITATIVE disposition, when the caller can correlate it.
			 *
			 * It is optional because the disposition is frequently not yet
			 * known at the observation boundary. An absent disposition is
			 * reported as "unavailable" — never guessed.
			 */
			readonly authoritativeDisposition?: HepTwlAllocationShadowAuthoritativeDisposition
		},
	): void {
		const identity = this.captureIdentity(context)
		const attribution = classifyHepTwlAllocationShadowAttribution(identity)
		if (this.disposed) {
			this.publishDrop(identity, observation, "the shadow runtime is disposed", attribution)
			return
		}
		if (attribution === "UNATTRIBUTABLE") {
			this.publishUnattributable(identity, observation, attribution)
			return
		}
		const input: HepTwlAllocationShadowEvaluationInput = {
			source: this.policySource,
			identity,
			attribution,
			hookName: "twlAllocationProduction",
			revision: identity.revision ?? 0,
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the proposal-time
			// action is a PROPOSAL, never an authoritative disposition.
			proposalTimeAction: "RENEW",
			// The authoritative disposition is NOT known at the observation
			// boundary: the PSR01 gate and the commit outcome happen AFTER it.
			// It is resolved by the caller when the outcome can be correlated,
			// and it is reported as "unavailable" when it cannot.
			authoritativeDisposition: context.authoritativeDisposition,
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the EXPLICIT
			// limitations of the eligibility proxy travel with the work
			// item, so the receipt discloses them.
			eligibilityProxyLimitations: this.eligibilityProxyLimitations,
			observation,
		}
		if (this.queue.length >= this.limits.maxQueue) {
			this.droppedCount += 1
			this.publishDrop(identity, observation, "the shadow queue is saturated", attribution)
			return
		}
		this.queue.push(input)
		this.pump()
	}

	/**
	 * Capture the authoritative identity of ONE observation.
	 *
	 * Every field is resolved exactly ONCE, here, at the observation
	 * boundary.
	 */
	private captureIdentity(context: {
		readonly sessionId: string | undefined
		readonly itemId: string | undefined
		readonly revision: number | undefined
	}): HepTwlAllocationShadowObservationIdentity {
		return {
			taskId: this.taskIdProvider?.(),
			sessionId: context.sessionId,
			epoch: this.epochProvider?.(),
			itemId: context.itemId,
			revision: context.revision,
		}
	}

	/**
	 * Start as many evaluations as the concurrency bound allows.
	 *
	 * The work is NOT started inline. The start is deferred to a
	 * MACROTASK, so the production seam returns from its synchronous
	 * observation call before any shadow work begins. It is a plain
	 * one-shot timer: no pool, no scheduler and no new general-purpose
	 * facility is introduced.
	 *
	 * This is what keeps subprocess evaluation OFF the synchronous Elm
	 * transition path.
	 */
	private pump(): void {
		if (this.pumpScheduled) return
		this.pumpScheduled = true
		setTimeout(() => {
			this.pumpScheduled = false
			this.pumpNow()
		}, 0)
	}

	/**
	 * Start as many evaluations as the concurrency bound allows, NOW.
	 *
	 * The work is started, not awaited.
	 */
	private pumpNow(): void {
		while (this.active < this.limits.maxConcurrent && this.queue.length > 0) {
			const input = this.queue.shift()
			if (!input) return
			this.active += 1
			void this.evaluate(input).finally(() => {
				this.active -= 1
				if (!this.disposed) this.pumpNow()
			})
		}
	}

	/**
	 * Run ONE bounded shadow evaluation and publish its receipt.
	 *
	 * The effective decision is the incumbent on EVERY outcome. A failure,
	 * a timeout and a refusal all leave the effective decision alone.
	 */
	private async evaluate(input: HepTwlAllocationShadowEvaluationInput): Promise<void> {
		const started = performance.now()
		const identity = input.identity
		let receipt: HepTwlAllocationShadowReceipt
		try {
			const result = await this.host.observe({
				source: input.source,
				state: input.observation as never,
				invocation: {
					taskId: identity.taskId as string,
					sessionId: identity.sessionId as string,
					hookName: input.hookName,
					revision: input.revision,
				},
				incumbent: "RENEW" as never,
			})
			const candidate = typeof result.candidate === "string" ? result.candidate : null
			const disposition = this.classify(result.disposition, candidate, result.transportFailureReason)
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the incumbent is
			// an unconditional same-item RENEWAL. A candidate that recommends
			// YIELD, DECOMPOSITION or BLOCKER ESCALATION DISAGREES with it;
			// CONTINUE AGREES with it.
			//
			// USE_DEFAULT is the ADVISORY'S ABSTENTION: "this advisory has no
			// informed opinion". It is NOT positive agreement, so it is
			// classified as `abstention` and never counted as agreement.
			const advisoryRecommendation = candidate as TWLAllocationAdvisoryRecommendation | null
			const advisoryAgreement =
				candidate === null
					? "not_evaluated"
					: candidate === "USE_DEFAULT"
						? "abstention"
						: candidate === "CONTINUE"
							? "agreement"
							: "disagreement"
			receipt = {
				disposition,
				attribution: input.attribution,
				taskId: identity.taskId,
				sessionId: identity.sessionId,
				epoch: identity.epoch,
				itemId: identity.itemId,
				invocationRevision: identity.revision,
				hookName: input.hookName,
				proposalTimeAction: input.proposalTimeAction,
				authoritativeDisposition: input.authoritativeDisposition ?? "unavailable",
				// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the effective
				// decision is the proposal-time action ONLY when the
				// proposal actually COMMITTED. Otherwise it is `null`: a
				// refused or uncorrelated proposal has no effective action,
				// and the receipt must not claim one.
				effectiveDecision: input.authoritativeDisposition === "committed" ? input.proposalTimeAction : null,
				candidate,
				evaluatorMs: result.evaluatorMs,
				hostVisibleMs: performance.now() - started,
				budget: this.budget,
				reason: result.reason,
				...this.identities,
				admissionDisposition: result.disposition,
				guardDisposition: result.reason ?? "admissible",
				queueDisposition: "enqueued",
				executionMode: "shadow",
				evidenceClassification: "twl_allocation_shadow_observation",
				inputProvenance: input.observation,
				advisoryAgreement,
				advisoryRecommendation,
				eligibilityProxyLimitations: input.eligibilityProxyLimitations,
			}
		} catch (error) {
			receipt = {
				disposition: "SHADOW_REJECTED",
				attribution: input.attribution,
				taskId: identity.taskId,
				sessionId: identity.sessionId,
				epoch: identity.epoch,
				itemId: identity.itemId,
				invocationRevision: identity.revision,
				hookName: input.hookName,
				proposalTimeAction: input.proposalTimeAction,
				authoritativeDisposition: input.authoritativeDisposition ?? "unavailable",
				effectiveDecision: input.authoritativeDisposition === "committed" ? input.proposalTimeAction : null,
				candidate: null,
				evaluatorMs: null,
				hostVisibleMs: performance.now() - started,
				budget: this.budget,
				reason: String(error),
				...this.identities,
				admissionDisposition: "evaluator_failure",
				guardDisposition: "not_evaluated",
				queueDisposition: "enqueued",
				executionMode: "shadow",
				evidenceClassification: "twl_allocation_shadow_observation",
				inputProvenance: input.observation,
				advisoryAgreement: "not_evaluated",
				advisoryRecommendation: null,
				eligibilityProxyLimitations: input.eligibilityProxyLimitations,
			}
		}
		if (this.disposed) {
			this.publish(receipt)
			return
		}
		this.completedCount += 1
		this.publish(receipt)
	}

	/**
	 * Classify the outcome of ONE bounded evaluation.
	 *
	 * A candidate that matches the incumbent's renewal is an AGREEMENT; one
	 * that proposes a different allocation is a DISAGREEMENT. Neither is
	 * ever an "applied" disposition, because the candidate has no
	 * authority.
	 */
	private classify(
		_disposition: string,
		candidate: string | null,
		transportFailureReason: string | undefined,
	): HepTwlAllocationShadowDisposition {
		if (transportFailureReason === "evaluation_budget_exhausted" || transportFailureReason === "compile_budget_exhausted") {
			return "SHADOW_TIMEOUT"
		}
		if (transportFailureReason === "cancelled") return "SHADOW_CANCELLED"
		if (candidate === null) return "SHADOW_REJECTED"
		// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): USE_DEFAULT is the
		// advisory's ABSTENTION, not agreement with the incumbent. It is
		// reported as an abstention so it is never counted as a positive
		// agreement with the incumbent's renewal.
		if (candidate === "USE_DEFAULT") return "SHADOW_ABSTENTION"
		if (candidate === "CONTINUE") return "SHADOW_AGREEMENT"
		return "SHADOW_DISAGREEMENT"
	}

	/**
	 * Publish ONE receipt, counting its attribution class.
	 *
	 * The runtime is the ONLY producer of receipts, so this is the single
	 * point at which the attribution class is counted.
	 */
	private publish(receipt: HepTwlAllocationShadowReceipt): void {
		this.publishedAttributionCounts[receipt.attribution] += 1
		this.publisher(receipt)
	}

	/** Report a DROPPED observation. The drop is explicit, never silent. */
	private publishDrop(
		identity: HepTwlAllocationShadowObservationIdentity,
		observation: HepTwlAllocationShadowObservation,
		reason: string,
		attribution: HepTwlAllocationShadowAttribution,
	): void {
		this.publish({
			disposition: "SHADOW_DROPPED",
			attribution,
			taskId: identity.taskId,
			sessionId: identity.sessionId,
			epoch: identity.epoch,
			itemId: identity.itemId,
			invocationRevision: identity.revision,
			hookName: "twlAllocationProduction",
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): a dropped
			// observation was never evaluated, so it has NO authoritative
			// disposition and NO effective decision. The proposal-time
			// action is retained as the observation's subject.
			proposalTimeAction: "RENEW",
			authoritativeDisposition: "unavailable",
			effectiveDecision: null,
			candidate: null,
			evaluatorMs: null,
			hostVisibleMs: 0,
			budget: this.budget,
			reason,
			...this.identities,
			admissionDisposition: "not_admitted",
			guardDisposition: "not_evaluated",
			queueDisposition: "dropped",
			executionMode: "shadow",
			evidenceClassification: "twl_allocation_shadow_observation",
			inputProvenance: observation,
			advisoryAgreement: "not_evaluated",
			advisoryRecommendation: null,
			eligibilityProxyLimitations: this.eligibilityProxyLimitations,
		})
	}

	/**
	 * Report an observation that could NOT be attributed.
	 *
	 * No stand-in identifier is substituted, so the receipt can never be
	 * filed under somebody else's task.
	 */
	private publishUnattributable(
		identity: HepTwlAllocationShadowObservationIdentity,
		observation: HepTwlAllocationShadowObservation,
		attribution: HepTwlAllocationShadowAttribution,
	): void {
		this.publish({
			disposition: "SHADOW_UNATTRIBUTABLE",
			attribution,
			taskId: identity.taskId,
			sessionId: identity.sessionId,
			epoch: identity.epoch,
			itemId: identity.itemId,
			invocationRevision: identity.revision,
			hookName: "twlAllocationProduction",
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): an unattributable
			// observation was never evaluated and could never be correlated,
			// so it has NO authoritative disposition and NO effective decision.
			proposalTimeAction: "RENEW",
			authoritativeDisposition: "unavailable",
			effectiveDecision: null,
			candidate: null,
			evaluatorMs: null,
			hostVisibleMs: 0,
			budget: this.budget,
			reason: "the authoritative task or session identity was not resolved",
			...this.identities,
			admissionDisposition: "not_admitted",
			guardDisposition: "not_evaluated",
			queueDisposition: "not_enqueued",
			executionMode: "shadow",
			evidenceClassification: "twl_allocation_shadow_observation",
			inputProvenance: observation,
			advisoryAgreement: "not_evaluated",
			advisoryRecommendation: null,
			eligibilityProxyLimitations: this.eligibilityProxyLimitations,
		})
	}

	/**
	 * Dispose the runtime. Pending work is abandoned, never applied.
	 *
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the queued work is
	 * INVALIDATED EXPLICITLY.
	 *
	 * The predecessor emptied the queue silently, so an observation that
	 * was waiting for a worker vanished without a receipt: its identity was
	 * lost and nothing recorded that it was ever seen. Every queued
	 * observation now receives an explicit drop receipt that carries the
	 * identity captured at observation time.
	 *
	 * The host's evaluator children are terminated and AWAITED, so the
	 * disposal really has released them by the time it resolves. Work
	 * already in flight is not waited for: it observes the disposed host
	 * and publishes its own receipt.
	 */
	async dispose(): Promise<void> {
		if (this.disposed) {
			return
		}
		this.disposed = true
		const queued = this.queue.splice(0, this.queue.length)
		for (const input of queued) {
			this.droppedCount += 1
			this.publishDrop(
				input.identity,
				input.observation,
				"the shadow runtime was disposed while the observation was queued",
				input.attribution,
			)
		}
		await this.host.dispose()
	}
}

/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W0): the PACKAGED assets the
 * TWL allocation shadow needs, and where they live.
 *
 * They are the PACKAGE's own assets, resolved from the installed extension
 * — never from the workspace and never from a checkout-relative path.
 *
 * The shape mirrors `HepCompactionShadowAssets` exactly, so the extension
 * carries ONE established packaged-asset mechanism rather than a second
 * one.
 */
export interface HepTwlAllocationShadowAssets {
	/** The directory that holds the evaluator's runtime assets. */
	readonly assetsDir: string
	/** The packaged policy file. */
	readonly policyPath: string
	/** The packaged operator-approval record. */
	readonly approvalPath: string
	/** The worker script the evaluator child is spawned from. */
	readonly workerPath: string
	/** The DECLARED schema the evaluator is given. */
	readonly schemaPath?: string
	/** The directory that holds the ADMISSION REGISTRY. */
	readonly registryDir: string
}

/**
 * The file names of the packaged TWL allocation shadow assets.
 *
 * They are the PACKAGED policy subject's own names, so the packaged bytes
 * and the approved-subject manifest name the SAME subject.
 */
export const HEP_TWL_ALLOCATION_SHADOW_ASSET_NAMES = {
	policy: "twl-allocation-shadow-v1.cel",
	approval: "twl-allocation-shadow-v1.admission.json",
	worker: "worker.mjs",
} as const

/**
 * The hook the TWL allocation shadow policy is admitted under.
 *
 * It is the SAME contract version the compaction shadow uses, because the
 * shadow evaluator's transport contract is shared; only the hook identity
 * differs.
 */
export const HEP_TWL_ALLOCATION_SHADOW_HOOK = "twlAllocationProduction" as const

/** The verifier that verified the packaged TWL allocation shadow policy. */
export const HEP_TWL_ALLOCATION_SHADOW_VERIFIER = "hep-twl-allocation-shadow-verifier-v1"

/** The sha256 of the packaged policy source. */
const sha256 = (source: string): string => createHash("sha256").update(source, "utf8").digest("hex")

/**
 * The installed TWL allocation shadow's assets, when they were wired.
 *
 * It is `undefined` until the extension activation has wired it, so a
 * build that does not carry the assets simply has no shadow.
 */
let installedAssets: HepTwlAllocationShadowAssets | undefined

/**
 * Wire the installed TWL allocation shadow's asset directory.
 *
 * The extension activation calls this with the paths resolved from the
 * installed extension.
 */
export function setHepTwlAllocationShadowAssets(assets: HepTwlAllocationShadowAssets | undefined): void {
	installedAssets = assets
}

/** The installed TWL allocation shadow's asset directory, when it was wired. */
export function getHepTwlAllocationShadowAssets(): HepTwlAllocationShadowAssets | undefined {
	return installedAssets
}

/**
 * Resolve the PACKAGED TWL allocation shadow assets from the INSTALLED
 * extension.
 *
 * It returns `undefined` when the packaged assets are ABSENT — a build
 * that does not carry them simply has no shadow, and the production path
 * is unaffected.
 */
export const resolveInstalledHepTwlAllocationShadowAssets = (extensionPath: string): HepTwlAllocationShadowAssets | undefined => {
	const assetsDir = join(extensionPath, "dist", "runtime-assets", "hep-twl-allocation-shadow")
	const assets: HepTwlAllocationShadowAssets = {
		assetsDir,
		policyPath: join(assetsDir, "policies", HEP_TWL_ALLOCATION_SHADOW_ASSET_NAMES.policy),
		approvalPath: join(assetsDir, "policies", HEP_TWL_ALLOCATION_SHADOW_ASSET_NAMES.approval),
		workerPath: join(assetsDir, HEP_TWL_ALLOCATION_SHADOW_ASSET_NAMES.worker),
		schemaPath: join(assetsDir, "schemas.json"),
		registryDir: join(assetsDir, "registry"),
	}
	for (const required of [assets.policyPath, assets.approvalPath, assets.workerPath]) {
		if (!existsSync(required)) return undefined
	}
	if (!existsSync(assets.registryDir)) return undefined
	return assets
}

/**
 * The installation of the TWL allocation shadow, when it is installed.
 */
export interface HepTwlAllocationShadowInstallation {
	/** The runtime, for inspection and disposal. */
	readonly runtime: HepTwlAllocationShadowRuntime
	/**
	 * The OBSERVER to attach to the real TWL coordinator.
	 *
	 * It is a SINK: it observes, it never decides. The coordinator calls
	 * it and never awaits it.
	 */
	readonly observer: (observation: HepTwlAllocationShadowObservation, context: TWLAllocationShadowContext) => void
	/**
	 * Release the shadow and every evaluator child it owns.
	 *
	 * It resolves only once the release has actually happened.
	 */
	readonly dispose: () => Promise<void>
}

/**
 * The recorded state of the TWL allocation shadow installation.
 *
 * It is recorded HERE, at the ONE place the shadow is installed, so the
 * availability report cannot drift from what actually happened.
 */
let shadowInstallState: { armed: boolean; reason: string } = {
	armed: false,
	reason: `the TWL allocation shadow is disabled: ${HEP_TWL_ALLOCATION_SHADOW_ENV_VAR} is not set`,
}

/** The live TWL allocation shadow installations in this process. */
const liveInstallations = new Set<HepTwlAllocationShadowRuntime>()

/**
 * The AVAILABILITY of the TWL allocation shadow.
 *
 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): the vocabulary is the SAME
 * closed one the compaction shadow uses, so the consolidated diagnostic
 * capture can classify both shadows with one vocabulary and a reader never
 * has to learn two.
 *
 *   - `DISABLED`         the shadow was not requested at all.
 *   - `UNAVAILABLE`      the shadow WAS requested but could not be
 *                        established (assets absent, policy unreadable,
 *                        not operator-approved, bytes not the approved
 *                        bytes, closure not derivable).
 *   - `ARMED_NO_EVENTS`  the shadow was installed and armed, but no
 *                        allocation decision was observed.
 *   - `AVAILABLE`        the shadow was installed and observed at least one
 *                        decision.
 */
export type HepTwlAllocationShadowAvailability = "DISABLED" | "UNAVAILABLE" | "ARMED_NO_EVENTS" | "AVAILABLE"

/**
 * The availability report of the TWL allocation shadow.
 *
 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): the shape mirrors
 * `HepCompactionShadowAvailabilityReport` EXACTLY, so the consolidated
 * diagnostic capture projects the two shadows through one code path and the
 * two cannot drift apart.
 */
export interface HepTwlAllocationShadowAvailabilityReport {
	/** The availability classification. */
	readonly availability: HepTwlAllocationShadowAvailability
	/** Whether the operator requested the shadow. */
	readonly armed: boolean
	/** Whether the shadow was actually installed. */
	readonly installed: boolean
	/** The number of receipts the shadow published. */
	readonly receiptCount: number
	/**
	 * The receipts PER ATTRIBUTION CLASS.
	 *
	 * The classes are exported INDIVIDUALLY, exactly as the compaction
	 * shadow exports them: the aggregate alone cannot distinguish a fully
	 * attributed observation from an epoch-unresolved one, nor either from
	 * one that belonged to another task.
	 */
	readonly attributionCounts: Readonly<Record<HepTwlAllocationShadowAttribution, number>>
	/** Why the shadow has the availability it has. */
	readonly reason: string
}

/** The recorded installation state, for the availability report. */
export function getHepTwlAllocationShadowInstallState(): { armed: boolean; reason: string } {
	return { ...shadowInstallState }
}

/**
 * Classify the TWL allocation shadow's availability.
 *
 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): it is PURE, so every state
 * is directly exercisable and the live report below cannot drift from the
 * classification it is supposed to make.
 *
 * It mirrors `classifyHepCompactionShadowAvailability` exactly: the
 * aggregate `receiptCount` is DERIVED from the classes, so a reader can
 * never be shown an aggregate the classes do not support, and a shadow
 * that was requested but could not be established is UNAVAILABLE rather
 * than DISABLED.
 */
export function classifyHepTwlAllocationShadowAvailability(
	state: { readonly armed: boolean; readonly installed: boolean; readonly reason: string },
	attributionCounts: Readonly<Record<HepTwlAllocationShadowAttribution, number>>,
): HepTwlAllocationShadowAvailabilityReport {
	const receiptCount =
		attributionCounts.FULLY_ATTRIBUTABLE + attributionCounts.EPOCH_UNRESOLVED + attributionCounts.UNATTRIBUTABLE
	if (state.installed) {
		return {
			availability: receiptCount > 0 ? "AVAILABLE" : "ARMED_NO_EVENTS",
			armed: true,
			installed: true,
			receiptCount,
			attributionCounts,
			reason:
				receiptCount > 0
					? `the TWL allocation shadow was installed and observed ${receiptCount} allocation decision(s)`
					: "the TWL allocation shadow was installed and armed, but no allocation decision was observed",
		}
	}
	// The shadow is not installed. Whether that is a DISABLEMENT or an
	// UNAVAILABILITY depends on whether the operator REQUESTED it: the
	// request is the only thing that distinguishes "off by choice" from
	// "asked for and could not be established".
	if (!state.armed) {
		return {
			availability: "DISABLED",
			armed: false,
			installed: false,
			receiptCount,
			attributionCounts,
			reason: `the TWL allocation shadow is disabled: ${HEP_TWL_ALLOCATION_SHADOW_ENV_VAR} is not set`,
		}
	}
	return {
		availability: "UNAVAILABLE",
		armed: true,
		installed: false,
		receiptCount,
		attributionCounts,
		reason: state.reason,
	}
}

/**
 * The availability of the TWL allocation shadow in this process.
 *
 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): it is the MISSING
 * availability projection. The compaction shadow already had one; the TWL
 * allocation shadow did not, so a consolidated diagnostic capture could
 * report the compaction shadow's availability and stay SILENT about the
 * TWL shadow's — which is precisely the ambiguity this ACT exists to
 * remove. The motivating live run is exactly that case: compaction HEP
 * observations were present and TWL allocation shadow observations were
 * absent, with nothing in the capture that could say whether the TWL
 * shadow was disabled, unavailable or merely unexercised.
 *
 * It mirrors the compaction shadow's report exactly, INCLUDING its
 * attribution scope and its LIFECYCLE scope: the availability is derived
 * from the LIVE installations in this process, so a shadow that was torn
 * down is never reported as installed, and a NEW installation never
 * inherits an EARLIER installation's receipts.
 */
export function getHepTwlAllocationShadowAvailability(): HepTwlAllocationShadowAvailabilityReport {
	const counts: Record<HepTwlAllocationShadowAttribution, number> = {
		FULLY_ATTRIBUTABLE: 0,
		EPOCH_UNRESOLVED: 0,
		UNATTRIBUTABLE: 0,
	}
	for (const runtime of liveInstallations) {
		const perRuntime = runtime.attributionCounts
		counts.FULLY_ATTRIBUTABLE += perRuntime.FULLY_ATTRIBUTABLE
		counts.EPOCH_UNRESOLVED += perRuntime.EPOCH_UNRESOLVED
		counts.UNATTRIBUTABLE += perRuntime.UNATTRIBUTABLE
	}
	const installed = liveInstallations.size > 0
	if (installed) {
		return classifyHepTwlAllocationShadowAvailability(
			{ armed: true, installed: true, reason: shadowInstallState.reason },
			counts,
		)
	}
	// The shadow is not installed. The LIVE environment is consulted as well
	// as the recorded install state, so a shadow that was REQUESTED but
	// never installed is reported as UNAVAILABLE rather than as DISABLED.
	const requested = shadowInstallState.armed || resolveHepTwlAllocationShadowMode().armed
	return classifyHepTwlAllocationShadowAvailability(
		{
			armed: requested,
			installed: false,
			reason: requested
				? shadowInstallState.armed
					? shadowInstallState.reason
					: "the TWL allocation shadow was requested, but it was never installed in this process"
				: shadowInstallState.reason,
		},
		counts,
	)
}

/** The number of live TWL allocation shadow installations. */
export function getHepTwlAllocationShadowLiveInstallationCount(): number {
	return liveInstallations.size
}

/**
 * Install the TWL allocation shadow, if the operator opted in.
 *
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W0): this is the PRODUCTION
 * attachment path. It returns `undefined` when the opt-in is absent, so
 * NOTHING is constructed in the default case: no host, no transport, no
 * registry read, no policy compilation, no evaluator child.
 *
 * When the opt-in IS present, the shadow is installed from the PACKAGED
 * assets only: the packaged policy file and the packaged operator-approval
 * record. The extension never reads a policy from the workspace, and never
 * admits an arbitrary registry entry.
 */
export function installHepTwlAllocationShadow(options: {
	/** Where the packaged assets live in the installed extension. */
	readonly assets: HepTwlAllocationShadowAssets | undefined
	/** The receipt publisher. */
	readonly publisher: HepTwlAllocationShadowReceiptPublisher
	/** The extension-owned TASK identity resolver. */
	readonly taskIdProvider?: () => string | undefined
	/** The AUTHORITATIVE execution epoch resolver. */
	readonly epochProvider?: () => number | undefined
	/** The EVALUATOR's execution limits. */
	readonly executionLimits?: ExecutionLimits
	/** The limits. */
	readonly limits?: HepTwlAllocationShadowLimits
	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the EXPLICIT
	 * limitations of the eligibility proxy every receipt discloses.
	 */
	readonly eligibilityProxyLimitations?: readonly string[]
	/**
	 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W2): the RESOLVED
	 * activation decision, supplied by the centralized feature registry.
	 *
	 * When this is provided it is the SOLE authority for whether the shadow
	 * is armed. It is how an ordinary dogfood launch activates the shadow
	 * with NO individual environment variable: the registry resolves the
	 * effective state (profile default + explicit operator override) and
	 * hands the decision here.
	 *
	 * When it is OMITTED, the legacy env-var opt-in is consulted exactly as
	 * before, so every existing caller and every existing test keeps its
	 * current behaviour.
	 *
	 * It exists precisely so the extension NEVER has to MUTATE
	 * `process.env` to simulate activation: the decision is passed as an
	 * argument, not smuggled in through the environment.
	 */
	readonly armed?: boolean
	/** The environment, for the opt-in. */
	readonly env?: NodeJS.ProcessEnv
}): HepTwlAllocationShadowInstallation | undefined {
	const armed = options.armed ?? resolveHepTwlAllocationShadowMode(options.env ?? process.env).armed
	shadowInstallState = {
		armed,
		reason: armed
			? "the TWL allocation shadow was requested but could not be installed"
			: `the TWL allocation shadow is disabled: ${HEP_TWL_ALLOCATION_SHADOW_ENV_VAR} is not set`,
	}
	if (!armed) {
		// DEFAULT OFF: nothing is constructed at all.
		return undefined
	}
	if (!options.assets) {
		shadowInstallState.reason =
			"the TWL allocation shadow was requested, but the packaged evaluator assets are absent from the installed extension"
		return undefined
	}
	// The packaged assets are READ defensively. A missing or unreadable
	// packaged file makes the shadow UNAVAILABLE. It must never become an
	// exception thrown into the production path.
	let policySource: string
	let approval: {
		readonly policySourceSha256: string
		readonly approvalState: string
		readonly authority: { readonly id: string; readonly description: string }
	}
	try {
		policySource = readFileSync(options.assets.policyPath, "utf8")
		approval = JSON.parse(readFileSync(options.assets.approvalPath, "utf8")) as {
			readonly policySourceSha256: string
			readonly approvalState: string
			readonly authority: { readonly id: string; readonly description: string }
		}
	} catch {
		shadowInstallState.reason =
			"the TWL allocation shadow was requested, but the packaged policy or the packaged operator approval could not be read"
		return undefined
	}
	if (approval.approvalState !== "approved") {
		shadowInstallState.reason = "the TWL allocation shadow was requested, but the packaged policy is not operator-approved"
		return undefined
	}
	if (approval.policySourceSha256 !== sha256(policySource)) {
		shadowInstallState.reason =
			"the TWL allocation shadow was requested, but the packaged policy bytes are not the operator-approved bytes"
		return undefined
	}
	const registry: AdmissionRegistry = {
		root: options.assets.registryDir,
		authority: approval.authority,
		verifierIdentity: HEP_TWL_ALLOCATION_SHADOW_VERIFIER,
	}
	const host = new TrustedPolicyHost({
		registry,
		hook: HEP_TWL_ALLOCATION_SHADOW_HOOK,
		workerPath: options.assets.workerPath,
		...(options.assets.schemaPath ? { schemaPath: options.assets.schemaPath } : {}),
		...(options.executionLimits ? { limits: options.executionLimits } : {}),
	})
	// The frozen identities the receipt carries. They are read from the
	// LIVE host, so the receipt is bound to the very contract and closure
	// the admission was granted against.
	let live: ReturnType<TrustedPolicyHost["liveIdentities"]>
	try {
		live = host.liveIdentities()
	} catch {
		shadowInstallState.reason =
			"the TWL allocation shadow was requested, but the evaluator closure identity could not be derived from the packaged assets"
		return undefined
	}
	const runtime = new HepTwlAllocationShadowRuntime({
		host,
		policySource,
		identities: {
			policySourceSha256: sha256(policySource),
			evaluatorClosureDigest: live.evaluatorArtifactDigest,
			contractDigest: live.contractDigest,
			verificationDomain: live.verificationDomain,
			invariantContract: live.invariantContract,
		},
		executionLimits: options.executionLimits ?? DEFAULT_LIMITS,
		taskIdProvider: options.taskIdProvider,
		epochProvider: options.epochProvider,
		publisher: options.publisher,
		limits: options.limits,
		// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): every receipt
		// discloses the EXPLICIT limitations of the eligibility proxy.
		eligibilityProxyLimitations: options.eligibilityProxyLimitations ?? [],
	})
	shadowInstallState = {
		armed: true,
		reason: "the TWL allocation shadow was installed from the packaged, operator-approved policy",
	}
	// The installation is LIVE from here until it is disposed. It is
	// REGISTERED, not merely flagged.
	liveInstallations.add(runtime)
	let disposed = false
	return {
		runtime,
		// The OBSERVER the real coordinator is given. It is SYNCHRONOUS by
		// contract: it captures the observation, schedules the bounded work
		// and returns. The coordinator never awaits it, so no subprocess
		// evaluation can delay the synchronous Elm transition path.
		observer: (observation, context) => {
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the COMPLETE
			// context is forwarded. The AUTHORITATIVE disposition is the
			// fact the receipt exists to report truthfully: a renewal the
			// PSR01 gate REFUSED has no effective renewal decision, and the
			// record must say so. Reconstructing the context here DROPPED
			// the disposition, so every receipt claimed an unavailable
			// outcome and the refusal was indistinguishable from a
			// committed proposal.
			//
			// The disposition is forwarded EXACTLY as the coordinator
			// resolved it. It is never derived, guessed, or substituted
			// here: an absent disposition stays absent.
			runtime.observeAllocationDecision(observation, {
				sessionId: context.sessionId,
				itemId: context.itemId,
				revision: context.revision,
				authoritativeDisposition: context.authoritativeDisposition,
			})
		},
		dispose: async () => {
			if (disposed) {
				return
			}
			disposed = true
			// The release from the live set happens SYNCHRONOUSLY, before
			// the evaluator children are awaited.
			liveInstallations.delete(runtime)
			if (liveInstallations.size === 0) {
				shadowInstallState = {
					armed: shadowInstallState.armed,
					reason: "the TWL allocation shadow was disposed in this process and is no longer installed",
				}
			}
			await runtime.dispose()
		},
	}
}

/**
 * Publish ONE TWL allocation shadow receipt to the CONSOLIDATED Flight
 * Recorder.
 *
 * This reuses the EXISTING consolidated Flight Recorder, exactly as the
 * compaction shadow does. It introduces no new evidence carrier.
 *
 * The epoch is the one captured AT OBSERVATION TIME and carried with the
 * receipt. The epoch is NEVER read again here: reading the CURRENT epoch
 * at publication time would file a late receipt under the epoch that
 * happened to be current when the evaluation finished, which is a
 * DIFFERENT observation.
 */
export function publishHepTwlAllocationShadowReceiptToFlightRecorder(receipt: HepTwlAllocationShadowReceipt): void {
	const epoch = receipt.epoch
	if (epoch === undefined) {
		// The authoritative epoch was not resolved at observation time, so
		// the receipt cannot be attributed to an epoch-scoped capsule. It
		// is NOT recorded with a stand-in epoch.
		return
	}
	recordCompletionIncident({
		stage: "twl_allocation_shadow",
		// The disposition is the SHADOW disposition. It is NEVER a claim
		// that the candidate was applied: an accepted candidate is
		// reported as an agreement or a disagreement, and the effective
		// decision below is the incumbent.
		outcome: receipt.disposition,
		sessionId: receipt.sessionId ?? "unknown-session",
		taskId: receipt.taskId,
		epoch,
		predicates: {
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the PROPOSAL
			// was a same-item renewal. It says nothing about whether the
			// renewal actually took effect.
			proposedSameItemRenewal: receipt.proposalTimeAction === "RENEW",
			// The candidate proposes a DIFFERENT allocation only when it
			// recommends YIELD, DECOMPOSITION or BLOCKER ESCALATION.
			candidateProposesDifferentAllocation:
				receipt.candidate === null ? null : receipt.candidate !== "CONTINUE" && receipt.candidate !== "USE_DEFAULT",
			// The conservation invariant: the effective decision equals the
			// proposal ONLY when the proposal COMMITTED. A refused or
			// uncorrelated proposal has NO effective decision, and the
			// predicate is then explicitly false rather than vacuously true.
			effectiveDecisionEqualsProposal:
				receipt.effectiveDecision !== null && receipt.effectiveDecision === receipt.proposalTimeAction,
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): whether the
			// proposal actually committed. This is the fact the receipt
			// exists to report truthfully.
			proposalCommitted: receipt.authoritativeDisposition === "committed",
			// Whether an authority REFUSED the proposal.
			proposalRefused: receipt.authoritativeDisposition === "refused",
			// Whether the outcome could be correlated safely.
			dispositionUnavailable: receipt.authoritativeDisposition === "unavailable",
		},
		detail: {
			hook: receipt.hookName,
			invocationRevision: receipt.invocationRevision ?? -1,
			itemId: receipt.itemId ?? "",
			attribution: receipt.attribution,
			policySourceSha256: receipt.policySourceSha256,
			evaluatorClosureDigest: receipt.evaluatorClosureDigest,
			contractDigest: receipt.contractDigest,
			verificationDomain: receipt.verificationDomain,
			invariantContract: receipt.invariantContract,
			admissionDisposition: receipt.admissionDisposition,
			guardDisposition: receipt.guardDisposition,
			queueDisposition: receipt.queueDisposition,
			executionMode: receipt.executionMode,
			evidenceClassification: receipt.evidenceClassification,
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the proposal-time
			// action and the AUTHORITATIVE disposition are reported as
			// separate facts. They are never collapsed into one "incumbent".
			proposalTimeAction: receipt.proposalTimeAction,
			authoritativeDisposition: receipt.authoritativeDisposition,
			candidate: receipt.candidate ?? "none",
			effectiveDecision: receipt.effectiveDecision ?? "none",
			advisoryAgreement: receipt.advisoryAgreement,
			advisoryRecommendation: receipt.advisoryRecommendation ?? "none",
			evaluatorMs: receipt.evaluatorMs ?? -1,
			hostVisibleShadowMs: Math.round(receipt.hostVisibleMs),
			budgetCompileMs: receipt.budget.maxCompileMs,
			budgetEvaluateMs: receipt.budget.maxEvaluateMs,
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the ACTUAL
			// transport limits, so the record establishes the byte,
			// concurrency and cardinality bounds the evaluator ran under.
			budgetSourceBytes: receipt.budget.maxSourceBytes,
			budgetInputBytes: receipt.budget.maxInputBytes,
			budgetOutputBytes: receipt.budget.maxOutputBytes,
			budgetIpcBytes: receipt.budget.maxIpcBytes,
			budgetConcurrentEvaluators: receipt.budget.maxConcurrentEvaluators,
			budgetCollectionCardinality: receipt.budget.maxCollectionCardinality,
			// The authoritative input provenance, as OBSERVED at the
			// decision boundary. It is explicitly labelled as observed
			// state, never as evaluation-time or commit-time state.
			inputProvenance: "observed_at_decision_boundary",
			observedIsSameItemRenewal: receipt.inputProvenance.isSameItemRenewal,
			observedIncumbentBlockers: receipt.inputProvenance.incumbentBlockers,
			observedIncumbentOwnedWait: receipt.inputProvenance.incumbentOwnedWait,
			observedIncumbentDistinctReceiptIds: receipt.inputProvenance.incumbentDistinctReceiptIds,
			observedIncumbentNegativeReceiptIds: receipt.inputProvenance.incumbentNegativeReceiptIds,
			observedIncumbentObservationCovered: receipt.inputProvenance.incumbentObservationCovered,
			observedIncumbentDeclaredProgress: receipt.inputProvenance.incumbentDeclaredProgress,
			observedIndependentAlternativeCount: receipt.inputProvenance.independentAlternativeCount,
			observedIncumbentChildCount: receipt.inputProvenance.incumbentChildCount,
			// The EXERCISE counters are carried for disclosure ONLY. They
			// are never inputs to the candidate: the policy does not read
			// them, and they establish nothing about progress.
			observedIncumbentRenewalCount: receipt.inputProvenance.incumbentRenewalCount,
			observedIncumbentExpiryCount: receipt.inputProvenance.incumbentExpiryCount,
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the EXPLICIT
			// limitations of the eligibility PROXY the independent-alternative
			// count was derived through. The record can therefore never be
			// read as if the proxy were the kernel's own eligibility
			// authority.
			eligibilityProxyLimitations: receipt.eligibilityProxyLimitations.join(","),
			reason: receipt.reason ?? "",
		},
	})
}
