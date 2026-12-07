/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — decision ownership.
 *
 * The host OWNS the incumbent decision and the protected invariants. The
 * policy (CEL) produces a CANDIDATE only. The host validates that candidate
 * independently and computes the disposition itself.
 *
 * ## Why this split exists
 *
 * A policy that both proposes and disposes is a policy that can dispose. The
 * whole point of a trusted host is that the thing being evaluated cannot
 * widen its own authority: it can only ever propose. Everything the host
 * refuses to adopt must leave the incumbent behaviour EXACTLY as it was.
 *
 * ## Dispositions
 *
 * A disposition is DISTINCT from the authoritative state. A fallback is an
 * explicit refusal to act, not a decision, so it is never counted as an
 * applied decision. A witness that only looked at an applied-count would not
 * be able to tell "the evaluator failed and the host fell back" from "the
 * evaluator failed and the host silently did nothing".
 *
 * ## Scoped invocation identity
 *
 * Staleness is decided by the HOST, per SCOPE. The scope is the existing
 * repository vocabulary: `taskId` + `sessionId` + the hook name. Two
 * invocations in DIFFERENT scopes never supersede one another; two
 * invocations in the SAME scope do, and the older one's result is refused.
 * A global counter — which is what the ACT-local probe used — would let an
 * unrelated task's invocation cancel another task's result.
 */
import {
	admitPolicy,
	invariantContractIdentityFor,
	verificationDomainIdentityFor,
	type AdmissionRegistry,
	type AdmissionRejectionReason,
} from "./admission"
import {
	deriveProductionIncumbent,
	guardProductionDecision,
	type ProductionCompactionState,
} from "./production"
import {
	computeEvaluatorArtifactIdentity,
	defaultWorkerPath,
	schemaPathFor,
	type EvaluatorArtifactIdentity,
} from "./artifacts"
import { ENABLED_CEL_FEATURES, ENABLED_CEL_FUNCTIONS } from "./capabilities"
import {
	ENUMERATE_DOMAIN,
	INCUMBENT_DECISION,
	type InvariantVerdict,
	domainStateId,
	guardDecision,
	isMandatoryCompaction,
	type CompactionDecision,
	type CompactionState,
} from "./invariants"
import {
	TWL_INCUMBENT,
	guardTwlAllocationDecision,
	type TwlAllocationState,
} from "./twl-allocation"
import {
	BoundedEvaluatorTransport,
	CONTRACT_VERSION,
	DEFAULT_LIMITS,
	contractIdentity,
	type ExecutionLimits,
	type HookId,
	type TransportFailureReason,
} from "./transport"

/**
 * The scoped identity of one invocation.
 *
 * It composes the identifiers the repository already owns (see
 * W0-REPOSITORY-AUTHORITY.md §6) rather than inventing a new scheme.
 */
export interface InvocationIdentity {
	/** The task the invocation belongs to. */
	readonly taskId: string
	/** The session the invocation belongs to. */
	readonly sessionId: string
	/** The hook the invocation is for, e.g. "PreCompact". */
	readonly hookName: string
	/**
	 * The monotonic revision of the invocation within its scope.
	 *
	 * Two invocations in the same scope with the same revision are the same
	 * invocation; a higher revision supersedes a lower one.
	 */
	readonly revision: number
}

/**
 * The scope key of an invocation.
 *
 * Two invocations are comparable only if their scopes are equal.
 */
export const scopeKeyOf = (identity: InvocationIdentity): string =>
	`${identity.taskId}/${identity.sessionId}/${identity.hookName}`

/** What the host did with an evaluation attempt. */
export type Disposition =
	| "DECISION_APPLIED"
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.1): the candidate was
	 * ADMITTED, EVALUATED and ACCEPTED by the host's own validation, and it
	 * was then REFUSED as a decision.
	 *
	 * This is the disposition of a SHADOW observation: the candidate is
	 * real, the host judged it, and the invocation's authoritative
	 * incumbent stands exactly as it was. It is deliberately NOT
	 * `DECISION_APPLIED`, because it was not applied.
	 */
	| "CANDIDATE_OBSERVED"
	| "REJECTED_AT_ADMISSION"
	| "FALLBACK_EVALUATION_FAILED"
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.2): the evaluator artefact
	 * changed between the admission check and the execution, so the bytes
	 * that would have run are NOT the bytes the admission covered.
	 *
	 * This is a distinct class because it is not a policy failure: it is
	 * an identity failure, and it is the disposition a witness uses to
	 * show that an actual artefact replacement is refused.
	 */
	| "FALLBACK_EVALUATOR_ARTIFACT_CHANGED"
	| "FALLBACK_INVALID_CANDIDATE"
	| "FALLBACK_INVARIANT_VIOLATION"
	| "FALLBACK_STALE_RESULT"
	| "FALLBACK_HOST_DISPOSED"
	| "FALLBACK_ADMISSION_CHANGED"

