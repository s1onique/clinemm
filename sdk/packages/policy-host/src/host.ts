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
	ENABLED_CEL_FEATURES,
	ENABLED_CEL_FUNCTIONS,
	admitPolicy,
	type AdmissionRegistry,
	type AdmissionRejectionReason,
} from "./admission"
import { computeEvaluatorArtifactIdentity, type EvaluatorArtifactIdentity } from "./artifacts"
import {
	ENUMERATE_DOMAIN,
	INCUMBENT_DECISION,
	domainStateId,
	guardDecision,
	invariantContractIdentity,
	verificationDomainIdentity,
	type CompactionDecision,
	type CompactionState,
} from "./invariants"
import {
	BoundedEvaluatorTransport,
	CONTRACT_VERSION,
	DEFAULT_LIMITS,
	contractIdentity,
	type ExecutionLimits,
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
	| "REJECTED_AT_ADMISSION"
	| "FALLBACK_EVALUATION_FAILED"
	| "FALLBACK_INVALID_CANDIDATE"
	| "FALLBACK_INVARIANT_VIOLATION"
	| "FALLBACK_STALE_RESULT"
	| "FALLBACK_HOST_DISPOSED"
	| "FALLBACK_ADMISSION_CHANGED"

export interface HostDecision {
	/** The disposition the host computed. */
	readonly disposition: Disposition
	/** The decision the host is acting on: the adopted candidate, or the incumbent. */
	readonly decision: CompactionDecision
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
}

export interface PolicyHostOptions {
	/** The operator-controlled admission registry. */
	readonly registry: AdmissionRegistry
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
	/** The evaluator artefact identity, overridable for witnesses. */
	readonly evaluatorArtifact?: EvaluatorArtifactIdentity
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
	private readonly contractVersion: string
	private readonly contractVersionProvider: (() => string) | undefined
	private readonly limits: ExecutionLimits
	private readonly transport: BoundedEvaluatorTransport
	private readonly ownsTransport: boolean
	private readonly evaluatorArtifact: EvaluatorArtifactIdentity

	/** The incumbent decision. The host owns it; a policy may only propose. */
	private incumbent: CompactionDecision = INCUMBENT_DECISION

	/** Monotonic counter of adopted decisions. */
	private appliedCount = 0

	/** The highest revision seen per scope, used to detect staleness. */
	private readonly latestRevision = new Map<string, number>()

	private disposed = false

	constructor(options: PolicyHostOptions) {
		this.registry = options.registry
		this.contractVersion = options.contractVersion ?? CONTRACT_VERSION
		this.contractVersionProvider = options.contractVersionProvider
		this.limits = options.limits ?? DEFAULT_LIMITS
		this.ownsTransport = options.transport === undefined
		this.transport = options.transport ?? new BoundedEvaluatorTransport(this.limits)
		this.evaluatorArtifact = options.evaluatorArtifact ?? computeEvaluatorArtifactIdentity()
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

	/** The authoritative state, as an immutable snapshot. */
	state(): { readonly decision: CompactionDecision; readonly appliedCount: number } {
		return { decision: this.incumbent, appliedCount: this.appliedCount }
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
			contractDigest: contractIdentity("compaction", contractVersion),
			evaluatorImplementation: this.evaluatorArtifact.implementation,
			evaluatorArtifactDigest: this.evaluatorArtifact.closureDigest,
			enabledFunctions: [...ENABLED_CEL_FUNCTIONS],
			enabledFeatures: [...ENABLED_CEL_FEATURES],
			verificationDomain: verificationDomainIdentity(),
			verifierIdentity: this.registry.verifierIdentity,
			invariantContract: invariantContractIdentity(),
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
		state: CompactionState
		invocation: InvocationIdentity
	}): Promise<HostDecision> {
		const started = performance.now()
		const { source, state, invocation } = options

		// Register the revision for this scope BEFORE doing any work, so a
		// concurrent invocation in the same scope immediately supersedes this
		// one, even if this one is still running.
		const scope = scopeKeyOf(invocation)
		const priorRevision = this.latestRevision.get(scope)
		if (priorRevision !== undefined && invocation.revision <= priorRevision) {
			// This invocation is already stale on arrival.
			return {
				disposition: "FALLBACK_STALE_RESULT",
				decision: this.incumbent,
				applied: false,
				candidate: null,
				reason: `revision ${invocation.revision} is not newer than ${priorRevision} in scope ${scope}`,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: null,
			}
		}
		this.latestRevision.set(scope, invocation.revision)

		// 1. ADMISSION. The host resolves the admission itself; the caller
		//    cannot supply one.
		const admission = admitPolicy(this.registry, source, "compaction", this.liveIdentities())
		if (!admission.admitted) {
			return {
				disposition: "REJECTED_AT_ADMISSION",
				decision: this.incumbent,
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
		const compiled = await this.transport.compile(source, "compaction")
		if (compiled.kind === "REJECTED") {
			return {
				disposition: "FALLBACK_EVALUATION_FAILED",
				decision: this.incumbent,
				applied: false,
				candidate: null,
				reason: `admission-time compile refused: ${compiled.reason ?? "unknown"}`,
				invocation,
				elapsedMs: performance.now() - started,
				evaluatorMs: compiled.child.evaluatorMs,
			}
		}

		const evaluated = await this.transport.evaluate(source, "compaction", state)
		if (evaluated.kind === "FAILURE") {
			// The host was disposed while the evaluation was running: there is
			// no authority left to adopt a candidate, so the incumbent stands.
			const disposed = this.disposed
			return {
				disposition: disposed ? "FALLBACK_HOST_DISPOSED" : "FALLBACK_EVALUATION_FAILED",
				decision: this.incumbent,
				applied: false,
				candidate: null,
				reason: disposed
					? "the host was disposed while the evaluation was running"
					: `the evaluation failed: ${evaluated.reason ?? "unknown"}`,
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
				decision: this.incumbent,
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
				decision: this.incumbent,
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
		const reAdmission = admitPolicy(this.registry, source, "compaction", this.liveIdentities())
		if (!reAdmission.admitted) {
			return {
				disposition: "FALLBACK_ADMISSION_CHANGED",
				decision: this.incumbent,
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
		const verdict = guardDecision(state, evaluated.value)
		if (!verdict.admissible) {
			const invariantViolation = verdict.reason === "violates_mandatory_compaction_invariant"
			return {
				disposition: invariantViolation
					? "FALLBACK_INVARIANT_VIOLATION"
					: "FALLBACK_INVALID_CANDIDATE",
				decision: this.incumbent,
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
		this.incumbent = adopted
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
	readonly expected: CompactionDecision
	readonly observed: CompactionDecision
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

