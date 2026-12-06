/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3) — the DEFAULT-OFF compaction
 * SHADOW runtime.
 *
 * It attaches the trusted policy host to the REAL production compaction
 * decision seam and observes it. It NEVER decides anything.
 *
 * The execution relationship is exactly:
 *
 *     incumbent = existingProductionDecision(authoritativeInput)
 *
 *     effective = incumbent
 *
 *     candidate = boundedShadowEvaluation(immutableObservation)
 *
 * The production path does NOT await the candidate: the seam's sink call is
 * SYNCHRONOUS and returns nothing, so the production path continues
 * immediately. The candidate is computed afterwards, on a bounded worker.
 *
 * The candidate has NO reference, callback or capability that can change
 * the effective decision: the host's `observe` entry point never adopts a
 * candidate, and the receipt this runtime publishes is a REPORT, not a
 * decision.
 *
 * DEFAULT OFF: the runtime is only constructed when the operator has
 * explicitly opted in. With the opt-in absent, the runtime does not
 * exist, so there is no evaluator child, no policy compilation, no policy
 * registry read and no enqueued shadow work.
 */
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import {
	type AdmissionRegistry,
	DEFAULT_LIMITS,
	type ExecutionLimits,
	type ProductionCompactionState,
	type TransportFailureReason,
	TrustedPolicyHost,
} from "@cline/policy-host"
import type { CompactionShadowObservation, CompactionShadowSink } from "@cline/shared"
import { recordCompletionIncident } from "../shared/completion-incident-flight-recorder"

/** The SHA-256 of some bytes, as lowercase hex. */
const sha256 = (bytes: string): string => createHash("sha256").update(bytes, "utf8").digest("hex")

/**
 * The environment variable that arms the compaction shadow.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): it reuses the repository's
 * established DEFAULT-OFF experimental env-selector shape (see
 * `resolveExperimentalSandboxMode`), so it introduces no new configuration
 * subsystem.
 *
 * The value must be exactly `"1"` to arm the shadow. Anything else — or an
 * absent variable — leaves it DISARMED (fail closed).
 */
export const HEP_COMPACTION_SHADOW_ENV_VAR = "CLINEMM_EXPERIMENTAL_HEP_SHADOW" as const

/** The value that arms the compaction shadow. */
export const HEP_COMPACTION_SHADOW_ENV_VALUE = "1"

/**
 * Resolve whether the compaction shadow is ARMED.
 *
 * Fail closed: only the exact value `"1"` arms it.
 */
export function resolveHepCompactionShadowMode(env: NodeJS.ProcessEnv = process.env): { armed: boolean } {
	const raw = env[HEP_COMPACTION_SHADOW_ENV_VAR]
	return { armed: raw === HEP_COMPACTION_SHADOW_ENV_VALUE }
}

/** The bounded concurrency and queue capacity of the shadow runtime. */
export interface HepCompactionShadowLimits {
	/** How many shadow evaluations may run at once. */
	readonly maxConcurrent: number
	/** How many shadow observations may WAIT for a worker. */
	readonly maxQueue: number
}

/** The bounded limits used by default. */
export const DEFAULT_HEP_COMPACTION_SHADOW_LIMITS: HepCompactionShadowLimits = {
	maxConcurrent: 2,
	maxQueue: 16,
}

/**
 * The classification of a shadow observation's OUTCOME.
 *
 * These are the dispositions the ACT requires. An ACCEPTED shadow
 * candidate is NEVER classified as an applied production decision: there
 * is no such disposition here, and there is none in the receipt contract.
 */
export type HepCompactionShadowDisposition =
	| "SHADOW_AGREEMENT"
	| "SHADOW_DISAGREEMENT"
	| "SHADOW_REJECTED"
	| "SHADOW_TIMEOUT"
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3): the
	 * evaluation was CANCELLED — the host was disposed, or the transport
	 * reported a cancellation.
	 *
	 * It is a distinct class from a timeout: a timeout means the budget ran
	 * out, a cancellation means the work was withdrawn.
	 */
	| "SHADOW_CANCELLED"
	| "SHADOW_DROPPED"
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
	 * observation could NOT be attributed to an authoritative task and
	 * session, so no evaluation was performed and no identity was
	 * fabricated.
	 *
	 * It is EXPLICIT rather than silent: a receipt that cannot be
	 * attributed says so, instead of carrying a stand-in identifier that
	 * would place it in somebody else's evidence.
	 */
	| "SHADOW_UNATTRIBUTABLE"

/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the identity
 * captured AT OBSERVATION TIME.
 *
 * It is captured ONCE, at the decision boundary, and carried UNCHANGED
 * through the evaluation, the queued receipt, the dropped receipt and the
 * completed receipt. It is never re-read at publication time, so a
 * receipt can never be attributed to an identity that was current only
 * when the evaluation happened to finish.
 *
 * Every field is OPTIONAL because the identity is only ever as
 * authoritative as the production authority that resolved it. A missing
 * field is reported as missing; it is NEVER replaced with a stand-in.
 */
export interface HepCompactionShadowObservationIdentity {
	/** The authoritative task the observation belongs to, when one was resolved. */
	readonly taskId: string | undefined
	/** The authoritative session the observation belongs to, when one was resolved. */
	readonly sessionId: string | undefined
	/** The authoritative execution epoch AT OBSERVATION TIME, when one was resolved. */
	readonly epoch: number | undefined
	/** The opaque decision identity, when the seam minted one. */
	readonly decisionId: string | undefined
	/** The per-session monotonic decision ordinal, when the seam minted one. */
	readonly decisionOrdinal: number | undefined
}

/**
 * The ATTRIBUTION CLASS of a captured observation identity.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the three
 * classes are DISTINCT and are never collapsed:
 *
 *   - `FULLY_ATTRIBUTABLE` — task, session AND epoch were resolved at
 *     observation time, so the receipt belongs to one exact subject.
 *   - `EPOCH_UNRESOLVED`   — task and session were resolved, but the
 *     authoritative execution epoch was NOT. The observation is truthful
 *     and task-attributable, but it cannot be filed under an epoch-scoped
 *     capsule. It is NOT promoted to exact-subject evidence, and no epoch
 *     is ever fabricated for it.
 *   - `UNATTRIBUTABLE`      — the task or the session identity was not
 *     resolved, so the observation cannot be attributed at all.
 *
 * The predecessor collapsed the middle case into the first one: an
 * observation with a task and a session but NO epoch was evaluated as if
 * it were fully attributable, and its receipt was then silently dropped by
 * the epoch-scoped publication boundary. The evidence gap was therefore
 * UNEXPLAINED: the export could not tell "never happened" from "happened
 * but could not be attributed".
 */
export type HepCompactionShadowAttribution = "FULLY_ATTRIBUTABLE" | "EPOCH_UNRESOLVED" | "UNATTRIBUTABLE"

/**
 * Whether a captured identity can be attributed to a task.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the TASK and
 * SESSION identities are what the Flight Recorder scopes a record by, so
 * an observation without them cannot be attributed to an evidence capsule.
 *
 * The FULL attribution class is `classifyHepShadowAttribution`: this
 * predicate answers only the narrower "is it task-attributable at all"
 * question, and is deliberately NOT used to decide whether an observation
 * is exact-subject evidence.
 */
export const isAttributableHepShadowIdentity = (identity: HepCompactionShadowObservationIdentity): boolean =>
	identity.taskId !== undefined && identity.sessionId !== undefined