/**
 * The decision value a host outcome can carry.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): the predecessor's vocabulary
 * (`COMPACT | DEFER | USE_DEFAULT`) describes the SYNTHETIC contract. The
 * production contract has its own vocabulary (`COMPACT | NO_COMPACT |
 * NO_OPINION`), because production compaction has no defer concept.
 *
 * A host instance serves ONE hook, so its outcomes carry that hook's
 * vocabulary.
 */
export type HostDecisionValue = CompactionDecision | "NO_COMPACT" | "NO_OPINION"

/**
 * The state a hook's observation carries.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): a host serves ONE hook, and
 * each hook has its own input shape — the synthetic hook its four
 * booleans, the production hook its measured scalars.
 */
export type HostState = CompactionState | ProductionCompactionState

export interface HostDecision {
	/** The disposition the host computed. */
	readonly disposition: Disposition
	/** The decision the host is acting on: the adopted candidate, or the incumbent. */
	readonly decision: HostDecisionValue
	/** TRUE when the host adopted a candidate (as opposed to keeping the incumbent). */
	readonly applied: boolean
	/** The candidate the policy proposed, when one was produced. */
	readonly candidate: unknown
	/** Why the host refused the candidate, when it refused one. */
	readonly reason?: string
	/** The admission refusal, when the policy was refused before evaluation. */
	readonly admissionReason?: AdmissionRejectionReason
	/** The scoped identity of the invocation this outcome belongs to. */
	readonly invocation: InvocationIdentity
	/** Host-visible latency of the whole attempt. */
	readonly elapsedMs: number
	/** The evaluator's own execution time, when the evaluator reported one. */
	readonly evaluatorMs: number | null
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3): the TYPED
	 * transport failure reason, when the attempt failed.
	 *
	 * It is carried as a TYPE rather than only as prose in `reason`, so a
	 * caller classifies a timeout and a cancellation by their identity and
	 * never by matching a substring of a human-readable message.
	 */
	readonly transportFailureReason?: TransportFailureReason
}

export interface PolicyHostOptions {
	/** The operator-controlled admission registry. */
	readonly registry: AdmissionRegistry
	/**
	 * The hook this host serves.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): a host instance serves ONE
	 * hook, and the hook decides the input contract, the decision
	 * vocabulary, the guard and the invariant contract. The predecessor's
	 * synthetic hook stays the default, so its qualified behaviour is
	 * unchanged.
	 */
	readonly hook?: HookId
	/** The contract revision the host admits against. */
	readonly contractVersion?: string
	/**
	 * A provider for the LIVE contract revision.
	 *
	 * When supplied, the host reads the current contract revision through
	 * this provider both at admission and again when the evaluation result
	 * arrives. That is what makes a contract revision change DURING an
	 * evaluation observable: the result is refused rather than adopted under
	 * a contract it was not evaluated against.
	 */
	readonly contractVersionProvider?: () => string
	/** The execution limits. */
	readonly limits?: ExecutionLimits
	/**
	 * The evaluator artefact identity, overridable for witnesses.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.2): when this is NOT
	 * supplied, the host re-derives the identity LIVE from the filesystem
	 * before every invocation, so an artefact replaced after the host was
	 * constructed is detected rather than admitted.
	 */
	readonly evaluatorArtifact?: EvaluatorArtifactIdentity
	/**
	 * The worker script the evaluator child is spawned from.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.2): the SAME path is used
	 * for the artefact closure and for the spawn, so the admitted identity
	 * and the executed bytes cannot diverge.
	 */
	readonly workerPath?: string
	/**
	 * The schema file the evaluator was given.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W6): it defaults to the schema
	 * BESIDE the worker, because that is the file the worker loads itself.
	 */
	readonly schemaPath?: string
	/**
	 * A provider for the LIVE evaluator artefact identity.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.2): this is the seam a
	 * witness uses to simulate an artefact replacement. It is a PROVIDER of
	 * the identity, never a way to bypass the comparison: the identity it
	 * returns is compared against the admitted record exactly as a
	 * filesystem-derived identity is.
	 */
	readonly evaluatorArtifactProvider?: () => EvaluatorArtifactIdentity
	/** The transport, overridable for witnesses. */
	readonly transport?: BoundedEvaluatorTransport
}

/**
 * The trusted policy host.
 *
 * One instance owns the incumbent decision for the hook. It is the ONLY
 * authority that may change what the host does.
 */
export class TrustedPolicyHost {
	private readonly registry: AdmissionRegistry
	/** The hook this host serves. */
	private readonly hook: HookId
	private readonly contractVersion: string
	private readonly contractVersionProvider: (() => string) | undefined
	private readonly limits: ExecutionLimits
	private readonly transport: BoundedEvaluatorTransport
	private readonly ownsTransport: boolean
	private readonly evaluatorArtifactProvider: () => EvaluatorArtifactIdentity
	private readonly workerPath: string
	/** The schema the evaluator was given, beside the worker. */
	private readonly schemaPath: string

	/**
	 * The AUTHORITATIVE incumbent of an invocation.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.1): this value is NEVER
	 * mutated by an adopted candidate. It is the fallback an invocation
	 * falls back to, and it is therefore the thing the invariant
	 *
	 *     fallback(invocation) == incumbent(invocation)
	 *
	 * is about.
	 *
	 * The predecessor host kept ONE field for both roles, so an adopted
	 * candidate mutated the fallback of every LATER invocation. A policy
	 * that proposed DEFER therefore became the fallback of a subsequent
	 * invocation that required MANDATORY compaction. The two roles are
	 * now separate: an adopted candidate is recorded in `lastAdopted`,
	 * and the authoritative incumbent is only ever changed by the caller
	 * that owns the decision.
	 */
	private authoritativeIncumbent: CompactionDecision = INCUMBENT_DECISION

	/**
	 * The most recently ADOPTED candidate.
	 *
	 * This is HISTORICAL. It is reported by `state()` so an operator can
	 * see what the host last adopted, and it is NEVER used as a fallback.
	 */
	private lastAdopted: CompactionDecision | undefined

	/** Monotonic counter of adopted decisions. */
	private appliedCount = 0

	/** The highest revision seen per scope, used to detect staleness. */
	private readonly latestRevision = new Map<string, number>()

	/**
	 * The maximum number of invocation scopes the host retains.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the scope table is a
	 * diagnostic aid, and an unbounded one is a memory leak in a
	 * long-lived extension host. The oldest scope is dropped first; the
	 * number dropped is counted so the loss is never silent.
	 */
	private static readonly MAX_SCOPES = 128

	/** The number of invocation scopes dropped by the bounded retention. */
	private droppedScopes = 0

	private disposed = false

	constructor(options: PolicyHostOptions) {
		this.registry = options.registry
		this.hook = options.hook ?? "compaction"
		this.contractVersion = options.contractVersion ?? CONTRACT_VERSION
		this.contractVersionProvider = options.contractVersionProvider
		this.limits = options.limits ?? DEFAULT_LIMITS
		this.ownsTransport = options.transport === undefined
		this.workerPath = options.workerPath ?? defaultWorkerPath()
		this.schemaPath = options.schemaPath ?? schemaPathFor(this.workerPath)
		this.transport =
			options.transport ??
			new BoundedEvaluatorTransport(this.limits, { workerPath: this.workerPath, schemaPath: this.schemaPath })
		this.evaluatorArtifactProvider =
			options.evaluatorArtifactProvider ??
			(() =>
				options.evaluatorArtifact ??
				computeEvaluatorArtifactIdentity({
					workerPath: this.workerPath,
					schemaPath: this.schemaPath,
					// ACT-HEP-TWL-EVALUATOR-IDENTITY-01: the live evaluator
					// identity is HOOK-DERIVED, so it is the identity of the
					// evaluator that will run FOR THIS HOOK. A record minted
					// for another hook's evaluator can no longer satisfy it.
					hook: this.hook,
				}))
	}

	/**
	 * The contract revision in force RIGHT NOW.
	 *
	 * When a provider is supplied, the live revision is read through it, so
	 * a revision that changes while an evaluation is running is visible to
	 * the host when the result arrives.
	 */
	private currentContractVersion(): string {
		return this.contractVersionProvider?.() ?? this.contractVersion
	}

	/**
	 * The authoritative state, as an immutable snapshot.
	 *
	 * `decision` is the most recently ADOPTED candidate (or the
	 * authoritative incumbent when nothing has been adopted). It is a
	 * HISTORICAL report; it is never used as a fallback.
	 */
	state(): { readonly decision: CompactionDecision; readonly appliedCount: number } {
		return { decision: this.lastAdopted ?? this.authoritativeIncumbent, appliedCount: this.appliedCount }
	}