/**
 * Classify one captured identity into its ATTRIBUTION CLASS.
 *
 * The classification is decided ONCE, at the observation boundary, and it
 * travels with the work item: it is never re-derived at publication time.
 */
export const classifyHepShadowAttribution = (
	identity: HepCompactionShadowObservationIdentity,
): HepCompactionShadowAttribution => {
	if (!isAttributableHepShadowIdentity(identity)) {
		return "UNATTRIBUTABLE"
	}
	return identity.epoch === undefined ? "EPOCH_UNRESOLVED" : "FULLY_ATTRIBUTABLE"
}

/**
 * The correlated receipt one shadow observation produces.
 *
 * It carries the identity of the observation, the disposition, the
 * incumbent and (when there was one) the candidate, and the measured
 * latencies. It carries NO private reasoning and NO raw sensitive context.
 */
export interface HepCompactionShadowReceipt {
	readonly disposition: HepCompactionShadowDisposition
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
	 * ATTRIBUTION CLASS of the observation this receipt describes.
	 *
	 * It is decided ONCE, at the observation boundary, and it travels with
	 * the work item. It is never re-derived at publication time.
	 *
	 * It is what makes the evidence gap EXPLAINABLE: an observation that
	 * was never attributed, an observation that was attributed to a task
	 * but not to an epoch, and an observation that was fully attributed
	 * are three DIFFERENT facts, and the export must be able to tell them
	 * apart instead of presenting all three as "nothing happened".
	 */
	readonly attribution: HepCompactionShadowAttribution
	readonly taskId: string | undefined
	readonly sessionId: string | undefined
	readonly decisionId: string | undefined
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
	 * authoritative execution epoch AT OBSERVATION TIME.
	 *
	 * It travels WITH the receipt, so the record is scoped to the epoch
	 * the decision was OBSERVED in — not to the epoch that happened to be
	 * current when the evaluation finished.
	 */
	readonly epoch: number | undefined
	readonly hookName: string
	readonly invocationRevision: number
	/** THE INCUMBENT: the production decision, unchanged. */
	readonly incumbent: string
	/** The EFFECTIVE decision: always the incumbent. */
	readonly effectiveDecision: string
	/** The shadow candidate, when one was produced. */
	readonly candidate: string | null
	readonly evaluatorMs: number | null
	readonly hostVisibleMs: number
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2): the
	 * EFFECTIVE evaluator budget that was in force for this observation.
	 *
	 * The packaged qualification witness raised the deadline to 20,000 ms
	 * per phase, while the PRODUCTION default is 200 ms for the evaluate
	 * phase. A receipt that does not say which budget was in force cannot
	 * be read: a `SHADOW_TIMEOUT` under the default budget and a latency
	 * measured under the widened witness budget are DIFFERENT facts.
	 *
	 * The budget is recorded, never widened: the shadow's deadline is the
	 * host's own limit, and recording it changes no behaviour.
	 */
	readonly budget: HepCompactionShadowBudget
	readonly reason: string | undefined
	/** The PACKAGED policy's source identity (SHA-256 over its bytes). */
	readonly policySourceSha256: string
	/** The evaluator artefact closure identity the admission was bound to. */
	readonly evaluatorClosureDigest: string
	/** The hook contract identity the admission was bound to. */
	readonly contractDigest: string
	/** The verification domain the policy was verified over. */
	readonly verificationDomain: string
	/** The invariant contract in force at admission. */
	readonly invariantContract: string
	/** The admission and verification disposition. */
	readonly admissionDisposition: string
	/** The HOST's own guard disposition for the candidate. */
	readonly guardDisposition: string
	/** The queue / capacity disposition. */
	readonly queueDisposition: string
	/** The execution mode the shadow ran under. */
	readonly executionMode: string
	/** The evidence classification of the receipt. */
	readonly evidenceClassification: string
	/**
	 * The AUTHORITATIVE INPUT PROVENANCE.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): these are the values as
	 * OBSERVED at the decision boundary. They are NOT claimed to be the
	 * evaluation-time or commit-time values: the shadow may evaluate them
	 * later, and the receipt says so.
	 */
	readonly inputProvenance: {
		readonly requestInputTokens: number
		readonly requestTriggerTokens: number
		readonly maxInputTokens: number
		readonly underestimateFactor: number
		readonly effectiveMode: string
		readonly shouldCompact: boolean
		readonly compactionInitiated: boolean
	}
}

/** What the runtime needs in order to evaluate one observation. */
export interface HepCompactionShadowEvaluationInput {
	/** The packaged policy source. */
	readonly source: string
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the identity
	 * captured AT OBSERVATION TIME.
	 *
	 * It travels with the work item unchanged, so the receipt describes the
	 * observation and not the moment the evaluation happened to finish.
	 */
	readonly identity: HepCompactionShadowObservationIdentity
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
	 * attribution class decided at the observation boundary.
	 *
	 * It travels with the work item unchanged, so the receipt classifies
	 * the OBSERVATION and not the moment the evaluation happened to
	 * finish.
	 */
	readonly attribution: HepCompactionShadowAttribution
	readonly hookName: string
	readonly revision: number
	/** The authoritative incumbent, as production computed it. */
	readonly incumbent: string
	/** The immutable observation of the production decision. */
	readonly observation: CompactionShadowObservation
}

/**
 * The EFFECTIVE evaluator budget that was in force for an observation.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2): the production
 * default is 200 ms for the evaluate phase, while the packaged
 * qualification witness widened the deadline to 20,000 ms per phase.
 *
 * A latency measured under one budget and a latency measured under the
 * other are DIFFERENT facts, so a receipt that does not state its budget
 * cannot be read. The budget is RECORDED, never widened: it is the host's
 * own limit, reported as-is.
 */
export interface HepCompactionShadowBudget {
	/** The compile-phase deadline in milliseconds. */
	readonly maxCompileMs: number
	/** The evaluate-phase deadline in milliseconds. */
	readonly maxEvaluateMs: number
}

/**
 * The frozen identities every shadow receipt carries.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): they bind the receipt to
 * the EXACT policy, evaluator and contract that produced it, so a receipt
 * can never be attributed to a different policy or a different closure.
 */
export interface HepCompactionShadowIdentities {
	readonly policySourceSha256: string
	readonly evaluatorClosureDigest: string
	readonly contractDigest: string
	readonly verificationDomain: string
	readonly invariantContract: string
}

/**
 * The AUTHORITATIVE INPUT PROVENANCE of an observation.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): these are the values as
 * OBSERVED at the decision boundary. The receipt does NOT claim they are
 * the evaluation-time or commit-time values.
 */
const inputProvenanceOf = (observation: CompactionShadowObservation): HepCompactionShadowReceipt["inputProvenance"] => ({
	requestInputTokens: observation.requestInputTokens,
	requestTriggerTokens: observation.requestTriggerTokens,
	maxInputTokens: observation.maxInputTokens,
	underestimateFactor: observation.underestimateFactor,
	effectiveMode: observation.effectiveMode,
	shouldCompact: observation.shouldCompact,
	compactionInitiated: observation.compactionInitiated,
})

/** The outcome of one bounded shadow evaluation. */
export interface HepCompactionShadowEvaluation {
	readonly disposition: HepCompactionShadowDisposition
	readonly candidate: string | null
	readonly evaluatorMs: number | null
	readonly reason: string | undefined
}

/**
 * The receipt publisher.
 *
 * It is INJECTED, so the receipt's carrier is decided by the existing
 * Flight Recorder integration (W4) rather than by this runtime.
 */