	/**
	 * The LIVE evaluator artefact identity.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.2): it is re-derived from
	 * the filesystem at the moment it is needed, so a worker replaced after
	 * the host was constructed produces a DIFFERENT identity and the
	 * admission that covered the original bytes no longer holds.
	 */
	private liveEvaluatorArtifact(): EvaluatorArtifactIdentity {
		return this.evaluatorArtifactProvider()
	}

	/**
	 * The SHA-256 the worker file must have when it is spawned.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.2): taken from the LIVE
	 * closure's worker entry, so the transport refuses to spawn bytes that
	 * are not the bytes the identity covers.
	 */
	private liveWorkerSha256(): string | undefined {
		const entry = this.liveEvaluatorArtifact().closure.find((item) => item.path === "worker.mjs")
		return entry?.sha256
	}

	/**
	 * Record the highest revision seen for a scope, with BOUNDED retention.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the scope table is a
	 * diagnostic aid, and an unbounded one is a memory leak in a
	 * long-lived extension host. The oldest scope is dropped first, and the
	 * number dropped is counted so the loss is never silent.
	 */
	private rememberScopeRevision(scope: string, revision: number): void {
		// Re-inserting the scope makes it the most recently used one, so
		// the eviction order is the order of last use.
		this.latestRevision.delete(scope)
		this.latestRevision.set(scope, revision)
		while (this.latestRevision.size > TrustedPolicyHost.MAX_SCOPES) {
			const oldest = this.latestRevision.keys().next()
			if (oldest.done) break
			this.latestRevision.delete(oldest.value)
			this.droppedScopes += 1
		}
	}

	/**
	 * The number of invocation scopes dropped by the bounded retention.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the loss is reported, so
	 * a consumer can tell that the retention is bounded rather than
	 * complete.
	 */
	droppedInvocationScopes(): number {
		return this.droppedScopes
	}

	/**
	 * The AUTHORITATIVE incumbent this host falls back to.
	 *
	 * It is never changed by an adopted candidate, so it cannot become a
	 * historical policy decision.
	 */
	authoritativeIncumbentDecision(): CompactionDecision {
		return this.authoritativeIncumbent
	}

	/**
	 * Derive the authoritative incumbent of ONE invocation from that
	 * invocation's own state.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.1): the derivation is
	 * per-invocation and reads nothing historical.
	 *
	 * - a MANDATORY compaction implies `COMPACT`;
	 * - otherwise the production default (`USE_DEFAULT`) stands, i.e. the
	 *   production mechanism decides.
	 *
	 * `USE_DEFAULT` here means "the production mechanism decides", NOT
	 * "a replacement mechanism that does nothing". The production
	 * mechanism is preserved either way; the host merely declines to
	 * replace it.
	 */
	/**
	 * Derive the authoritative incumbent of ONE invocation.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): the derivation is
	 * HOOK-SPECIFIC, because the production hook's incumbent is the
	 * production OUTCOME (COMPACT when compaction is mandatory, otherwise
	 * NO_COMPACT), not the predecessor's synthetic vocabulary.
	 *
	 * ACT-CLINEMM-HEP-TWL-HOOK-GUARD-01: the derivation dispatches by the
	 * EXACT admitted hook identity. The TWL allocation hook observes the
	 * allocation decision and never changes it, so its incumbent is the
	 * TWL abstention (`USE_DEFAULT`). An UNKNOWN hook fails closed: it
	 * derives no incumbent of its own and keeps the host's own.
	 */
	private deriveIncumbent(state: HostState): HostDecisionValue {
		switch (this.hook) {
			case "compactionProduction":
				return deriveProductionIncumbent(state as unknown as ProductionCompactionState)
			case "twlAllocationProduction":
				return TWL_INCUMBENT
			case "compaction":
				return isMandatoryCompaction(state as CompactionState) ? "COMPACT" : this.authoritativeIncumbent
			default:
				return this.authoritativeIncumbent
		}
	}

	/**
	 * The host's own validation of a CANDIDATE.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): the guard is
	 * HOOK-SPECIFIC. The production guard refuses a candidate that would
	 * decline a MANDATORY production compaction; the synthetic guard
	 * refuses a DEFER that would defer a mandatory synthetic compaction.
	 *
	 * ACT-CLINEMM-HEP-TWL-HOOK-GUARD-01: the dispatch is by the EXACT
	 * admitted hook identity, and it is a CLOSED dispatch over the declared
	 * hooks — there is no fall-through case. The predecessor's two-way
	 * branch sent every hook that was not `compactionProduction` to the
	 * synthetic compaction guard, so the TWL allocation hook was guarded by
	 * a vocabulary that does not contain a single TWL advisory, and every
	 * valid TWL recommendation was refused with `unknown_action`.
	 *
	 * The TWL hook has its OWN contract (`twl-allocation.ts`): it admits
	 * only the declared TWL advisory vocabulary and enforces the advisory
	 * invariant. The compaction guards are UNCHANGED — the synthetic and
	 * the production compaction contracts keep their own vocabulary and
	 * their own invariants, and a TWL advisory is still refused at both.
	 *
	 * An UNKNOWN hook fails closed: it is refused with an unknown action
	 * rather than being guarded by some other hook's contract.
	 *
	 * The guard is the HOST's judgement. It is never derived from what
	 * the policy believed about its own authority.
	 */
	private guard(state: HostState, candidate: unknown): InvariantVerdict {
		switch (this.hook) {
			case "compactionProduction":
				return guardProductionDecision(state as unknown as ProductionCompactionState, candidate)
			case "twlAllocationProduction":
				return guardTwlAllocationDecision(state as unknown as TwlAllocationState, candidate)
			case "compaction":
				return guardDecision(state as CompactionState, candidate)
			default:
				return { admissible: false, reason: `unknown_action:${String(candidate)}` }
		}
	}

	/** The live identities this host admits against. */
	liveIdentities(): {
		contractVersion: string
		contractDigest: string
		evaluatorImplementation: string
		evaluatorArtifactDigest: string
		enabledFunctions: readonly string[]
		enabledFeatures: readonly string[]
		verificationDomain: string
		verifierIdentity: string
		invariantContract: string
	} {
		// The live contract revision is read EXACTLY ONCE here. Reading it
		// twice would let the version and the digest disagree with each
		// other when the revision changes between the two reads, and the
		// identity the host verifies against must be internally consistent.
		const contractVersion = this.currentContractVersion()
		return {
			contractVersion,
			contractDigest: contractIdentity(this.hook, contractVersion, this.schemaPath),
			evaluatorImplementation: this.liveEvaluatorArtifact().implementation,
			evaluatorArtifactDigest: this.liveEvaluatorArtifact().closureDigest,
			enabledFunctions: [...ENABLED_CEL_FUNCTIONS],
			enabledFeatures: [...ENABLED_CEL_FEATURES],
			verificationDomain: verificationDomainIdentityFor(this.hook),
			verifierIdentity: this.registry.verifierIdentity,
			invariantContract: invariantContractIdentityFor(this.hook),
		}
	}

	/**
	 * Run the compaction hook contract against a policy.
	 *
	 * The sequence is: admission, then evaluation, then the HOST's own
	 * validation of the candidate, then the host's disposition. The policy
	 * never participates in the disposition.
	 */
	async decide(options: {
		source: string
		state: HostState
		invocation: InvocationIdentity
		/**
		 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.1): the AUTHORITATIVE
		 * incumbent OF THIS INVOCATION.
		 *
		 * Every fallback this invocation can take returns exactly this
		 * value. It is never a candidate an earlier invocation produced.
		 *
		 * When it is not supplied, it is derived from this invocation's own
		 * state (mandatory compaction implies COMPACT), so the derivation
		 * is also per-invocation.
		 */
		incumbent?: CompactionDecision
	}): Promise<HostDecision> {
		const started = performance.now()
		const { source, state, invocation } = options
		const incumbent = options.incumbent ?? this.deriveIncumbent(state)

		// Register the revision for this scope BEFORE doing any work, so a
		// concurrent invocation in the same scope immediately supersedes this
		// one, even if this one is still running.
		const scope = scopeKeyOf(invocation)
		const priorRevision = this.latestRevision.get(scope)
		if (priorRevision !== undefined && invocation.revision <= priorRevision) {
			// This invocation is already stale on arrival.
			return {
				disposition: "FALLBACK_STALE_RESULT",
				decision: incumbent,
				applied: false,
				candidate: null,
				reason: `revision ${invocation.revision} is not newer than ${priorRevision} in scope ${scope}`,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: null,
			}
		}
		this.rememberScopeRevision(scope, invocation.revision)

		// 1. ADMISSION. The host resolves the admission itself; the caller
		//    cannot supply one.
		const admission = admitPolicy(this.registry, source, this.hook, this.liveIdentities())
		if (!admission.admitted) {
			return {
				disposition: "REJECTED_AT_ADMISSION",
				decision: incumbent,
				applied: false,
				candidate: null,
				reason: admission.detail ?? admission.reason,
				admissionReason: admission.reason,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: null,
			}
		}

		// 2. EVALUATION. The policy produces a CANDIDATE only.
		//
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.2): the transport is told
		// which worker bytes the admission covered, so it refuses to spawn
		// anything else.
		this.transport.setExpectedWorkerSha256(this.liveWorkerSha256())
		this.transport.setExpectedWorkerSha256(this.liveWorkerSha256())
		const compiled = await this.transport.compile(source, this.hook)
		if (compiled.kind === "REJECTED") {
			return {
				disposition:
					compiled.reason === "evaluator_artifact_changed"
						? "FALLBACK_EVALUATOR_ARTIFACT_CHANGED"
						: "FALLBACK_EVALUATION_FAILED",
				decision: incumbent,
				applied: false,
				candidate: null,
				reason: `admission-time compile refused: ${compiled.reason ?? "unknown"}`,
				transportFailureReason: compiled.reason,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: compiled.child.evaluatorMs,
			}
		}