export type HepCompactionShadowReceiptPublisher = (receipt: HepCompactionShadowReceipt) => void

/**
 * The DEFAULT-OFF compaction shadow runtime.
 *
 * It is the seam's sink, and it is BOUNDED in every direction:
 *
 *   - bounded QUEUE: at most `maxQueue` observations may wait;
 *   - bounded CONCURRENCY: at most `maxConcurrent` evaluations may run;
 *   - bounded LATENCY: the host's own evaluation budget applies.
 *
 * When the queue is exhausted, the observation is DROPPED with an explicit
 * `SHADOW_DROPPED` receipt. Production execution is never delayed to
 * preserve shadow telemetry.
 *
 * The runtime NEVER decides. The effective decision is the incumbent on
 * every outcome, including every failure.
 */
export class HepCompactionShadowRuntime implements CompactionShadowSink {
	private readonly host: TrustedPolicyHost
	private readonly publisher: HepCompactionShadowReceiptPublisher
	private readonly limits: HepCompactionShadowLimits
	/** The PACKAGED policy source this runtime evaluates. */
	private readonly policySource: string
	/** The frozen identities every receipt carries. */
	private readonly identities: HepCompactionShadowIdentities
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2): the
	 * EFFECTIVE evaluator budget that was in force.
	 *
	 * It is recorded on every receipt so a measured latency can be read
	 * against the deadline it was measured under.
	 */
	private readonly budget: HepCompactionShadowBudget
	/** The extension-owned TASK identity, when it was resolved. */
	private readonly taskIdProvider: (() => string | undefined) | undefined
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
	 * AUTHORITATIVE execution epoch.
	 *
	 * It is read AT OBSERVATION TIME — inside `observeCompactionDecision` —
	 * and carried with the work item, so a receipt is scoped to the epoch
	 * the decision was OBSERVED in rather than the epoch that happened to
	 * be current when the evaluation finished.
	 */
	private readonly epochProvider: (() => number | undefined) | undefined
	private readonly queue: HepCompactionShadowEvaluationInput[] = []
	private active = 0
	private disposed = false
	private droppedCount = 0
	private completedCount = 0
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3): whether a
	 * deferred pump is already scheduled.
	 *
	 * It keeps the deferred start a ONE-SHOT timer: concurrent observations
	 * coalesce into a single scheduled pump rather than one timer each.
	 */
	private pumpScheduled = false
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): the
	 * receipts THIS RUNTIME published, per attribution class.
	 *
	 * They are PER RUNTIME, not per process: a runtime IS one
	 * installation of the shadow, so its counters describe exactly the
	 * observations that installation produced. A process-wide counter
	 * would let a LATER installation inherit an EARLIER one's
	 * observations, which is how a shadow that has never been exercised
	 * is reported as exercised.
	 */
	private readonly attributionCounts: Record<HepCompactionShadowAttribution, number> = {
		FULLY_ATTRIBUTABLE: 0,
		EPOCH_UNRESOLVED: 0,
		UNATTRIBUTABLE: 0,
	}

	constructor(options: {
		host: TrustedPolicyHost
		/**
		 * The PACKAGED policy source.
		 *
		 * It is a fixed file inside the extension's own assets, never a
		 * workspace-authored policy and never an arbitrary registry entry.
		 */
		policySource: string
		/** The frozen identities the receipt carries. */
		identities: HepCompactionShadowIdentities
		/**
		 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2): the
		 * EFFECTIVE evaluator budget.
		 *
		 * It is the host's own limit, reported as-is. When it is absent,
		 * the host's production default applies, and the default is what
		 * the receipt reports.
		 */
		executionLimits?: ExecutionLimits
		/**
		 * The extension-owned TASK identity resolver.
		 *
		 * The core compaction seam has no `taskId` (see
		 * W0-REPOSITORY-AUTHORITY.md §2.5), so the extension resolves it
		 * and the receipt carries the REAL task, which is what lets the
		 * Flight Recorder scope the receipt to the right task.
		 */
		taskIdProvider?: () => string | undefined
		/**
		 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
		 * AUTHORITATIVE execution epoch resolver.
		 *
		 * It is consulted AT OBSERVATION TIME and never at publication time.
		 */
		epochProvider?: () => number | undefined
		publisher: HepCompactionShadowReceiptPublisher
		limits?: HepCompactionShadowLimits
	}) {
		this.host = options.host
		this.policySource = options.policySource
		this.identities = options.identities
		this.taskIdProvider = options.taskIdProvider
		this.epochProvider = options.epochProvider
		this.publisher = options.publisher
		this.limits = options.limits ?? DEFAULT_HEP_COMPACTION_SHADOW_LIMITS
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2): the
		// EFFECTIVE budget is the host's own limit. When the caller does
		// not narrow it, the host's production DEFAULT applies, and the
		// default is what the receipt reports.
		const executionLimits = options.executionLimits ?? DEFAULT_LIMITS
		this.budget = {
			maxCompileMs: executionLimits.maxCompileMs,
			maxEvaluateMs: executionLimits.maxEvaluateMs,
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

	/**
	 * Report the authoritative compaction decision.
	 *
	 * SYNCHRONOUS by contract: it captures the observation, schedules the
	 * bounded work and returns. The production path never awaits a shadow
	 * evaluation.
	 */
	observeCompactionDecision(observation: CompactionShadowObservation): void {
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
		// identity is captured HERE, at the observation boundary, and is
		// carried unchanged from here on.
		//
		// It is NEVER re-read later: reading the task or the epoch at
		// publication time would attribute the receipt to whichever
		// identity happened to be current when the evaluation finished,
		// which is a DIFFERENT observation from the one that was made.
		const identity = this.captureIdentity(observation)
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
		// ATTRIBUTION CLASS is decided HERE, at the observation boundary,
		// and it travels with the work item.
		//
		// It is never re-derived later: re-deriving it would reclassify
		// the observation by whatever identity happened to be resolved when
		// the evaluation finished, which is a DIFFERENT observation.
		const attribution = classifyHepShadowAttribution(identity)
		if (this.disposed) {
			// A disposed runtime refuses the work. The observation is
			// reported as dropped so the refusal is visible.
			this.publishDrop(identity, observation, "the shadow runtime is disposed", attribution)
			return
		}
		if (attribution === "UNATTRIBUTABLE") {
			// The authoritative task or session identity was NOT resolved.
			//
			// The observation is still reported, but EXPLICITLY as
			// unattributable: no stand-in identifier is substituted, so
			// the receipt can never be filed under somebody else's task.
			this.publishUnattributable(identity, observation, attribution)
			return
		}
		const input: HepCompactionShadowEvaluationInput = {
			source: this.policySource,
			identity,
			attribution,
			hookName: "compaction",
			revision: identity.decisionOrdinal ?? 0,
			incumbent: observation.compactionInitiated ? "COMPACT" : "NO_COMPACT",
			observation,
		}
		if (this.queue.length >= this.limits.maxQueue) {
			// The queue is exhausted. The observation is DROPPED, and the
			// drop is reported explicitly. Production is never delayed.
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
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): every field
	 * is resolved exactly ONCE, here, at the observation boundary.
	 *
	 * The TASK identity comes from the extension-side resolver and the
	 * EPOCH comes from the authoritative epoch resolver. When either is
	 * ABSENT it stays ABSENT: it is never replaced with the session id, a
	 * placeholder, or any other stand-in.
	 */
	private captureIdentity(observation: CompactionShadowObservation): HepCompactionShadowObservationIdentity {
		return {
			taskId: this.taskIdProvider?.(),
			sessionId: observation.sessionId,
			epoch: this.epochProvider?.(),
			decisionId: observation.decisionId,
			decisionOrdinal: observation.decisionOrdinal,
		}
	}

	/**
	 * Start as many evaluations as the concurrency bound allows.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3): the work is
	 * NOT started inline.
	 *
	 * The predecessor started the evaluation synchronously, inside the
	 * seam's observation callback. The host's PREFLIGHT — the admission
	 * check and the derivation of the live identities, which hashes the
	 * evaluator closure — therefore ran ON the production path, inside the
	 * compaction decision boundary.
	 *
	 * The start is now deferred to a MACROTASK, so the production seam
	 * returns from its synchronous callback before any shadow work begins.
	 * It is a plain one-shot timer: no pool, no scheduler and no new
	 * general-purpose facility is introduced.
	 */
	private pump(): void {
		if (this.pumpScheduled) {
			return
		}
		this.pumpScheduled = true
		setTimeout(() => {
			this.pumpScheduled = false
			this.pumpNow()
		}, 0)
	}

	/**
	 * Start as many evaluations as the concurrency bound allows, NOW.
	 *
	 * The work is started, not awaited: the pump returns immediately and
	 * the evaluation completes on its own schedule.
	 */
	private pumpNow(): void {
		while (this.active < this.limits.maxConcurrent && this.queue.length > 0) {
			const input = this.queue.shift()
			if (!input) {
				return
			}
			this.active += 1
			void this.evaluate(input).finally(() => {
				this.active -= 1
				if (!this.disposed) {
					this.pumpNow()
				}
			})
		}
	}

	/**
	 * Run ONE bounded shadow evaluation and publish its receipt.
	 *
	 * The effective decision is the incumbent on EVERY outcome. A failure,
	 * a timeout and a refusal all leave the effective decision alone.
	 */
	private async evaluate(input: HepCompactionShadowEvaluationInput): Promise<void> {
		const started = performance.now()
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
		// receipt is built from the identity captured AT OBSERVATION TIME.
		const identity = input.identity
		let receipt: HepCompactionShadowReceipt
		try {
			const result = await this.host.observe({
				source: input.source,
				state: HepCompactionShadowRuntime.toProductionState(input.observation),
				invocation: {
					taskId: identity.taskId as string,
					sessionId: identity.sessionId as string,
					hookName: input.hookName,
					revision: input.revision,
				},
				incumbent: input.incumbent as never,
			})
			const candidate = typeof result.candidate === "string" ? result.candidate : null
			const disposition = this.classify(result.disposition, candidate, input.incumbent, result.transportFailureReason)
			receipt = {
				disposition,
				attribution: input.attribution,
				taskId: identity.taskId,
				sessionId: identity.sessionId,
				decisionId: identity.decisionId,
				epoch: identity.epoch,
				hookName: input.hookName,
				invocationRevision: input.revision,
				incumbent: input.incumbent,
				effectiveDecision: input.incumbent,
				candidate,
				evaluatorMs: result.evaluatorMs,
				hostVisibleMs: performance.now() - started,
				budget: this.budget,
				reason: result.reason,
				...this.identityFields(),
				admissionDisposition: result.disposition,
				guardDisposition: result.reason ?? "admissible",
				queueDisposition: "enqueued",
				executionMode: "shadow",
				evidenceClassification: "compaction_shadow_observation",
				inputProvenance: inputProvenanceOf(input.observation),
			}
		} catch (error) {
			receipt = {
				disposition: "SHADOW_REJECTED",
				attribution: input.attribution,
				taskId: identity.taskId,
				sessionId: identity.sessionId,
				decisionId: identity.decisionId,
				epoch: identity.epoch,
				hookName: input.hookName,
				invocationRevision: input.revision,
				incumbent: input.incumbent,
				effectiveDecision: input.incumbent,
				candidate: null,
				evaluatorMs: null,
				hostVisibleMs: performance.now() - started,
				budget: this.budget,
				reason: String(error),
				...this.identityFields(),
				admissionDisposition: "evaluator_failure",
				guardDisposition: "not_evaluated",
				queueDisposition: "enqueued",
				executionMode: "shadow",
				evidenceClassification: "compaction_shadow_observation",
				inputProvenance: inputProvenanceOf(input.observation),
			}
		}
		if (this.disposed) {
			// The work was invalidated by a disposal. The receipt still
			// reports the incumbent as the effective decision.
			this.publish(receipt)
			return
		}
		this.completedCount += 1
		this.publish(receipt)
	}

	/**
	 * Publish ONE receipt, counting its attribution class.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the runtime
	 * is the ONLY producer of receipts, so this is the single point at
	 * which the attribution class is counted. Counting it at the
	 * downstream ring instead would under-count every receipt whose
	 * publisher did not happen to retain it, and the count is precisely
	 * what makes the epoch-unresolved gap visible.
	 */
	private publish(receipt: HepCompactionShadowReceipt): void {
		this.attributionCounts[receipt.attribution] += 1
		countHepCompactionShadowAttribution(receipt.attribution)
		this.publisher(receipt)
	}

	/**
	 * The receipts THIS runtime published, per attribution class.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): the
	 * projection reads the counts of the INSTALLATION it describes, so
	 * the classes are always consistent with the aggregate.
	 */
	get attributionCountsByClass(): Readonly<Record<HepCompactionShadowAttribution, number>> {
		return { ...this.attributionCounts }
	}

	/**
	 * Project the observation onto the PRODUCTION CONTRACT's fields.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): the contract is CLOSED, so
	 * an input carrying the observation's IDENTITY fields (session,
	 * iteration, decision id) would be REJECTED as unknown fields. The
	 * identity is carried by the invocation instead, and the contract
	 * receives exactly the production quantities.
	 */
	private static toProductionState(observation: CompactionShadowObservation): ProductionCompactionState {
		return {
			requestInputTokens: observation.requestInputTokens,
			requestTriggerTokens: observation.requestTriggerTokens,
			maxInputTokens: observation.maxInputTokens,
			underestimateFactor: observation.underestimateFactor,
			effectiveMode: observation.effectiveMode,
			shouldCompact: observation.shouldCompact,
			compactionInitiated: observation.compactionInitiated,
		}
	}

	/** The frozen identity fields every receipt carries. */
	private identityFields(): HepCompactionShadowIdentities {
		return { ...this.identities }
	}

	/**
	 * Classify one evaluation outcome.
	 *
	 * An ACCEPTED candidate is classified as an AGREEMENT or a
	 * DISAGREEMENT. It is NEVER classified as an applied production
	 * decision, because it was not applied.
	 */
	private classify(
		disposition: string,
		candidate: string | null,
		incumbent: string,
		transportFailureReason: TransportFailureReason | undefined,
	): HepCompactionShadowDisposition {
		if (disposition === "CANDIDATE_OBSERVED" && candidate !== null) {
			return candidate === incumbent ? "SHADOW_AGREEMENT" : "SHADOW_DISAGREEMENT"
		}
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3): the
		// failure classes are decided by the TYPED transport reason.
		//
		// The predecessor matched substrings of the host's DISPOSITION
		// string ("TIMEOUT", "BUDGET"), but that vocabulary contains no such
		// member — the budget exhaustion lived in the transport's typed
		// reason, which the host collapsed into prose. Every timeout was
		// therefore classified as a plain rejection, and a cancellation was
		// indistinguishable from it.
		if (transportFailureReason === "evaluation_budget_exhausted" || transportFailureReason === "compile_budget_exhausted") {
			return "SHADOW_TIMEOUT"
		}
		if (transportFailureReason === "cancelled") {
			return "SHADOW_CANCELLED"
		}
		return "SHADOW_REJECTED"
	}

	/**
	 * Publish an explicit drop receipt.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): it carries
	 * the identity captured AT OBSERVATION TIME, so a dropped receipt is
	 * attributed to the same observation the queued and completed receipts
	 * of that observation are attributed to.
	 */
	private publishDrop(
		identity: HepCompactionShadowObservationIdentity,
		observation: CompactionShadowObservation,
		reason: string,
		attribution: HepCompactionShadowAttribution,
	): void {
		const incumbent = observation.compactionInitiated ? "COMPACT" : "NO_COMPACT"
		this.publish({
			disposition: "SHADOW_DROPPED",
			attribution,
			taskId: identity.taskId,
			sessionId: identity.sessionId,
			decisionId: identity.decisionId,
			epoch: identity.epoch,
			hookName: "compaction",
			invocationRevision: identity.decisionOrdinal ?? 0,
			incumbent,
			effectiveDecision: incumbent,
			candidate: null,
			evaluatorMs: null,
			hostVisibleMs: 0,
			budget: this.budget,
			reason,
			...this.identityFields(),
			admissionDisposition: "not_evaluated",
			guardDisposition: "not_evaluated",
			queueDisposition: "dropped",
			executionMode: "shadow",
			evidenceClassification: "compaction_shadow_observation",
			inputProvenance: inputProvenanceOf(observation),
		})
	}

	/**
	 * Publish an EXPLICIT unattributable receipt.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
	 * authoritative task or session identity was not resolved at the
	 * observation boundary.
	 *
	 * The receipt says so explicitly and carries NO stand-in identifier, so
	 * it can never be filed under another task's evidence. The incumbent is
	 * still reported: the observation itself was truthful, and only its
	 * attribution is missing.
	 */
	private publishUnattributable(
		identity: HepCompactionShadowObservationIdentity,
		observation: CompactionShadowObservation,
		attribution: HepCompactionShadowAttribution,
	): void {
		const incumbent = observation.compactionInitiated ? "COMPACT" : "NO_COMPACT"
		const missing = [
			identity.taskId === undefined ? "task" : undefined,
			identity.sessionId === undefined ? "session" : undefined,
		].filter((entry): entry is string => entry !== undefined)
		this.publish({
			disposition: "SHADOW_UNATTRIBUTABLE",
			attribution,
			taskId: identity.taskId,
			sessionId: identity.sessionId,
			decisionId: identity.decisionId,
			epoch: identity.epoch,
			hookName: "compaction",
			invocationRevision: identity.decisionOrdinal ?? 0,
			incumbent,
			effectiveDecision: incumbent,
			candidate: null,
			evaluatorMs: null,
			hostVisibleMs: 0,
			budget: this.budget,
			reason: `the authoritative ${missing.join(" and ")} identity was not resolved at observation time; no evaluation was performed and no identifier was substituted`,
			...this.identityFields(),
			admissionDisposition: "not_evaluated",
			guardDisposition: "not_evaluated",
			queueDisposition: "unattributable",
			executionMode: "shadow",
			evidenceClassification: "compaction_shadow_observation",
			inputProvenance: inputProvenanceOf(observation),
		})
	}

	/**
	 * Dispose the runtime.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3): the queued
	 * work is INVALIDATED EXPLICITLY.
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
 * The packaged assets the shadow needs, and where they live.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): the assets are the PACKAGE's
 * own assets, resolved from the installed extension — never from the
 * workspace and never from a checkout-relative path.
 */
export interface HepCompactionShadowAssets {
	/** The directory that holds the evaluator's runtime assets. */
	readonly assetsDir: string
	/** The packaged policy file. */
	readonly policyPath: string
	/** The packaged operator-approval record. */
	readonly approvalPath: string
	/** The worker script the evaluator child is spawned from. */
	readonly workerPath: string
	/**
	 * The DECLARED schema the evaluator is given.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W6): it is the packaged
	 * schema, beside the packaged worker. The host reads the contract
	 * from HERE rather than from wherever the host module happens to
	 * live, so the contract the host enforces is the contract the
	 * evaluator was given.
	 */
	readonly schemaPath?: string
	/**
	 * The directory that holds the ADMISSION REGISTRY.
	 *
	 * It is SEPARATE from the assets directory on purpose: the registry
	 * holds ONLY admission records, so no other `.json` asset can be
	 * mistaken for a record (and no record can be mistaken for an asset).
	 */
	readonly registryDir: string
}

/** The file names of the packaged assets. */
export const HEP_COMPACTION_SHADOW_ASSET_NAMES = {
	policy: "compaction-shadow-v1.cel",
	approval: "compaction-shadow-v1.admission.json",
	worker: "worker.mjs",
} as const

/** The operator that approved the packaged policy. */
export const HEP_COMPACTION_SHADOW_AUTHORITY = {
	id: "hep-production-shadow-operator",
	description: "the operator who approved the first packaged compaction shadow policy",
} as const

/** The verifier that verified the packaged policy. */
export const HEP_COMPACTION_SHADOW_VERIFIER = "hep-production-shadow-verifier-v1"

/** The installed shadow, when it was installed. */
export interface HepCompactionShadowInstallation {
	/** The sink to hand to the SDK session config. */
	readonly sink: CompactionShadowSink
	/** The runtime, for inspection and disposal. */
	readonly runtime: HepCompactionShadowRuntime
	/**
	 * Release the shadow and every evaluator child it owns.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3): it resolves
	 * only once the release has actually happened, so a teardown that
	 * awaits it really has released the evaluator children.
	 */
	readonly dispose: () => Promise<void>
}

/**
 * Install the compaction shadow, if the operator opted in.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): it returns `undefined` when
 * the opt-in is absent. Nothing is constructed in that case: no host, no
 * transport, no registry read, no policy compilation, no evaluator child.
 * The production path therefore behaves EXACTLY as it does without this
 * feature.
 *
 * When the opt-in IS present, the shadow is installed from the PACKAGED
 * assets only: the packaged policy file and the packaged operator-approval
 * record. The extension never reads a policy from the workspace, and never
 * admits an arbitrary registry entry.
 */
export function installHepCompactionShadow(options: {
	/**
	 * Where the packaged assets live in the installed extension.
	 *
	 * When it is ABSENT, the extension does not carry the packaged
	 * evaluator, so the shadow is UNAVAILABLE and nothing is installed.
	 * HEP then remains simply unavailable, without affecting ClineMM.
	 */
	readonly assets: HepCompactionShadowAssets | undefined
	/** The receipt publisher. */
	readonly publisher: HepCompactionShadowReceiptPublisher
	/** The extension-owned TASK identity resolver. */
	readonly taskIdProvider?: () => string | undefined
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
	 * AUTHORITATIVE execution epoch resolver.
	 *
	 * It is consulted AT OBSERVATION TIME, so the receipt is scoped to the
	 * epoch the decision was observed in.
	 */
	readonly epochProvider?: () => number | undefined
	/**
	 * The EVALUATOR's execution limits.
	 *
	 * They are the host's production limits by default. A witness may
	 * narrow them to exercise a REAL failure mode — a bounded evaluation
	 * that exceeds its budget is a real timeout — exactly as the
	 * predecessor's witnesses narrowed the host's limits.
	 */
	readonly executionLimits?: ExecutionLimits
	/** The limits. */
	readonly limits?: HepCompactionShadowLimits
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
}): HepCompactionShadowInstallation | undefined {
	const armed = options.armed ?? resolveHepCompactionShadowMode(options.env ?? process.env).armed
	// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): the install
	// state is recorded HERE, at the ONE place the shadow is installed, so
	// the availability report cannot drift from what actually happened.
	shadowInstallState = {
		armed,
		reason: armed
			? "the HEP compaction shadow was requested but could not be installed"
			: `the HEP compaction shadow is disabled: ${HEP_COMPACTION_SHADOW_ENV_VAR} is not set`,
	}
	if (!armed) {
		// DEFAULT OFF: nothing is constructed at all.
		return undefined
	}
	if (!options.assets) {
		// The packaged evaluator is not present. HEP is unavailable; the
		// production path is unaffected.
		shadowInstallState.reason =
			"the HEP compaction shadow was requested, but the packaged evaluator assets are absent from the installed extension"
		return undefined
	}
	// The packaged assets are READ defensively.
	//
	// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W6): a missing or unreadable
	// packaged file makes HEP UNAVAILABLE. It must never become an
	// exception thrown into the production path, which is unaffected by
	// HEP in every outcome.
	let policySource: string
	let approval: {
		readonly policySourceSha256: string
		readonly approvalState: string
		readonly authority: { readonly id: string; readonly description: string }
	}
	try {
		policySource = readFileSync(options.assets.policyPath, "utf8")
		// The packaged OPERATOR APPROVAL is read, not minted: the extension
		// admits exactly the reviewed policy and nothing else.
		approval = JSON.parse(readFileSync(options.assets.approvalPath, "utf8")) as {
			readonly policySourceSha256: string
			readonly approvalState: string
			readonly authority: { readonly id: string; readonly description: string }
		}
	} catch {
		// Fail closed: the packaged assets are not readable, so the
		// shadow is not installed and production is unaffected.
		shadowInstallState.reason =
			"the HEP compaction shadow was requested, but the packaged policy or the packaged operator approval could not be read"
		return undefined
	}
	if (approval.approvalState !== "approved") {
		// Fail closed: an unapproved policy is not installed.
		shadowInstallState.reason = "the HEP compaction shadow was requested, but the packaged policy is not operator-approved"
		return undefined
	}
	if (approval.policySourceSha256 !== sha256(policySource)) {
		// Fail closed: the packaged bytes are not the approved bytes.
		shadowInstallState.reason =
			"the HEP compaction shadow was requested, but the packaged policy bytes are not the operator-approved bytes"
		return undefined
	}
	const registry: AdmissionRegistry = {
		root: options.assets.registryDir,
		authority: approval.authority,
		verifierIdentity: HEP_COMPACTION_SHADOW_VERIFIER,
	}
	const host = new TrustedPolicyHost({
		registry,
		hook: "compactionProduction",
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
		// Fail closed: the evaluator closure cannot be derived from the
		// packaged assets (for example the worker was replaced), so the
		// shadow is NOT installed and the production path is unaffected.
		shadowInstallState.reason =
			"the HEP compaction shadow was requested, but the evaluator closure identity could not be derived from the packaged assets"
		return undefined
	}
	const runtime = new HepCompactionShadowRuntime({
		host,
		policySource,
		identities: {
			policySourceSha256: sha256(policySource),
			evaluatorClosureDigest: live.evaluatorArtifactDigest,
			contractDigest: live.contractDigest,
			verificationDomain: live.verificationDomain,
			invariantContract: live.invariantContract,
		},
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2): the
		// receipt reports the SAME limits the host was given. The host
		// falls back to its production default when none are supplied, so
		// the receipt reports the default in that case.
		executionLimits: options.executionLimits ?? DEFAULT_LIMITS,
		taskIdProvider: options.taskIdProvider,
		epochProvider: options.epochProvider,
		publisher: options.publisher,
		limits: options.limits,
	})
	// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): the shadow IS
	// installed, so the availability is no longer UNAVAILABLE. Whether it
	// is AVAILABLE or ARMED_NO_EVENTS depends on whether it has observed
	// anything yet, which the availability report decides.
	shadowInstallState = {
		armed: true,
		reason: "the HEP compaction shadow was installed from the packaged, operator-approved policy",
	}
	// The installation is LIVE from here until it is disposed. It is
	// REGISTERED, not merely flagged: the availability is derived from
	// the live set, so the receipt counts it reports are always the
	// counts of a live installation.
	liveInstallations.add(runtime)
	let disposed = false
	return {
		sink: runtime,
		runtime,
		dispose: async () => {
			if (disposed) {
				return
			}
			disposed = true
			// The installation is no longer live, so the availability must
			// stop reporting it as installed. The predecessor never
			// cleared the flag, so a torn-down shadow was still reported
			// as AVAILABLE.
			//
			// The release from the live set happens SYNCHRONOUSLY, before
			// the evaluator children are awaited: an archive captured the
			// instant the teardown was requested must already see that
			// the shadow is gone, not that it is still being torn down.
			liveInstallations.delete(runtime)
			if (liveInstallations.size === 0) {
				// The recorded reason follows the lifecycle, so the report
				// never says "was installed" while it reports that nothing
				// is installed.
				shadowInstallState = {
					armed: shadowInstallState.armed,
					reason: "the HEP compaction shadow was disposed in this process and is no longer installed",
				}
			}
			await runtime.dispose()
		},
	}
}

/**
 * Resolve the PACKAGED shadow assets from the INSTALLED extension.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W6): the assets are resolved from
 * the extension's own installed asset directory, never from the workspace
 * and never from a checkout-relative path.
 *
 * It returns `undefined` when the packaged assets are ABSENT — a build
 * that does not carry them simply has no shadow, and HEP stays unavailable
 * without affecting ClineMM.
 */
export const resolveInstalledHepCompactionShadowAssets = (extensionPath: string): HepCompactionShadowAssets | undefined => {
	const assetsDir = join(extensionPath, "dist", "runtime-assets", "hep-compaction-shadow")
	const assets: HepCompactionShadowAssets = {
		assetsDir,
		policyPath: join(assetsDir, "policies", HEP_COMPACTION_SHADOW_ASSET_NAMES.policy),
		approvalPath: join(assetsDir, "policies", HEP_COMPACTION_SHADOW_ASSET_NAMES.approval),
		workerPath: join(assetsDir, HEP_COMPACTION_SHADOW_ASSET_NAMES.worker),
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
 * The installed shadow's asset directory, resolved at activation.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3/W6): it is the INSTALLED
 * extension's own asset directory, never a checkout-relative path. It is
 * `undefined` until the extension activation has wired it, so a build
 * that does not carry the assets simply has no shadow.
 */
let installedAssets: HepCompactionShadowAssets | undefined

/**
 * Wire the installed shadow's asset directory.
 *
 * The extension activation calls this with the paths resolved from the
 * installed extension. It is a SETTER rather than a constructor argument
 * because the assets are resolved from the extension context, which is
 * available at activation and not at module load.
 */
export function setHepCompactionShadowAssets(assets: HepCompactionShadowAssets | undefined): void {
	installedAssets = assets
}

/** The installed shadow's asset directory, when it was wired. */
export function getHepCompactionShadowAssets(): HepCompactionShadowAssets | undefined {
	return installedAssets
}

/**
 * The correlated shadow receipts this process has published.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): the receipt is the shadow's
 * ONLY output. It is a REPORT; it is never a decision, and nothing reads
 * it back.
 *
 * The receipts are retained in a bounded ring, because a long-lived
 * extension host must not accumulate receipts without limit. The number
 * dropped is counted, so the loss is never silent.
 *
 * The BINDING of these receipts to the consolidated Flight Recorder is the
 * W4 work item; this is the publication point it binds to.
 */
const MAX_RETAINED_RECEIPTS = 64

const retainedReceipts: HepCompactionShadowReceipt[] = []
let droppedReceipts = 0
let receiptListener: ((receipt: HepCompactionShadowReceipt) => void) | undefined

/**
 * The number of published receipts per ATTRIBUTION CLASS.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the epoch-scoped
 * publication boundary REFUSES a receipt whose epoch was never resolved, so
 * such a receipt never reaches the consolidated Flight Recorder.
 *
 * The predecessor made that refusal SILENT: the observation disappeared
 * from the export with no trace, so a reader could not tell "no
 * compaction was observed" from "a compaction was observed but could not
 * be attributed to an epoch". The counters make the gap COUNTABLE.
 *
 * They are counters of FACTS, never of decisions: nothing reads them back
 * to influence a compaction decision.
 */
const attributionCounts: Record<HepCompactionShadowAttribution, number> = {
	FULLY_ATTRIBUTABLE: 0,
	EPOCH_UNRESOLVED: 0,
	UNATTRIBUTABLE: 0,
}

/**
 * Count one published receipt under its attribution class.
 *
 * It is called by the runtime at its single publish point, so the count
 * covers every receipt the runtime produced regardless of what the
 * downstream publisher did with it.
 */
const countHepCompactionShadowAttribution = (attribution: HepCompactionShadowAttribution): void => {
	attributionCounts[attribution] += 1
}

/**
 * The number of published receipts per attribution class, PROCESS-LIFETIME.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): these counters
 * are the PROCESS-WIDE fact counters: they count every receipt every
 * runtime in this process published, including the receipts of runtimes
 * that have since been DISPOSED.
 *
 * They are NOT the counters the AVAILABILITY projection reports: the
 * availability describes the LIVE installation, so it uses the live
 * installation's own counts. The two are deliberately different scopes —
 * the process counters answer "did this process ever observe anything",
 * the availability answers "is the shadow that is running right now
 * exercised" — and the availability's aggregate is DERIVED from its
 * classes, so the two can never disagree with each other.
 */
export function getHepCompactionShadowAttributionCounts(): Readonly<Record<HepCompactionShadowAttribution, number>> {
	return { ...attributionCounts }
}

/**
 * The AVAILABILITY of the HEP compaction shadow in this process.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): the previous
 * incident archive contained ZERO HEP receipts, and nothing in it
 * distinguished a DISABLED HEP from an UNAVAILABLE one or from an
 * UNEXERCISED one.
 *
 * Those are three DIFFERENT facts about the extension:
 *
 *   DISABLED        - the operator did not request the shadow. Nothing was
 *                     ever installed, so there was nothing to observe. This
 *                     is NOT an evidence gap.
 *   UNAVAILABLE     - the operator DID request the shadow, but the packaged
 *                     assets or the packaged approval could not be used, so
 *                     the capture could not be established. This IS a gap.
 *   ARMED_NO_EVENTS - the shadow was installed and armed, but no compaction
 *                     decision was observed yet. The capture WAS established
 *                     and it observed nothing.
 *   AVAILABLE       - the shadow was installed and observed at least one
 *                     compaction decision.
 */
export type HepCompactionShadowAvailability = "DISABLED" | "UNAVAILABLE" | "ARMED_NO_EVENTS" | "AVAILABLE"

/**
 * The AVAILABILITY REPORT of the HEP compaction shadow.
 *
 * It is a REPORT about the shadow itself. It is never a decision, and
 * nothing reads it back to influence a compaction.
 */
export interface HepCompactionShadowAvailabilityReport {
	readonly availability: HepCompactionShadowAvailability
	/** Whether the operator requested the shadow. */
	readonly armed: boolean
	/** Whether the shadow was actually installed. */
	readonly installed: boolean
	/** The number of receipts the shadow published. */
	readonly receiptCount: number
	/**
	 * The receipts PER ATTRIBUTION CLASS.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): the
	 * aggregate `receiptCount` alone cannot distinguish an observation
	 * that was fully attributed from one whose epoch was unresolved, and
	 * it cannot distinguish either from an observation that belonged to
	 * another task. The classes are exported INDIVIDUALLY so a reader
	 * can tell those cases apart.
	 */
	readonly attributionCounts: Readonly<Record<HepCompactionShadowAttribution, number>>
	/** Why the shadow has the availability it has. */
	readonly reason: string
}

/**
 * The LIVE installations of the shadow in this process.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): an installation
 * is LIVE from the moment it is installed until it is DISPOSED.
 *
 * The availability is derived from this set, so a shadow that was torn
 * down is never reported as installed, and a NEW installation never
 * inherits the observations of a PREVIOUS one. The predecessor kept a
 * single process-wide "installed" flag that the disposal path never
 * cleared, and paired it with process-lifetime receipt counters: a
 * fresh installation that had observed nothing was reported as
 * AVAILABLE because an EARLIER installation had observed something.
 */
const liveInstallations = new Set<HepCompactionShadowRuntime>()

/**
 * The receipts of the LIVE installations, per attribution class.
 *
 * The aggregate `receiptCount` is DERIVED from these classes, so the two
 * can never disagree.
 */
const liveAttributionCounts = (): Record<HepCompactionShadowAttribution, number> => {
	const counts: Record<HepCompactionShadowAttribution, number> = {
		FULLY_ATTRIBUTABLE: 0,
		EPOCH_UNRESOLVED: 0,
		UNATTRIBUTABLE: 0,
	}
	for (const runtime of liveInstallations) {
		const perRuntime = runtime.attributionCountsByClass
		counts.FULLY_ATTRIBUTABLE += perRuntime.FULLY_ATTRIBUTABLE
		counts.EPOCH_UNRESOLVED += perRuntime.EPOCH_UNRESOLVED
		counts.UNATTRIBUTABLE += perRuntime.UNATTRIBUTABLE
	}
	return counts
}

/**
 * The recorded outcome of the MOST RECENT install attempt.
 *
 * It is written by `installHepCompactionShadow`, which is the ONLY place
 * the shadow is ever installed, so the reason cannot drift from reality.
 * Whether the shadow is INSTALLED is NOT recorded here: it is derived
 * from the live installations above.
 */
let shadowInstallState: { armed: boolean; reason: string } = {
	armed: false,
	reason: "the HEP compaction shadow was not installed in this process",
}

/**
 * Classify the HEP compaction shadow's availability from its install
 * state and the receipts it published, per attribution class.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): it is PURE, so
 * every state is directly exercisable, and the live report below cannot
 * drift from the classification it is supposed to make.
 *
 * The aggregate `receiptCount` is DERIVED from the classes, so a reader
 * can never be shown an aggregate that the classes do not support.
 */
export function classifyHepCompactionShadowAvailability(
	state: { readonly armed: boolean; readonly installed: boolean; readonly reason: string },
	attributionCounts: Readonly<Record<HepCompactionShadowAttribution, number>>,
): HepCompactionShadowAvailabilityReport {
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
					? `the HEP compaction shadow was installed and observed ${receiptCount} compaction decision(s)`
					: "the HEP compaction shadow was installed and armed, but no compaction decision was observed",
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
			reason: `the HEP compaction shadow is disabled: ${HEP_COMPACTION_SHADOW_ENV_VAR} is not set`,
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
 * The AVAILABILITY of the HEP compaction shadow in this process.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): it is what
 * turns "the archive contains no HEP receipts" from an AMBIGUOUS fact
 * into a CLASSIFIED one.
 */
export function getHepCompactionShadowAvailability(): HepCompactionShadowAvailabilityReport {
	// The counts are the LIVE installations' counts, so they describe the
	// installation the classification is about — never a previous one.
	const counts = liveAttributionCounts()
	const installed = liveInstallations.size > 0
	if (installed) {
		return classifyHepCompactionShadowAvailability(
			{ armed: true, installed: true, reason: shadowInstallState.reason },
			counts,
		)
	}
	// The shadow is not installed. Whether that is a DISABLEMENT or an
	// UNAVAILABILITY depends on whether the operator REQUESTED it: the
	// request is the only thing that distinguishes "off by choice" from
	// "asked for and could not be established".
	//
	// The LIVE environment is consulted as well as the recorded install
	// state, so a shadow that was REQUESTED but never installed is
	// reported as UNAVAILABLE rather than as DISABLED.
	const requested = shadowInstallState.armed || resolveHepCompactionShadowMode().armed
	return classifyHepCompactionShadowAvailability(
		{
			armed: requested,
			installed: false,
			reason: requested
				? shadowInstallState.armed
					? shadowInstallState.reason
					: "the HEP compaction shadow was requested, but it was never installed in this process"
				: shadowInstallState.reason,
		},
		counts,
	)
}

/**
 * Register the listener that carries a published receipt onward.
 *
 * The Flight Recorder integration registers itself here. Until it does,
 * the receipt is still PUBLISHED — it is observed by the retention ring
 * and by the listener — it simply has no recorder bound to it yet.
 */
export function setHepCompactionShadowReceiptListener(
	listener: ((receipt: HepCompactionShadowReceipt) => void) | undefined,
): void {
	receiptListener = listener
}

/**
 * Publish one correlated shadow receipt.
 *
 * The effective decision on the receipt is ALWAYS the incumbent. An
 * accepted shadow candidate is reported as an agreement or a
 * disagreement, and NEVER as an applied production decision.
 */
export function publishHepCompactionShadowReceipt(receipt: HepCompactionShadowReceipt): void {
	// The attribution class is counted by the RUNTIME, at its single
	// publish point, so the count is not double-counted when this ring
	// retains a receipt the runtime already counted.
	retainedReceipts.push(receipt)
	while (retainedReceipts.length > MAX_RETAINED_RECEIPTS) {
		retainedReceipts.shift()
		droppedReceipts += 1
	}
	try {
		receiptListener?.(receipt)
	} catch {
		// Failure isolation: a broken listener must never affect the
		// production path.
	}
}

/** The receipts published so far, oldest first. */
export function getHepCompactionShadowReceipts(): readonly HepCompactionShadowReceipt[] {
	return retainedReceipts
}

/** The number of receipts dropped by the bounded retention. */
export function getHepCompactionShadowDroppedReceipts(): number {
	return droppedReceipts
}

/**
 * Publish a correlated shadow receipt into the CONSOLIDATED Flight
 * Recorder.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): it uses the EXISTING
 * completion-incident Flight Recorder, so there is NO new diagnostic dump
 * family and NO new record family: the receipt is one more record of the
 * recorder that already captures the export member
 * (`evidence-completion-flight-recorder.jsonl`) and the bundle runtime.
 *
 * The receipt's stage is `compaction_shadow`, which is NOT a barrier stage:
 * a shadow receipt can never be reported as a barrier outcome and can
 * never change a completion lifecycle's authority.
 *
 * The recorded fields are the ones the ACT requires: the task and session
 * identity, the hook and invocation identity, the policy source identity,
 * the evaluator and contract identity, the admission and verification
 * disposition, the authoritative input provenance, the incumbent, the
 * candidate, the guard disposition, the effective decision, the evaluator
 * latency, the host-visible shadow latency, the queue disposition, the
 * execution mode and the evidence classification.
 *
 * NOTHING private is recorded: no reasoning, no message text, no prompt,
 * no tool result and no credential.
 */
export function publishHepCompactionShadowReceiptToFlightRecorder(receipt: HepCompactionShadowReceipt): void {
	// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the epoch is
	// the one captured AT OBSERVATION TIME and carried with the receipt.
	//
	// The epoch is NEVER read again here: reading the CURRENT epoch at
	// publication time would file a late receipt under the epoch that
	// happened to be current when the evaluation finished, which is a
	// DIFFERENT observation.
	const epoch = receipt.epoch
	if (epoch === undefined) {
		// The authoritative epoch was not resolved at observation time, so
		// the receipt cannot be attributed to an epoch-scoped capsule. It
		// is NOT recorded with a stand-in epoch: it stays in the in-process
		// ring, where its unattributable disposition is explicit.
		return
	}
	recordCompletionIncident({
		stage: "compaction_shadow",
		// The disposition is the SHADOW disposition. It is NEVER a claim
		// that the candidate was applied: an accepted candidate is
		// reported as an agreement or a disagreement, and the effective
		// decision below is the incumbent.
		outcome: receipt.disposition,
		sessionId: receipt.sessionId ?? "unknown-session",
		taskId: receipt.taskId,
		epoch,
		predicates: {
			incumbentIsCompaction: receipt.incumbent === "COMPACT",
			candidateIsCompaction: receipt.candidate === null ? null : receipt.candidate === "COMPACT",
			effectiveDecisionEqualsIncumbent: receipt.effectiveDecision === receipt.incumbent,
		},
		detail: {
			hook: receipt.hookName,
			invocationRevision: receipt.invocationRevision,
			decisionId: receipt.decisionId ?? "",
			// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
			// attribution class travels with the record, so a reader can
			// tell a fully attributed observation from one whose epoch was
			// unresolved. The epoch is NEVER fabricated to make a record
			// fit the epoch-scoped capsule.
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
			incumbent: receipt.incumbent,
			candidate: receipt.candidate ?? "none",
			effectiveDecision: receipt.effectiveDecision,
			evaluatorMs: receipt.evaluatorMs ?? -1,
			hostVisibleShadowMs: Math.round(receipt.hostVisibleMs),
			// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2): the
			// EFFECTIVE budget the latency above was measured under.
			//
			// Without it a `SHADOW_TIMEOUT` under the production default
			// and a latency measured under the widened packaged witness
			// budget are indistinguishable in the archive.
			budgetCompileMs: receipt.budget.maxCompileMs,
			budgetEvaluateMs: receipt.budget.maxEvaluateMs,
			// The authoritative input provenance, as OBSERVED at the
			// decision boundary. It is explicitly labelled as observed
			// state, never as evaluation-time or commit-time state.
			inputProvenance: "observed_at_decision_boundary",
			observedRequestInputTokens: receipt.inputProvenance.requestInputTokens,
			observedRequestTriggerTokens: receipt.inputProvenance.requestTriggerTokens,
			observedMaxInputTokens: receipt.inputProvenance.maxInputTokens,
			observedUnderestimateFactor: receipt.inputProvenance.underestimateFactor,
			observedEffectiveMode: receipt.inputProvenance.effectiveMode,
			observedShouldCompact: receipt.inputProvenance.shouldCompact,
			observedCompactionInitiated: receipt.inputProvenance.compactionInitiated,
			reason: receipt.reason ?? "",
		},
	})
}