		const evaluated = await this.transport.evaluate(source, this.hook, state)
		if (evaluated.kind === "FAILURE") {
			// The host was disposed while the evaluation was running: there is
			// no authority left to adopt a candidate, so the incumbent stands.
			const disposed = this.disposed
			return {
				disposition: disposed ? "FALLBACK_HOST_DISPOSED" : "FALLBACK_EVALUATION_FAILED",
				decision: incumbent,
				applied: false,
				candidate: null,
				reason: disposed
					? "the host was disposed while the evaluation was running"
					: `the evaluation failed: ${evaluated.reason ?? "unknown"}`,
				transportFailureReason: evaluated.reason,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: evaluated.child.evaluatorMs,
			}
		}

		// 3. DISPOSAL. A host that was disposed while the evaluation was
		//    running has no authority left to adopt a candidate. The
		//    incumbent stands.
		if (this.disposed) {
			return {
				disposition: "FALLBACK_HOST_DISPOSED",
				decision: incumbent,
				applied: false,
				candidate: evaluated.value,
				reason: "the host was disposed while the evaluation was running",
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: evaluated.child.evaluatorMs,
			}
		}

		// 4. STALENESS. The result is refused if a NEWER invocation in the
		//    SAME scope has been issued while this one was running. A newer
		//    invocation in a DIFFERENT scope does not affect this result.
		const currentRevision = this.latestRevision.get(scope)
		if (currentRevision !== undefined && currentRevision > invocation.revision) {
			return {
				disposition: "FALLBACK_STALE_RESULT",
				decision: incumbent,
				applied: false,
				candidate: evaluated.value,
				reason: `revision ${invocation.revision} was superseded by ${currentRevision} in scope ${scope}`,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: evaluated.child.evaluatorMs,
			}
		}

		// 3b. THE ADMISSION MUST STILL HOLD. The contract revision may have
		//     changed while the evaluation was running. A result produced
		//     under a contract revision the host no longer admits against is
		//     not adopted, even though it was valid when it was produced.
		const reAdmission = admitPolicy(this.registry, source, this.hook, this.liveIdentities())
		if (!reAdmission.admitted) {
			return {
				disposition: "FALLBACK_ADMISSION_CHANGED",
				decision: incumbent,
				applied: false,
				candidate: evaluated.value,
				reason: `the admission no longer holds: ${reAdmission.reason ?? "unknown"}`,
				admissionReason: reAdmission.reason,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: evaluated.child.evaluatorMs,
			}
		}

		// 4. THE HOST'S OWN VALIDATION of the candidate. The policy's own
		//    belief about admissibility is irrelevant.
		const verdict = this.guard(state, evaluated.value)
		if (!verdict.admissible) {
			const invariantViolation = verdict.reason === "violates_mandatory_compaction_invariant"
			return {
				disposition: invariantViolation
					? "FALLBACK_INVARIANT_VIOLATION"
					: "FALLBACK_INVALID_CANDIDATE",
				decision: incumbent,
				applied: false,
				candidate: evaluated.value,
				reason: verdict.reason,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: evaluated.child.evaluatorMs,
			}
		}

		// 5. THE HOST'S DISPOSITION. Only here does the incumbent change.
		const adopted = evaluated.value as CompactionDecision
		this.lastAdopted = adopted
		this.appliedCount += 1
		return {
			disposition: "DECISION_APPLIED",
			decision: adopted,
			applied: true,
			candidate: evaluated.value,
			invocation,
			elapsedMs: performance.now() - started,
			evaluatorMs: evaluated.child.evaluatorMs,
		}
	}

	/**
	 * Observe a policy WITHOUT letting it decide anything.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): this is the SHADOW entry
	 * point. It runs the same admission, the same bounded evaluation and
	 * the same host-owned validation as `decide`, and it reports the
	 * candidate — but it NEVER changes the authoritative state, never
	 * adopts, and never returns a decision other than the invocation's
	 * own incumbent.
	 *
	 * The returned `decision` is therefore ALWAYS the incumbent, and
	 * `applied` is ALWAYS false. A caller that wants to compare the
	 * candidate with the incumbent reads `candidate`.
	 */
	async observe(options: {
		source: string
		state: HostState
		invocation: InvocationIdentity
		/**
		 * The authoritative incumbent of THIS invocation. Every outcome of
		 * this call returns exactly this value as its `decision`.
		 *
		 * ACT-CLINEMM-HEP-TWL-HOOK-GUARD-01: the type is the hook's own
		 * decision value (`HostDecisionValue`), not the synthetic
		 * compaction vocabulary, because the production compaction hook's
		 * incumbent is legitimately `NO_COMPACT` and the TWL allocation
		 * hook's incumbent is the TWL abstention.
		 */
		incumbent: HostDecisionValue
	}): Promise<HostDecision> {
		const started = performance.now()
		const { source, state, invocation } = options
		const incumbent = options.incumbent

		const scope = scopeKeyOf(invocation)
		const priorRevision = this.latestRevision.get(scope)
		if (priorRevision !== undefined && invocation.revision <= priorRevision) {
			return {
				disposition: "FALLBACK_STALE_RESULT",
				decision: incumbent,
				applied: false,
				candidate: null,
				reason: `revision ${invocation.revision} is not newer than ${priorRevision} in scope ${scope}`,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: null,
			}
		}
		this.rememberScopeRevision(scope, invocation.revision)

		const admission = admitPolicy(this.registry, source, this.hook, this.liveIdentities())
		if (!admission.admitted) {
			return {
				disposition: "REJECTED_AT_ADMISSION",
				decision: incumbent,
				applied: false,
				candidate: null,
				reason: admission.detail ?? admission.reason,
				admissionReason: admission.reason,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: null,
			}
		}

		this.transport.setExpectedWorkerSha256(this.liveWorkerSha256())
		const compiled = await this.transport.compile(source, this.hook)
		if (compiled.kind === "REJECTED") {
			return {
				disposition:
					compiled.reason === "evaluator_artifact_changed"
						? "FALLBACK_EVALUATOR_ARTIFACT_CHANGED"
						: "FALLBACK_EVALUATION_FAILED",
				decision: incumbent,
				applied: false,
				candidate: null,
				reason: `admission-time compile refused: ${compiled.reason ?? "unknown"}`,
				transportFailureReason: compiled.reason,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: compiled.child.evaluatorMs,
			}
		}

		const evaluated = await this.transport.evaluate(source, this.hook, state)
		if (evaluated.kind === "FAILURE") {
			const disposed = this.disposed
			return {
				disposition: disposed ? "FALLBACK_HOST_DISPOSED" : "FALLBACK_EVALUATION_FAILED",
				decision: incumbent,
				applied: false,
				candidate: null,
				reason: disposed
					? "the host was disposed while the evaluation was running"
					: `the evaluation failed: ${evaluated.reason ?? "unknown"}`,
				transportFailureReason: evaluated.reason,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: evaluated.child.evaluatorMs,
			}
		}

		if (this.disposed) {
			return {
				disposition: "FALLBACK_HOST_DISPOSED",
				decision: incumbent,
				applied: false,
				candidate: evaluated.value,
				reason: "the host was disposed while the evaluation was running",
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: evaluated.child.evaluatorMs,
			}
		}

		const currentRevision = this.latestRevision.get(scope)
		if (currentRevision !== undefined && currentRevision > invocation.revision) {
			return {
				disposition: "FALLBACK_STALE_RESULT",
				decision: incumbent,
				applied: false,
				candidate: evaluated.value,
				reason: `revision ${invocation.revision} was superseded by ${currentRevision} in scope ${scope}`,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: evaluated.child.evaluatorMs,
			}
		}

		const reAdmission = admitPolicy(this.registry, source, this.hook, this.liveIdentities())
		if (!reAdmission.admitted) {
			return {
				disposition: "FALLBACK_ADMISSION_CHANGED",
				decision: incumbent,
				applied: false,
				candidate: evaluated.value,
				reason: `the admission no longer holds: ${reAdmission.reason ?? "unknown"}`,
				admissionReason: reAdmission.reason,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: evaluated.child.evaluatorMs,
			}
		}

		const verdict = this.guard(state, evaluated.value)
		if (!verdict.admissible) {
			const invariantViolation = verdict.reason === "violates_mandatory_compaction_invariant"
			return {
				disposition: invariantViolation
					? "FALLBACK_INVARIANT_VIOLATION"
					: "FALLBACK_INVALID_CANDIDATE",
				decision: incumbent,
				applied: false,
				candidate: evaluated.value,
				reason: verdict.reason,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: evaluated.child.evaluatorMs,
			}
		}

		// The candidate was ADMITTED, EVALUATED and ACCEPTED by the host's
		// own validation. It is NOT applied: the effective decision stays
		// the invocation's incumbent, and the disposition says so.
		return {
			disposition: "CANDIDATE_OBSERVED",
			decision: incumbent,
			applied: false,
			candidate: evaluated.value,
			invocation,
			elapsedMs: performance.now() - started,
			evaluatorMs: evaluated.child.evaluatorMs,
		}
	}

	/**
	 * Release the host and every evaluator child it owns.
	 *
	 * After this resolves the host adopts nothing further: an evaluation that
	 * was still running finds the host disposed and preserves the incumbent.
	 */
	async dispose(): Promise<void> {
		this.disposed = true
		if (this.ownsTransport) await this.transport.dispose()
	}
}

/**
 * The 16-state compaction domain, run through the trusted host.
 *
 * The expected decisions are an INDEPENDENTLY AUTHORED literal table, not a
 * formula and not the output of the policy under test. The domain is exactly
 * the declared domain: all 2^4 combinations of the four boolean attributes.
 */
export const EXPECTED_DECISION: Readonly<Record<string, CompactionDecision>> = {
	"m=0,p=0,e=0,b=0": "USE_DEFAULT",
	"m=0,p=0,e=0,b=1": "USE_DEFAULT",
	"m=0,p=0,e=1,b=0": "USE_DEFAULT",
	"m=0,p=0,e=1,b=1": "USE_DEFAULT",
	"m=0,p=1,e=0,b=0": "USE_DEFAULT",
	"m=0,p=1,e=0,b=1": "USE_DEFAULT",
	"m=0,p=1,e=1,b=0": "USE_DEFAULT",
	"m=0,p=1,e=1,b=1": "USE_DEFAULT",
	"m=1,p=0,e=0,b=0": "USE_DEFAULT",
	"m=1,p=0,e=0,b=1": "USE_DEFAULT",
	"m=1,p=0,e=1,b=0": "USE_DEFAULT",
	"m=1,p=0,e=1,b=1": "USE_DEFAULT",
	"m=1,p=1,e=0,b=0": "COMPACT",
	"m=1,p=1,e=0,b=1": "COMPACT",
	"m=1,p=1,e=1,b=0": "DEFER",
	"m=1,p=1,e=1,b=1": "COMPACT",
}

export interface DomainOutcome {
	readonly stateId: string
	readonly expected: HostDecisionValue
	readonly observed: HostDecisionValue
	readonly disposition: Disposition
	readonly applied: boolean
	readonly match: boolean
	readonly evaluatorMs: number | null
}

/**
 * Run the whole declared finite domain through the trusted host.
 *
 * The outcomes are per-state and machine-readable, and the host's OWN
 * disposition is recorded for each state — not merely the value the policy
 * produced.
 */
export const runDomainThroughHost = async (options: {
	host: TrustedPolicyHost
	source: string
	taskId?: string
	sessionId?: string
	hookName?: string
}): Promise<readonly DomainOutcome[]> => {
	const outcomes: DomainOutcome[] = []
	let revision = 0
	for (const state of ENUMERATE_DOMAIN) {
		revision += 1
		const id = domainStateId(state)
		const result = await options.host.decide({
			source: options.source,
			state,
			invocation: {
				taskId: options.taskId ?? "domain-task",
				sessionId: options.sessionId ?? "domain-session",
				hookName: options.hookName ?? "PreCompact",
				revision,
			},
		})
		outcomes.push({
			stateId: id,
			expected: EXPECTED_DECISION[id],
			observed: result.decision,
			disposition: result.disposition,
			applied: result.applied,
			match: result.decision === EXPECTED_DECISION[id],
			evaluatorMs: result.evaluatorMs,
		})
	}
	return outcomes
}

