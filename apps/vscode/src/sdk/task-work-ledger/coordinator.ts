/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 — TWL coordinator (production seam).
 *
 * The coordinator is the ONLY place that turns a kernel prediction into a
 * durable engineering fact. The ordering it enforces is the contract:
 *
 *   transition requested
 *     → candidate evaluated          (Elm kernel, pure)
 *       → snapshot persisted         (sidecar write + fsync + rename)
 *         → acknowledgement bound    (session + task + revision + transition)
 *           → committed projection   (what the rest of the extension sees)
 *
 * A failed or mismatched persistence acknowledgement returns a `commit_failed`
 * outcome with the PREVIOUS committed model: the candidate is never published,
 * no dependent work is authorized, and the next operation still starts from the
 * last durable revision.
 *
 * A refused transition leaves the committed model untouched (the kernel returns
 * the input model unchanged) and reports the kernel's violation label.
 */

import { createHash } from "node:crypto"
import { realpathSync } from "node:fs"
import type {
	TWLAllocationShadowContext,
	HepTwlAllocationShadowObservation as TWLAllocationShadowObservation,
} from "../hep-twl-allocation-shadow"
import { resolveBaselineRelativeAdmissionMandate } from "./activation-policy"
// ACT-CLINEMM-RCT-01-C2-C1 — the PURE authority-derived affected-reference
// extraction used at the two real committed-publication boundaries.
import { extractAffectedItemIdentities } from "./affected-references"
import { advisoryCandidateFor, isOpenTwlState } from "./allocation-advisory"
import { isAuthorizedAnswerDeliveryCondition } from "./answer-delivery-condition"
import { isAnswerOccurrenceEvidenceReference } from "./answer-occurrence-evidence"
import type {
	BroAuthoritySnapshot,
	BroObligationBindingRef,
	BroSettlementEvidenceResolution,
} from "./baseline-relative-observation"
import { decideBroRelativeSettlement } from "./baseline-relative-settlement"
import {
	effectRequiresPersistence,
	operationIdentityArguments,
	operationIdentityKey,
	snapshotValid,
	specToWire,
	TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
	TWL_ASSURANCE_HOST_VERIFICATION,
	TWL_CRITERION_BASELINE_RELATIVE,
	TWL_POLICY_HOST_VERIFICATION_ONLY,
	TWL_QUALIFICATION_NONE,
	type TWLAmbiguousOutcome,
	type TWLExecutableVerificationAuthority,
	TWLIdentityError,
	type TWLInterruptedOperation,
	type TWLInterruptedOperationRecord,
	type TWLItemSpecInput,
	type TWLOpenOptions,
	type TWLOpOutcome,
	type TWLRecoveryObservation,
} from "./contracts"
import type { TWLWorkItemJson } from "./elm-bridge"
import {
	loadTaskWorkLedgerKernel,
	type TaskWorkLedgerKernel,
	type TWLProjectionJson,
	type TWLSnapshotJson,
	type TWLStepResult,
} from "./elm-bridge"
import {
	classifyTwlOperationFamily,
	createTwlEvolutionTimelineRecorder,
	type TwlEvolutionCut,
	type TwlEvolutionTimelineRecorder,
	type TwlEvolutionTimelineResult,
} from "./evolution-timeline"
import {
	classifyArtifactAdmissibility,
	classifyVerificationCondition,
	contractForItem,
	defaultVerificationDeps,
	deriveEffectiveAssurance,
	effectiveObservationRoots,
	findInvalidlySettledItems,
	TWL_MACHINE_CONDITION_SYNTAX,
	type TWLAdmissionScan,
	type TWLArtifactAdmissibility,
	type TWLHostVerificationDeps,
	type TWLInadmissibleCondition,
	type TWLMalformedCondition,
	verifyItemContract,
} from "./host-verification"
import { resolveTaskWorkLedgerConsumerContext, resolveTaskWorkLedgerKernelPath } from "./kernel-path"
import {
	hasAuthorizedLocalCheckCapability,
	observeLocalSourceSubject,
	type TWLLocalQualificationReceipt,
} from "./local-working-copy-qualification"
import { bindObligationVerification } from "./obligation-verification-binding"
import {
	readAppliedEvidenceSubject,
	runBoundObligationQualification,
	settleObligationFromExecutableEvidence,
} from "./obligation-verification-settlement"
import {
	countReceiptCredits,
	decideTwlRenewal,
	type ProgressSensitiveRenewalPolicy,
	renewalCoverageForItem,
	resolveProgressSensitiveRenewalPolicy,
	type TWLRenewalDecision,
} from "./renewal-policy"
import type { TWLSnapshotStore } from "./snapshot-store"

export type { TWLItemSpecInput, TWLOpenOptions, TWLOpOutcome } from "./contracts"
export { snapshotValid, TWLIdentityError, TWLReconciliationRequiredError } from "./contracts"

/**
 * Exact identity of a committed snapshot.
 *
 * The Elm codec emits a stable field order, so a canonical string comparison is
 * an exact comparison. Used to distinguish "the write did not land" (identical
 * state at the same revision) from "a DIFFERENT state exists at that revision"
 * (conflicting durable state).
 */
/**
 * ACT-CLINEMM-VE-BRQ-04-C3-C1 — two relative bindings name exactly the same bound
 * obligation association and comparison identity. Used by the effect-time guard
 * to prove the RE-DERIVED canonical decision still equals the decision the
 * transition carries.
 */
function sameRelativeBinding(
	left: import("./elm-bridge").TWLRelativeBindingJson,
	right: import("./elm-bridge").TWLRelativeBindingJson,
): boolean {
	return (
		left.taskId === right.taskId &&
		left.sessionId === right.sessionId &&
		left.itemId === right.itemId &&
		left.conditionId === right.conditionId &&
		left.requestRevision === right.requestRevision &&
		left.candidateIdentity === right.candidateIdentity &&
		left.baselineIdentity === right.baselineIdentity &&
		left.comparisonEpoch === right.comparisonEpoch &&
		left.comparisonRevision === right.comparisonRevision &&
		left.evaluationOccurrenceId === right.evaluationOccurrenceId &&
		left.policyRevision === right.policyRevision &&
		left.assuranceClass === right.assuranceClass
	)
}

function sameSnapshot(a: TWLSnapshotJson, b: TWLSnapshotJson): boolean {
	return JSON.stringify(a) === JSON.stringify(b)
}

/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1-A1 (A1, W2) — WHAT MAY
 * BE PRESENTED AS EXECUTED-CHECK EVIDENCE.
 *
 * A receipt is an EXECUTED observation only when the incumbent producer really
 * launched a child process, observed its terminal state, and the check itself
 * reached a verdict. Everything else — an unavailable substrate, an unlaunchable
 * executable, a dirty or unsupported subject, a subject that moved while the
 * check ran — carries NO qualification authority and must never be recorded as
 * an executed predicate failure or given a fabricated invocation identity.
 */
const EXECUTED_CHECK_OUTCOMES: ReadonlySet<string> = new Set(["pass", "fail", "timeout", "cancelled"])

function isExecutedCheckObservation(receipt: TWLLocalQualificationReceipt): boolean {
	if (receipt.commandJobId === null || receipt.terminalState === null) return false
	return EXECUTED_CHECK_OUTCOMES.has(receipt.outcome)
}

/**
 * ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01 (W1.B) — the HOST, not the
 * model, classifies every proposed obligation.
 *
 * The model proposes a CONDITION. This seam derives the effective assurance
 * class from that condition and from the effective host policy, and lets a model
 * request only STRENGTHEN the requirement (ask for host verification of a
 * semantic claim). A recognized machine-verifiable condition is therefore always
 * a host-verification obligation, no matter what the proposal asked for.
 */
function wireSpecForHost(spec: TWLItemSpecInput, policy: string): Record<string, unknown> {
	return specToWire({
		...spec,
		assuranceRequirement: deriveEffectiveAssurance(
			{ itemId: spec.itemId, verificationCondition: spec.verificationCondition ?? null },
			policy,
			spec.assuranceRequirement,
		),
	})
}

/**
 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W3) — THE ONE ADMISSION SCAN.
 *
 * Two distinct refusal classes are computed from the SAME authoritative
 * classifier (`classifyVerificationCondition`), so no path can apply one rule and
 * not the other:
 *
 *   - `malformed`     — the condition OPENS with reserved machine syntax and does
 *                       not satisfy the grammar (ACT-CLINEMM-TWL-ASSURANCE-AND-
 *                       EVIDENCE-INTENT-01 W2). It declared machine intent, so it
 *                       can NEVER fall back to semantic attestation;
 *   - `inadmissible`  — a WELL-FORMED machine-checkable condition whose artifact
 *                       the effective host verification authority cannot observe.
 *
 * Genuine semantic prose and an absent condition produce neither: their
 * admissibility is the kernel's policy decision, not an observation question. The
 * artifact is NOT required to exist for a well-formed condition.
 */
export function findInadmissibleConditions(items: readonly TWLItemSpecInput[], deps: TWLHostVerificationDeps): TWLAdmissionScan {
	const malformed: TWLMalformedCondition[] = []
	const inadmissible: TWLInadmissibleCondition[] = []
	for (const spec of items) {
		const condition = spec.verificationCondition ?? null
		const classification = classifyVerificationCondition(condition)
		if (classification.kind === "malformed_machine_condition") {
			malformed.push({
				itemId: spec.itemId,
				condition: classification.condition,
				reservedPrefix: classification.reservedPrefix,
			})
			continue
		}
		if (classification.kind !== "machine_checkable") continue
		const contract = classification.contract
		if (contract.kind !== "artifact_exists" && contract.kind !== "artifact_structure") continue
		const admission = classifyArtifactAdmissibility(contract.path, deps)
		if (admission.kind === "admissible") continue
		inadmissible.push({
			itemId: spec.itemId,
			condition: condition as string,
			cause: admission.cause,
			artifactPath: contract.path,
			...(admission.paths === undefined ? {} : { paths: admission.paths }),
		})
	}
	return { malformed, inadmissible }
}

export class TaskWorkLedgerCoordinator {
	private constructor(
		private readonly kernel: TaskWorkLedgerKernel,
		private readonly store: TWLSnapshotStore,
		private readonly verificationDeps: TWLHostVerificationDeps,
		private committed: TWLSnapshotJson,
		private projection: TWLProjectionJson,
		/** True when the ledger was restored from a durable snapshot. */
		readonly restored: boolean,
		/**
		 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 (W3): the EFFECTIVE
		 * progress-sensitive renewal policy.
		 *
		 * It is established by the HOST when the ledger is opened and is never
		 * a model proposal. Its DEFAULT is DISABLED, so an unmodified
		 * deployment produces byte-identical allocation decisions.
		 */
		private readonly renewalPolicy: ProgressSensitiveRenewalPolicy,
		/**
		 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the DEFAULT-OFF
		 * allocation shadow observer.
		 *
		 * It is a SINK, not a decision: it observes the allocation
		 * decision the coordinator is about to make and reports what an
		 * independent policy would have recommended. It is `undefined`
		 * unless the operator explicitly armed the shadow, so an
		 * unmodified deployment produces byte-identical allocation
		 * decisions and performs NO shadow work.
		 *
		 * The observer is NEVER awaited: the coordinator's serialized
		 * operation chain must not wait on a subprocess evaluator, so no
		 * subprocess evaluation ever runs on the synchronous Elm
		 * transition path.
		 */
		private readonly allocationShadowObserver:
			| ((observation: TWLAllocationShadowObservation, context: TWLAllocationShadowContext) => void)
			| undefined,
		/**
		 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W2):
		 * the HOST-OWNED executable verification authority.
		 *
		 * It is supplied by the host when the ledger is opened and is never
		 * reachable from the model-facing tool: the model cannot choose the
		 * manager, the working copy or the authorized check, and `undefined`
		 * means "no authorized executable route", which fails closed for an
		 * executable-required obligation.
		 */
		private readonly executableVerification: TWLExecutableVerificationAuthority | undefined,
	) {
		// ACT-CLINEMM-TDP-02: the strictly-observational committed-evolution
		// timeline for THIS binding. It holds no authority and every recording
		// is failure-isolated (see `observeTimeline`).
		this.evolutionTimeline = createTwlEvolutionTimelineRecorder({
			sessionId: committed.sessionId,
			taskId: committed.taskId,
		})
	}

	/**
	 * ACT-CLINEMM-TDP-02: the bounded committed-evolution observer.
	 *
	 * It is a SINK, not a decision: it never alters a transition and its return
	 * values are ignored. Recording is wrapped so a throwing observer can never
	 * change a transition outcome.
	 */
	private readonly evolutionTimeline: TwlEvolutionTimelineRecorder

	/**
	 * ACT-CLINEMM-TDP-02: run one timeline observation, FAILURE-ISOLATED.
	 *
	 * Any diagnostic/truncation error is swallowed so it can neither invalidate
	 * a successful commit nor hide an existing failure. On a throw the observer
	 * is marked failed through a bounded safe path so coverage reports the gap
	 * rather than claiming completeness.
	 */
	private observeTimeline(observe: (recorder: TwlEvolutionTimelineRecorder) => void): void {
		try {
			observe(this.evolutionTimeline)
		} catch {
			try {
				this.evolutionTimeline.markObserverFailed("timeline_observer_threw")
			} catch {
				/* an observer failure must never affect authority */
			}
		}
	}

	/**
	 * ACT-CLINEMM-TDP-02-C1: freeze the bounded timeline window at an explicit
	 * capture cut (R07).
	 *
	 * If the caller supplies a cut (the snapshot revision/origin it ALREADY
	 * read from this coordinator), that cut is used so the timeline is bound to
	 * the SAME immutable snapshot — never a second coordinator read. A legacy
	 * string argument defaults the cut to the current committed revision.
	 *
	 * Returns a typed result: a bounded window, or an explicit `unavailable`
	 * object. It never throws.
	 */
	evolutionTimelineWindow(cut: TwlEvolutionCut | "live" | "retained" | "unavailable" = "live"): TwlEvolutionTimelineResult {
		const resolved: TwlEvolutionCut =
			typeof cut === "string"
				? {
						snapshotRevision: cut === "unavailable" ? null : this.committed.revision,
						snapshotOrigin: cut,
					}
				: cut
		try {
			return this.evolutionTimeline.freeze(resolved)
		} catch {
			return {
				available: false,
				schemaVersion: 2,
				reason: "freeze_failed",
				scope: { sessionId: this.committed.sessionId, taskId: this.committed.taskId, observationEpoch: "unavailable" },
			}
		}
	}

	/** Serializes operations: exactly one may be in flight at a time. */
	private tail: Promise<unknown> = Promise.resolve()

	/** Non-null while the durable state is ambiguous. */
	private ambiguousCause: string | null = null

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W2): the persistence OUTCOME
	 * classification of the interrupted mutation.
	 *
	 * Three states are distinguished, and the distinction is what makes a
	 * safe automatic recovery possible:
	 *
	 *   - `applied` — the candidate reached the disk. The operation MUST NOT
	 *     be replayed: it is already committed.
	 *   - `not_applied` — the candidate provably did NOT reach the disk. The
	 *     ledger mutation may be safely retried (ledger mutation only — never
	 *     an external side effect).
	 *   - `unresolved` — the outcome could not be established. The ledger
	 *     stays blocked until reconciliation can prove one of the two.
	 *
	 * Before this classification existed the coordinator had only a boolean
	 * "ambiguous" latch, which could not distinguish "retry is safe" from
	 * "retry would double-apply".
	 */
	private ambiguousOutcome: TWLAmbiguousOutcome = "unresolved"

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W2): the identity of the
	 * operation whose persistence outcome is unresolved.
	 *
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.1/W2.2): the
	 * predecessor recorded only the operation's TAG, which is the operation
	 * KIND and not the request identity. Two genuinely distinct requests
	 * share a tag, so a tag could neither identify the interrupted request
	 * nor distinguish it from an incoming one — which is how a distinct
	 * operation was silently consumed by the interrupted one.
	 *
	 * The FULL request identity is recorded instead: the tag, the operation's
	 * own payload, and the canonical key both are compared against. The
	 * payload is what makes the interrupted mutation RE-DRIVABLE rather than
	 * merely recognizable.
	 *
	 * It is in-memory and non-durable on purpose (same discipline as
	 * `lastObservation`): it is feedback about an interrupted attempt, never
	 * an alternative record of committed state.
	 */
	private ambiguousOperation: TWLInterruptedOperation | null = null

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1): the
	 * INTERRUPTED-OPERATION DEBT, separated from the AMBIGUITY LATCH.
	 *
	 * The predecessor kept the debt in `ambiguousOperation` and cleared the
	 * AMBIGUITY latch (`ambiguousCause`) in `clearAmbiguous()`, so the two
	 * states were entangled: the debt survived the reconciliation, but the
	 * GUARD — which keys on `ambiguousCause` — no longer held it. A distinct
	 * request was therefore admitted as if the owed mutation had been
	 * settled, and the debt itself was never cleared on the legitimate
	 * discharge path, so it outlived its own discharge as a FALSE
	 * OUTSTANDING OPERATION DEBT.
	 *
	 * The debt is now its OWN state:
	 *
	 *   - it SURVIVES a successful reconciliation, because reconciliation
	 *     proves the OUTCOME of the persistence, never the settlement of the
	 *     owed mutation;
	 *   - it remains ADMISSION-RELEVANT while it is unresolved, so a
	 *     distinct request cannot bypass it;
	 *   - it is cleared ONLY after its legitimate disposition has been
	 *     established — the mutation was committed, or it was proven never
	 *     to have been owed.
	 *
	 * It is in-memory and non-durable on purpose (the same discipline as
	 * `lastObservation`): it is feedback about an interrupted attempt, never
	 * an alternative record of committed state.
	 */
	private owedOperation: TWLInterruptedOperation | null = null

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1.9): has the
	 * owed debt ALREADY SURVIVED a reconciliation?
	 *
	 * A reconciliation PROVES the persistence OUTCOME; it never SETTLES the
	 * owed mutation. So once the outcome is proven, the debt is owed, and
	 * the only request that may settle it is the one that OWNS it — an
	 * exact retry of the interrupted request.
	 *
	 * Before this distinction existed, the next operation re-drove the owed
	 * mutation in service of an UNRELATED incoming request: the debt was
	 * silently settled by a re-drive that the incoming request merely
	 * triggered, and the distinct request was admitted on top of it. The
	 * owed mutation was erased AND new work rode in as if the debt had
	 * never existed.
	 */
	private owedSurvivedReconciliation = false

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1.13): the
	 * ATTEMPT COUNT OF THE SETTLED EPISODE.
	 *
	 * `recoveryAttempts` is the count for the CURRENT ambiguity episode, and
	 * it is reset when the latch is cleared. So after a reconciliation has
	 * settled an episode, the reported count was zero — the count of an
	 * episode that no longer exists. The settled episode's true count is
	 * kept here, so the status reports the attempts that actually happened.
	 */
	private settledAttempts = 0

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1.10): the
	 * IDENTITY of an operation whose DISPOSITION IS ALREADY SETTLED.
	 *
	 * When a reconciliation PROVES that the interrupted candidate reached
	 * the disk, the operation is already committed and must never be
	 * replayed. The caller must still be able to recognise an incoming
	 * request as that very request — otherwise the re-proposal of an
	 * already-committed operation is not recognised and is committed a
	 * second time, which double-applies the transition.
	 *
	 * It is in-memory and non-durable on purpose (the same discipline as
	 * `lastObservation`): it is feedback about a settled attempt, never an
	 * alternative record of committed state.
	 */
	private settledOperation: TWLInterruptedOperation | null = null

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W2): the AUTOMATIC recovery
	 * budget.
	 *
	 * Recovery is bounded: a bounded number of automatic attempts, each with
	 * bounded backoff. When the budget is exhausted the ledger retains a
	 * CLASSIFIED BLOCKED state and a reachable subsequent recovery
	 * opportunity (an explicit `reconcile()` call), so no background polling
	 * subsystem is ever required.
	 */
	private recoveryAttempts = 0

	/** The maximum number of AUTOMATIC recovery attempts per ambiguity episode. */
	private static readonly MAX_RECOVERY_ATTEMPTS = 3

	/** The backoff schedule between automatic recovery attempts, in ms. */
	private static readonly RECOVERY_BACKOFF_MS: readonly number[] = [50, 200, 1000]

	/**
	 * The in-flight automatic recovery, if any.
	 *
	 * RECOVERY IS SINGLE-FLIGHT: concurrent requests share ONE recovery
	 * attempt rather than each starting their own, so N concurrent mutations
	 * cannot produce N reconciliations (and therefore N chances to apply the
	 * same candidate twice).
	 */
	private recoveryInFlight: Promise<TWLOpOutcome> | null = null

	/**
	 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W5): the LAST
	 * host observation this coordinator performed, so the model-facing result can
	 * name what actually happened instead of only "committed".
	 *
	 * This is bounded (one entry), in-memory and non-durable on purpose: it is
	 * FEEDBACK about an observation the host just made, not engineering state, so
	 * it can never become an alternative record of what was verified.
	 */
	private lastObservation: {
		readonly itemId: string
		readonly verdict: string
		readonly cause: string
		readonly receiptId: string
	} | null = null

	/** The last host observation, or `null` when none has been performed yet. */
	lastItemObservation(itemId: string): { verdict: string; cause: string; receiptId: string } | null {
		if (this.lastObservation === null) return null
		if (this.lastObservation.itemId !== itemId) return null
		const { verdict, cause, receiptId } = this.lastObservation
		return { verdict, cause, receiptId }
	}

	/**
	 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 (W6): the LAST renewal
	 * decision this coordinator made, and the EXACT committed outcome.
	 *
	 * It is bounded (one entry), in-memory and non-durable on purpose, and it
	 * mirrors the existing `lastObservation` discipline: it is FEEDBACK about
	 * a decision the host just made, not engineering state, so it can never
	 * become an alternative record of what the ledger decided.
	 *
	 * The distinction the ACT requires is preserved exactly: `proposed` is a
	 * decision ATTEMPT, `committed` is the OUTCOME that actually happened.
	 */
	private lastRenewalDecision: {
		readonly itemId: string
		readonly decision: string
		readonly classification: string
		readonly reason: string
		readonly committed: boolean
		readonly policyMode: string
	} | null = null

	/** The last renewal decision, or `null` when none has been made. */
	lastRenewalDecisionFor(itemId: string): {
		decision: string
		classification: string
		reason: string
		committed: boolean
		policyMode: string
	} | null {
		const record = this.lastRenewalDecision
		if (record === null) return null
		if (record.itemId !== itemId) return null
		const { decision, classification, reason, committed, policyMode } = record
		return { decision, classification, reason, committed, policyMode }
	}

	/**
	 * The last renewal decision of ANY item, including the item identity.
	 *
	 * A REFUSED renewal leaves no active item behind (the quantum is still
	 * expired), so a reader that only knew the active item would miss exactly
	 * the decision that matters most.
	 */
	lastRenewalDecisionRecord(): {
		itemId: string
		decision: string
		classification: string
		reason: string
		committed: boolean
		policyMode: string
	} | null {
		return this.lastRenewalDecision
	}

	/**
	 * The EXACT candidate whose persistence acknowledgement was not established.
	 *
	 * Reconciliation must be able to recognize that candidate on disk. Revision
	 * arithmetic alone (`durable.revision === committed.revision + 1`) would
	 * accept a DIFFERENT durable state that merely happens to occupy the next
	 * revision, publishing changed canonical state as if it were our write.
	 */
	private ambiguousCandidate: TWLSnapshotJson | null = null

	/** Whether the ambiguous candidate was an ENGINEERING (not accounting) transition. */
	private ambiguousAdvancesEngineering = false

	/**
	 * The last revision at which the ENGINEERING state (items, selection,
	 * dispositions) actually changed.
	 *
	 * Round charging is an ACCOUNTING observation: it commits a durable snapshot
	 * and therefore advances `revision`, but it does not change what the task
	 * owes. A model can only observe revisions through tool results, and a round
	 * is charged in the same turn BEFORE its tool call runs — so if proposals were
	 * checked against `revision`, every proposal would be stale by construction.
	 *
	 * Proposals are therefore checked against this value. It is a projection of
	 * the committed snapshot history (no second reducer, no new authority): it
	 * advances exactly when an engineering transition commits, and never for a
	 * round charge. A proposal formed against an older ENGINEERING state is still
	 * refused, so nothing is silently rebased.
	 */
	private engineeringRevision: number = 0

	/** The revision of the last engineering (non-accounting) transition. */
	engineeringRevisionValue(): number {
		return this.engineeringRevision
	}

	/**
	 * Open the ledger for a task: restore the committed snapshot when one
	 * exists, otherwise initialize from the task contract.
	 *
	 * A restored ledger is `suspended` (the kernel decides that); resumption is
	 * an explicit `resume()`. This is what makes an interrupted execution
	 * resumable unfinished work instead of silently-completed work.
	 *
	 * Initialization requires BOTH the absence of a durable snapshot AND the
	 * absence of the durable initialization marker. A marker without a snapshot
	 * means a previously initialized ledger lost its state; that is a closed
	 * failure, never permission to start a fresh ledger over lost work.
	 */
	static async open(options: TWLOpenOptions): Promise<TaskWorkLedgerCoordinator> {
		// ACT-CLINEMM-DEV-02A-C4-C2 (F68) — EXPLICIT TRUSTED CONSUMER CONTEXT.
		//
		// The predecessor passed NO consumer context here, so the loader inferred it
		// from a `runtime-assets` pathname component. That let a development artifact
		// relocated under such a directory skip the source-freshness validation the
		// development consumer must provide. The context is now derived from a
		// HOST-OBSERVED fact — whether a production kernel path was pinned at
		// activation — and forwarded explicitly, so a caller cannot obtain the
		// source-free ride merely by choosing a pathname component. An explicit
		// `options.consumer` (used by tests and callers that know their context)
		// still wins.
		const kernel = loadTaskWorkLedgerKernel(options.kernelPath ?? resolveTaskWorkLedgerKernelPath(), {
			consumer: options.consumer ?? resolveTaskWorkLedgerConsumerContext(),
		})
		const deps = options.verificationDeps ?? defaultVerificationDeps()
		// Single-writer authority is acquired BEFORE the first read, so two
		// coordinators cannot both observe the same committed revision and then
		// interleave writes (A5, A4). Stores that model no lock simply omit it.
		options.store.claim?.(options.sessionId)
		try {
			return await TaskWorkLedgerCoordinator.openClaimed(options, kernel, deps)
		} catch (error) {
			options.store.release?.(options.sessionId)
			throw error
		}
	}

	private static async openClaimed(
		options: TWLOpenOptions,
		kernel: TaskWorkLedgerKernel,
		deps: TWLHostVerificationDeps,
	): Promise<TaskWorkLedgerCoordinator> {
		const snapshot = options.store.read(options.sessionId)

		if (snapshot) {
			if (snapshot.sessionId !== options.sessionId) {
				throw new TWLIdentityError(`durable ledger belongs to session ${snapshot.sessionId}, not ${options.sessionId}`)
			}
			if (snapshot.taskId !== options.taskId) {
				throw new TWLIdentityError(`durable ledger belongs to task ${snapshot.taskId}, not ${options.taskId}`)
			}
			if (!snapshotValid(snapshot)) {
				throw new TWLIdentityError("durable ledger snapshot does not satisfy the snapshot invariants")
			}
			const step = await kernel.apply({ tag: "restore_snapshot", snapshot }, null)
			if (step.effect.kind === "refuse_transition") {
				throw new TWLIdentityError(`kernel refused snapshot restore: ${step.effect.violation}`)
			}
			const restored = new TaskWorkLedgerCoordinator(
				kernel,
				options.store,
				deps,
				step.model,
				step.projection,
				true,
				options.renewalPolicy ?? resolveProgressSensitiveRenewalPolicy(),
				options.allocationShadowObserver,
				options.executableVerification,
			)
			// Adopting durable state establishes the engineering baseline.
			restored.engineeringRevision = step.model.revision
			// ACT-CLINEMM-TDP-02: a RESTORE is NOT a new historical commit. It
			// establishes the current committed revision only — it must never
			// manufacture an initial breakdown or prior transitions. Recorded
			// as a distinct `baseline_loaded` event, never counted as a commit.
			restored.observeTimeline((recorder) => recorder.recordBaselineLoaded({ revision: step.model.revision }))
			return restored
		}

		// No snapshot. If the durable marker says this session was already
		// initialized, the state was lost and we MUST fail closed.
		if (options.store.hasInitializationMarker?.(options.sessionId) === true) {
			throw new TWLIdentityError(
				`session ${options.sessionId} has a durable initialization marker but no durable ledger snapshot; refusing to initialize over lost work`,
			)
		}

		// ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W3). A host-supplied
		// INITIAL item is subject to the same admission rule as a later proposal:
		// initializing a ledger whose obligation the host cannot observe would
		// create unsatisfiable work before the model has done anything.
		//
		// ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W5). The
		// ROOT obligation was exempt from that rule, and the exemption was a real
		// bypass: a session initialized with
		// `structure:/outside/phase0.txt:<markers>` committed a host-verification
		// root whose artifact the host could never observe, which is the same
		// unsatisfiable-by-construction shape the rule exists to prevent — and the
		// root condition is just as immutable as a child's. The root is therefore
		// checked through the SAME single admission function, not a second one.
		const initialConditions: TWLItemSpecInput[] = [
			...(options.items ?? []),
			...(options.completionCondition === null
				? []
				: [
						{
							itemId: "root",
							title: "the session's own completion condition",
							verificationCondition: options.completionCondition,
						},
					]),
		]
		// ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W2). The root
		// obligation is checked through the SAME scan as every later proposal, and
		// the scan now ALSO refuses reserved syntax that does not satisfy the
		// grammar — a root condition is just as immutable as a child's, and a
		// malformed root would otherwise initialize the whole ledger on an
		// obligation no host observation can ever decide.
		const initialScan = findInadmissibleConditions(initialConditions, deps)
		if (initialScan.malformed.length > 0) {
			throw new TWLIdentityError(
				`refusing to initialize session ${options.sessionId}: malformed machine-verification condition(s) — ${initialScan.malformed
					.map((entry) => `${entry.itemId} (${entry.condition})`)
					.join("; ")}. ${TWL_MACHINE_CONDITION_SYNTAX}`,
			)
		}
		if (initialScan.inadmissible.length > 0) {
			throw new TWLIdentityError(
				`refusing to initialize session ${options.sessionId}: machine-checkable condition(s) outside the host observation authority — ${initialScan.inadmissible
					.map((entry) => `${entry.itemId} (${entry.cause}: ${entry.artifactPath})`)
					.join("; ")}`,
			)
		}

		const step = await kernel.apply(
			{
				tag: "initialize",
				sessionId: options.sessionId,
				taskId: options.taskId,
				objective: options.objective,
				completionCondition: options.completionCondition,
				roundLimit: options.roundLimit ?? 8,
				// Initial items are classified by the HOST against the EFFECTIVE
				// policy — the same derivation every later proposal goes through.
				items: (options.items ?? []).map((spec) =>
					wireSpecForHost(spec, options.completionPolicy ?? TWL_POLICY_HOST_VERIFICATION_ONLY),
				),
				// TRUSTED host inputs: the effective policy and the assurance class
				// of the root obligation are established here, before any model
				// turn. A model proposal can never supply either.
				completionPolicy: options.completionPolicy ?? TWL_POLICY_HOST_VERIFICATION_ONLY,
				rootAssurance: options.rootAssurance ?? TWL_ASSURANCE_HOST_VERIFICATION,
				// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
				// (EQI-02): the TRUSTED host input. The host-owned task-level
				// executable-qualification requirement is established here, at
				// task admission, and is never supplied by a model proposal.
				qualificationRequirement: options.qualificationRequirement ?? TWL_QUALIFICATION_NONE,
			},
			null,
		)
		if (step.effect.kind === "refuse_transition") {
			throw new TWLIdentityError(`kernel refused initialization: ${step.effect.violation}`)
		}
		const coordinator = new TaskWorkLedgerCoordinator(
			kernel,
			options.store,
			deps,
			step.model,
			step.projection,
			false,
			options.renewalPolicy ?? resolveProgressSensitiveRenewalPolicy(),
			options.allocationShadowObserver,
			options.executableVerification,
		)
		// Initialization itself is a persistence obligation. The operation tag is
		// supplied so the observational timeline records it as the `initialize`
		// family with its true pre-ledger origin (revision 0), matching the
		// authority's own initialize transition (elm-bridge previousRevision 0).
		const committed = coordinator.commitCandidate(step, true, { tag: "initialize" })
		if (committed) {
			return coordinator
		}
		throw new TWLIdentityError("ledger initialization could not be persisted")
	}

	model(): TWLSnapshotJson {
		return this.committed
	}

	committedRevision(): number {
		return this.committed.revision
	}

	operatorProjection(): TWLProjectionJson {
		return this.projection
	}

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W2): whether this coordinator
	 * has been disposed.
	 *
	 * An outstanding automatic recovery must not outlive the session it
	 * belongs to. Once the coordinator is disposed, no further recovery
	 * attempt is started, so a bounded backoff can never keep a disposed
	 * ledger alive.
	 */
	private disposed = false

	dispose(): void {
		this.disposed = true
		try {
			this.store.release?.(this.committed.sessionId)
		} finally {
			this.kernel.dispose()
		}
	}

	// -- operations ---------------------------------------------------------

	proposeBreakdown(parentItemId: string, items: TWLItemSpecInput[]): Promise<TWLOpOutcome> {
		const refused = this.admissionRefusal(items)
		if (refused !== null) return Promise.resolve(refused)
		return this.run({ tag: "propose_breakdown", parentItemId, items: this.wireSpecs(items) })
	}

	decompose(itemId: string, items: TWLItemSpecInput[]): Promise<TWLOpOutcome> {
		const refused = this.admissionRefusal(items)
		if (refused !== null) return Promise.resolve(refused)
		return this.run({ tag: "decompose_item", itemId, items: this.wireSpecs(items) })
	}

	/**
	 * ACT-CLINEMM-VE-BRQ-04-C2 — THE HOST-OWNED BASELINE-RELATIVE OBLIGATION
	 * ADMISSION ROUTE.
	 *
	 * This is the ONLY path that may commit a pending `baseline_relative`
	 * obligation. It is deliberately NOT reachable through the model-facing
	 * tool surface (`ledger-tool.ts` exposes no operation that maps to it), and
	 * the generic `initialize` / `propose_breakdown` / `decompose_item` ingress
	 * keeps refusing a relative criterion unchanged.
	 *
	 * Everything except the criterion is the incumbent breakdown semantics: the
	 * kernel's `admit_relative_obligation` transition delegates to the SAME
	 * `breakdown` machinery, so duplicate identity, dependency, cycle,
	 * parent/disposed-scope and assurance-admissibility invariants are the
	 * kernel's own. The new obligation is committed PENDING with
	 * `pendingRequestRevision = null` (an honest absence: no request exists
	 * yet). No receipt, verification credit or settlement is produced.
	 *
	 * AUTHORIZATION is enforced HERE, at the host owner boundary, not by any
	 * caller-declared role or wire field:
	 *
	 *   - the effective activation policy must be enabled (default OFF in every
	 *     profile, including dogfood; an isolated fixture must opt in
	 *     explicitly);
	 *   - the RUNNING compiled kernel must declare the relative-admission
	 *     capability (fail closed for a stale/mismatched artifact);
	 *   - the activation policy is re-evaluated INSIDE the serialized chain
	 *     against the exact committed snapshot the transition applies to, so a
	 *     mid-flight disable refuses;
	 *   - the item spec passes the incumbent host admission scan.
	 *
	 * `sessionId` / `taskId` come from the committed host lifecycle and
	 * `expectRevision` from the committed revision (`run` supplies it), so a
	 * foreign or stale admission refuses in the kernel.
	 */
	async admitBaselineRelativeObligation(parentItemId: string, spec: TWLItemSpecInput): Promise<TWLOpOutcome> {
		const mandate = resolveBaselineRelativeAdmissionMandate()
		if (!mandate.enabled) {
			return {
				kind: "refused",
				violation: "relative_admission_disabled",
				model: this.committed,
				projection: this.projection,
			}
		}
		const refused = this.admissionRefusal([spec])
		if (refused !== null) return refused
		try {
			await this.kernel.requireRelativeAdmissionCapability()
		} catch {
			return {
				kind: "refused",
				violation: "relative_admission_capability_mismatch",
				model: this.committed,
				projection: this.projection,
			}
		}
		const policy = this.committed.completionPolicy ?? TWL_POLICY_HOST_VERIFICATION_ONLY
		const wire = {
			...wireSpecForHost(spec, policy),
			criterion: TWL_CRITERION_BASELINE_RELATIVE,
		}
		return this.run(
			{
				tag: "admit_relative_obligation",
				parentItemId,
				sessionId: this.committed.sessionId,
				taskId: this.committed.taskId,
				item: wire,
			},
			false,
			(snapshot) => {
				const currentMandate = resolveBaselineRelativeAdmissionMandate()
				if (!currentMandate.enabled) {
					return {
						kind: "refused",
						violation: "relative_admission_disabled",
						model: snapshot,
						projection: this.projection,
					}
				}
				return null
			},
		)
	}

	/**
	 * ACT-CLINEMM-VE-BRQ-04-C3 — THE HOST-OWNED BASELINE-RELATIVE SETTLEMENT
	 * ROUTE. ACT-CLINEMM-VE-BRQ-04-C3-C1 — AUTHORITY-OWNED EVIDENCE + BOUND
	 * OBLIGATION + EFFECT-TIME CURRENTNESS.
	 *
	 * The ONLY path that may commit a typed relative verification receipt for an
	 * authorized pending `baseline_relative` obligation. Like admission it is
	 * gated at the host owner, re-evaluated INSIDE the serialized chain, and NOT
	 * reachable through any model-facing route. It commits the existing typed v4
	 * relative criterion/result/binding through the compiled Elm
	 * `consume_verification` transition — no parallel engine, no absolute
	 * reinterpretation.
	 *
	 * C3-C1 REPAIR: the caller supplies NEITHER the handoff NOR the repeat
	 * evidence NOR the obligation identity. The AUTHORITY resolves the owned
	 * evidence for the currently admitted pair (`resolveSettlementEvidence`),
	 * VALIDATING the presented consuming request association against the
	 * association bound to the comparison authorization BEFORE the candidate
	 * evaluation ran. The frozen decision is derived from that resolved owned
	 * data and the explicit host policy. The EFFECT-TIME pre-check then RE-RESOLVES
	 * the owned evidence and RE-DERIVES the canonical decision against the exact
	 * snapshot the transition applies to, so a disabled policy, a superseded
	 * comparison, an advanced baseline epoch, a changed request, an unavailable
	 * or altered retained artifact, or a changed repeat/assurance fact refuses
	 * with NO effect. Only an ELIGIBLE result issues a receipt; REGRESSION /
	 * INDETERMINATE / insufficient assurance refuse.
	 */
	async settleBaselineRelativeObligation(input: {
		readonly itemId: string
		readonly receiptId: string
		readonly authority: {
			snapshot(): BroAuthoritySnapshot
			resolveSettlementEvidence(i: { readonly consuming: BroObligationBindingRef }): BroSettlementEvidenceResolution
		}
	}): Promise<TWLOpOutcome> {
		const refuseSettlement = (violation: string): TWLOpOutcome => ({
			kind: "refused",
			violation,
			model: this.committed,
			projection: this.projection,
		})
		if (!resolveBaselineRelativeAdmissionMandate().enabled) return refuseSettlement("relative_settlement_disabled")
		try {
			await this.kernel.requireRelativeAdmissionCapability()
		} catch {
			return refuseSettlement("relative_settlement_capability_mismatch")
		}
		const item = this.committed.items.find((candidate) => candidate.itemId === input.itemId)
		if (item === undefined) return refuseSettlement(`unknown_item:${input.itemId}`)
		if (item.criterion !== TWL_CRITERION_BASELINE_RELATIVE) return refuseSettlement(`not_relative_obligation:${input.itemId}`)
		if (item.state !== "awaiting_verification") return refuseSettlement(`verification_request_required:${input.itemId}`)
		const requestRevision = item.pendingRequestRevision
		if (requestRevision === null || requestRevision === undefined) {
			return refuseSettlement(`verification_request_identity_missing:${input.itemId}`)
		}
		// The CONSUMING request association, presented for VALIDATION against the
		// association bound to the comparison authorization. It never creates
		// authority and never fills a field.
		const consuming: BroObligationBindingRef = {
			taskId: this.committed.taskId,
			sessionId: this.committed.sessionId,
			itemId: input.itemId,
			conditionId: item.conditionId,
			requestRevision,
		}
		const resolved = input.authority.resolveSettlementEvidence({ consuming })
		if (resolved.kind !== "resolved") {
			if (resolved.reason === "authorization_superseded") {
				return refuseSettlement(`relative_settlement_authority_stale:${resolved.detail}`)
			}
			if (resolved.reason === "obligation_binding_mismatch") {
				return refuseSettlement(`relative_settlement_binding_stale:${input.itemId}`)
			}
			return refuseSettlement(`relative_settlement_authority_unresolved:${resolved.reason}`)
		}
		const decision = decideBroRelativeSettlement({
			evidence: resolved.evidence,
			assuranceRequirement: item.assuranceRequirement,
		})
		if (decision.kind !== "eligible" || decision.relativeResult === null || decision.relativeBinding === null) {
			return refuseSettlement(`relative_settlement_ineligible:${decision.detail}`)
		}
		return this.runBaselineRelativeConsume({
			itemId: input.itemId,
			receiptId: input.receiptId,
			relativeResult: decision.relativeResult,
			relativeBinding: decision.relativeBinding,
			authority: input.authority,
			consuming,
			expectedBinding: decision.relativeBinding,
		})
	}

	/**
	 * ACT-CLINEMM-VE-BRQ-04-C3 — the serialized consume transition with the
	 * EFFECT-TIME currentness guard for a relative settlement. Kept separate so
	 * the guard reads the exact snapshot the kernel transition applies to.
	 *
	 * C3-C1: at the consuming effect the guard RE-RESOLVES the authority-owned
	 * evidence (canonical pair identity + retained evidence + owned repeat /
	 * assurance / environment facts + the bound obligation association) and
	 * RE-DERIVES the canonical decision, requiring it to equal the decision the
	 * transition carries. A preflight snapshot or a prior accepted pure decision
	 * is never authority.
	 */
	private runBaselineRelativeConsume(input: {
		readonly itemId: string
		readonly receiptId: string
		readonly relativeResult: "pass" | "baseline_preserved"
		readonly relativeBinding: import("./elm-bridge").TWLRelativeBindingJson
		readonly authority: {
			snapshot(): BroAuthoritySnapshot
			resolveSettlementEvidence(i: { readonly consuming: BroObligationBindingRef }): BroSettlementEvidenceResolution
		}
		readonly consuming: BroObligationBindingRef
		readonly expectedBinding: import("./elm-bridge").TWLRelativeBindingJson
	}): Promise<TWLOpOutcome> {
		return this.run(
			{
				tag: "consume_verification",
				itemId: input.itemId,
				receiptId: input.receiptId,
				source: "host_observation",
				verdict: "verified",
				conditionId: input.consuming.conditionId,
				requestRevision: input.consuming.requestRevision,
				criterion: TWL_CRITERION_BASELINE_RELATIVE,
				relativeResult: input.relativeResult,
				relativeBinding: input.relativeBinding,
			},
			false,
			(snapshot) => {
				if (!resolveBaselineRelativeAdmissionMandate().enabled) {
					return {
						kind: "refused",
						violation: "relative_settlement_disabled",
						model: snapshot,
						projection: this.projection,
					}
				}
				const live = snapshot.items.find((candidate) => candidate.itemId === input.itemId)
				if (
					live === undefined ||
					live.criterion !== TWL_CRITERION_BASELINE_RELATIVE ||
					live.state !== "awaiting_verification" ||
					live.conditionId !== input.consuming.conditionId ||
					live.pendingRequestRevision !== input.consuming.requestRevision ||
					snapshot.taskId !== input.consuming.taskId ||
					snapshot.sessionId !== input.consuming.sessionId
				) {
					return {
						kind: "refused",
						violation: `relative_settlement_request_stale:${input.itemId}`,
						model: snapshot,
						projection: this.projection,
					}
				}
				const authorityState = input.authority.snapshot()
				const resolved = input.authority.resolveSettlementEvidence({ consuming: input.consuming })
				if (resolved.kind !== "resolved") {
					const violation =
						resolved.reason === "authorization_superseded"
							? `relative_settlement_authority_stale:${resolved.detail}`
							: `relative_settlement_authority_unresolved:${resolved.reason}`
					return { kind: "refused", violation, model: snapshot, projection: this.projection }
				}
				const evidence = resolved.evidence
				const current =
					authorityState.epoch === evidence.handoff.epoch &&
					authorityState.baselineObservationId === evidence.handoff.baselineObservationId &&
					authorityState.currentAuthorizationRevision === evidence.handoff.authorizationRevision &&
					authorityState.currentEvaluationId === evidence.handoff.evaluationId &&
					!authorityState.supersededEvaluationIds.includes(evidence.handoff.evaluationId)
				if (!current) {
					return {
						kind: "refused",
						violation: `relative_settlement_authority_stale:${evidence.handoff.evaluationId}`,
						model: snapshot,
						projection: this.projection,
					}
				}
				const decision = decideBroRelativeSettlement({
					evidence,
					assuranceRequirement: live.assuranceRequirement,
				})
				if (
					decision.kind !== "eligible" ||
					decision.relativeResult !== input.relativeResult ||
					decision.relativeBinding === null ||
					!sameRelativeBinding(decision.relativeBinding, input.expectedBinding) ||
					!sameRelativeBinding(decision.relativeBinding, input.relativeBinding)
				) {
					return {
						kind: "refused",
						violation: `relative_settlement_decision_stale:${input.itemId}`,
						model: snapshot,
						projection: this.projection,
					}
				}
				return null
			},
		)
	}

	// -- verification admission ---------------------------------------------

	/**
	 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W3) — THE TRUSTED ADMISSION
	 * BOUNDARY (extended by ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 W2).
	 *
	 * Every proposed item is checked BEFORE the kernel sees it, because a
	 * machine-checkable condition becomes a HOST-VERIFICATION obligation the
	 * moment it commits and is immutable afterwards. Two refusals live here:
	 *
	 *   - MALFORMED reserved syntax: it declared machine intent and cannot be
	 *     decided by any host observation, and it must never be downgraded into a
	 *     semantic claim that an attestation could discharge (W2);
	 *   - a well-formed condition whose artifact the effective verification
	 *     authority cannot observe, which is unsatisfiable by construction.
	 *
	 * Three properties are deliberate:
	 *
	 *   - it runs HERE, in the trusted seam, not in the model-facing validator, so
	 *     a caller that bypasses the tool still cannot commit such a condition;
	 *   - it is ALL-OR-NOTHING: one bad child refuses the whole proposal, so no
	 *     sibling is partially committed and no engineering authority advances
	 *     (the kernel is never invoked and the mutation token never moves);
	 *   - it never requires the artifact to EXIST — a promised future artifact is
	 *     admissible exactly when the artifact it will become would be observable.
	 */
	private admissionRefusal(items: readonly TWLItemSpecInput[]): TWLOpOutcome | null {
		const scan = findInadmissibleConditions(items, this.verificationDeps)
		// Malformed syntax is reported FIRST: it is a defect in the proposal the
		// model can fix directly, and reporting an observation failure for a
		// condition that was never parseable would point at the wrong repair.
		if (scan.malformed.length > 0) {
			return {
				kind: "refused",
				violation: `malformed_machine_verification_condition:${scan.malformed.map((entry) => entry.itemId).join(",")}`,
				model: this.committed,
				projection: this.projection,
				malformedConditions: scan.malformed,
			}
		}
		if (scan.inadmissible.length === 0) return null
		return {
			kind: "refused",
			violation: `inadmissible_verification_condition:${scan.inadmissible.map((entry) => entry.itemId).join(",")}`,
			model: this.committed,
			projection: this.projection,
			inadmissibleConditions: scan.inadmissible,
		}
	}

	/**
	 * Classify one artifact name against the authority in force RIGHT NOW.
	 *
	 * Live observation grants are re-resolved per call (see
	 * `effectiveObservationRoots`), so a revoked or expired grant cannot make an
	 * artifact admissible later merely because it was admissible earlier.
	 */
	classifyArtifact(artifactPath: string): TWLArtifactAdmissibility {
		return classifyArtifactAdmissibility(artifactPath, this.verificationDeps)
	}

	/**
	 * The locations a machine-checkable condition may legitimately point at.
	 *
	 * This is the host's OWN authority, reported so the model can discover a
	 * legitimate evidence location instead of guessing one (W4). It is never a
	 * model-supplied value and authorizing any of it does not widen authority.
	 */
	observationAuthority(): readonly string[] {
		return effectiveObservationRoots(this.verificationDeps)
	}

	/** Every proposal is classified by the HOST against the committed policy. */
	private wireSpecs(items: TWLItemSpecInput[]): Record<string, unknown>[] {
		const policy = this.committed.completionPolicy ?? TWL_POLICY_HOST_VERIFICATION_ONLY
		return items.map((spec) => wireSpecForHost(spec, policy))
	}

	/**
	 * Select one item as the active execution target.
	 *
	 * ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W2). The HOST also selects,
	 * as bounded continuation of outstanding eligible work after the model has
	 * had the scheduling grace to choose. That act is RUNTIME-OWNED SCHEDULING,
	 * not a model engineering decision: it advances the durable revision (the
	 * assignment must be persisted and acknowledged like any other transition)
	 * but it must NOT consume the model's mutation authority, because the model
	 * can never observe a host act that commits between its own request
	 * preparation and dispatch. `runtimeOwnedScheduling` states that ownership
	 * explicitly; a model proposal keeps using the token it was given.
	 */
	async selectItem(itemId: string, options?: { readonly runtimeOwnedScheduling?: boolean }): Promise<TWLOpOutcome> {
		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W3):
		// DEPENDENT SELECTION IS A PROGRESSION BOUNDARY.
		//
		// A settlement is not permanent authority. Before the kernel is asked
		// whether this item is eligible, the host reconciles every settled
		// executable obligation with the subject that exists NOW and withdraws
		// the current authority of the ones whose evidence no longer applies.
		// The kernel then refuses an unresolved dependency through its own
		// eligibility rule — there is no second eligibility decision here.
		await this.reconcileCurrentEvidenceApplicability()

		// ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C4):
		// the renewal gate is evaluated INSIDE the serialized operation chain,
		// against the EXACT snapshot the kernel transition is applied to.
		//
		// It used to be evaluated here, BEFORE the operation was queued, reading
		// `this.committed` directly. That read is NOT serialized with the
		// transition: an operation committed between the read and the kernel's
		// apply changes the state the gate judged. Concretely, a quantum expiry
		// committed in that window sets the item's `renewalPending` marker, so
		// the transition becomes a SAME-ITEM RENEWAL that the gate never
		// evaluated — a renewal that escapes the renewal budget.
		//
		// The gate now runs as a PRE-CHECK on the very snapshot the transition
		// consumes, so the policy and the transition always judge the same
		// state.
		let decision: TWLRenewalDecision | null = null
		const outcome = this.run({ tag: "select_item", itemId }, options?.runtimeOwnedScheduling === true, (snapshot) => {
			const evaluated = this.renewalDecisionFor(itemId, snapshot)
			decision = evaluated
			if (evaluated === null || evaluated.kind !== "stagnation_exhausted") return null
			this.lastRenewalDecision = {
				itemId,
				decision: evaluated.kind,
				classification: evaluated.classification,
				reason: evaluated.reason,
				committed: false,
				policyMode: "enabled",
			}
			return {
				kind: "refused",
				violation: `stagnation_budget_exhausted:${itemId}`,
				model: snapshot,
				projection: this.projection,
			}
		})
		void outcome.then(
			(result) => {
				if (decision === null) return
				// A COMMITTED renewal is the outcome that actually happened;
				// a refused kernel transition is not. The two are never
				// conflated.
				this.lastRenewalDecision = {
					itemId,
					decision: decision.kind,
					classification: decision.classification,
					reason: decision.reason,
					committed: result.kind === "committed",
					policyMode: "enabled",
				}
			},
			() => {
				if (decision === null) return
				this.lastRenewalDecision = {
					itemId,
					decision: decision.kind,
					classification: decision.classification,
					reason: decision.reason,
					committed: false,
					policyMode: "enabled",
				}
			},
		)
		return outcome
	}

	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): attach the ADVISORY
	 * shadow observer to this coordinator.
	 *
	 * It is deliberately a MUTABLE attachment, and it is the ONLY way the
	 * shadow is armed at runtime. The observer is a SINK: it observes, it
	 * never decides, and attaching it cannot change an allocation
	 * decision.
	 *
	 * Passing `undefined` DETACHES the observer, which restores the
	 * DEFAULT-OFF behaviour exactly.
	 */
	setAllocationShadowObserver(
		observer: ((observation: TWLAllocationShadowObservation, context: TWLAllocationShadowContext) => void) | undefined,
	): void {
		;(this as unknown as { allocationShadowObserver?: unknown }).allocationShadowObserver = observer
	}

	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the AUTHORITATIVE
	 * disposition of the MOST RECENT allocation proposal.
	 *
	 * It is the REAL outcome, read from the coordinator's own renewal
	 * decision record — the record that already distinguishes a decision
	 * ATTEMPT from a COMMITTED outcome. It is never derived from the
	 * shadow's own observation.
	 *
	 * It returns `undefined` when no proposal has been made yet, so a
	 * consumer can never read a disposition that was never established.
	 */
	allocationShadowAuthoritativeDisposition(
		decision: TWLRenewalDecision | null,
	): "committed" | "refused" | "not_committed" | "unavailable" | undefined {
		// The PSR01 gate's OWN decision for THIS proposal is the primary
		// source of truth: it is the authority that can REFUSE the
		// proposal.
		if (decision !== null) {
			if (decision.kind === "stagnation_exhausted") return "refused"
			// The gate did not refuse, but the transition has NOT been
			// applied yet, so the COMMIT outcome is not knowable here. The
			// coordinator's own renewal decision record carries the
			// committed outcome once the transition lands.
			//
			// So a gate-approved proposal is bound to "not_committed" at the
			// observation boundary: the observation NEVER claims a
			// commitment it cannot see.
			return "not_committed"
		}
		return undefined
	}

	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): report the
	 * allocation decision to the ADVISORY shadow, if one is armed.
	 *
	 * It is deliberately the LAST thing this class does before the
	 * incumbent decision is returned:
	 *
	 *   - it observes, it never decides;
	 *   - the observation is built ONLY from committed, kernel-owned
	 *     state, so it can never carry synthetic progress evidence;
	 *   - the observer is called, never awaited, so no subprocess
	 *     evaluation can delay the synchronous Elm transition path;
	 *   - an observer that throws is swallowed, because a shadow
	 *     failure must never affect the allocation decision.
	 */
	private observeAllocationShadow(
		itemId: string,
		item: TWLWorkItemJson,
		snapshot: TWLSnapshotJson,
		decision: TWLRenewalDecision | null,
	): void {
		const observer = this.allocationShadowObserver
		if (!observer) return
		try {
			const scope = this.renewalScopeOf(itemId, snapshot)
			const lineage = new Set(scope.map((member) => member.itemId))
			// The kernel's OWN eligibility proxy decides what counts as an
			// eligible alternative. A SIBLING (outside the incumbent's
			// lineage) is genuinely independent work.
			const disposed = new Set(
				snapshot.items.filter((candidate) => !isOpenTwlState(candidate.state)).map((candidate) => candidate.itemId),
			)
			const candidates = snapshot.items
				.filter((candidate) => candidate.itemId !== itemId)
				.map((candidate) => advisoryCandidateFor(candidate, lineage, disposed))
			const eligibleAlternatives = candidates.filter((candidate) => candidate.eligible)
			const independentAlternatives = eligibleAlternatives.filter((candidate) => !candidate.inIncumbentLineage)
			// The DISTINCT host-authoritative receipt identities of the
			// incumbent's OWN condition. A repeated request against an
			// unchanged artifact produces the SAME identity and earns
			// nothing.
			const distinctIdentities = new Set<string>()
			const negativeIdentities = new Set<string>()
			for (const receipt of item.receipts ?? []) {
				if (receipt.verdict === "unavailable") continue
				const identity = `${receipt.conditionId}\u0000${receipt.verdict}`
				distinctIdentities.add(identity)
				if (receipt.verdict === "unverified") negativeIdentities.add(identity)
			}
			const observation: TWLAllocationShadowObservation = {
				isSameItemRenewal: item.renewalPending === true,
				incumbentBlockers: (item.blockers ?? []).length,
				incumbentOwnedWait: item.pendingRequestRevision !== null,
				incumbentDistinctReceiptIds: distinctIdentities.size,
				incumbentNegativeReceiptIds: negativeIdentities.size,
				incumbentObservationCovered: this.renewalCoverageOf(item, snapshot) === "covered",
				incumbentDeclaredProgress:
					(item.checkpoint !== null && item.checkpoint !== undefined) ||
					(item.attestations ?? []).length > 0 ||
					(item.evidenceRefs ?? []).length > 0,
				independentAlternativeCount: independentAlternatives.length,
				incumbentChildCount: (item.childItemIds ?? []).length,
				// The EXERCISE counters are carried for disclosure ONLY.
				// The policy does not read them: they establish nothing
				// about progress.
				incumbentRenewalCount: scope.reduce((total, member) => total + (member.renewalCount ?? 0), 0),
				incumbentExpiryCount: scope.reduce((total, member) => total + (member.expiryCount ?? 0), 0),
			}
			observer(observation, {
				sessionId: snapshot.sessionId,
				itemId,
				revision: snapshot.revision,
				// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the
				// AUTHORITATIVE disposition of THIS proposal.
				//
				// It is derived from the PSR01 gate's OWN decision for this
				// proposal — the gate that has just run — and from the
				// coordinator's own renewal decision record for the COMMIT
				// outcome.
				//
				// When the gate refused the proposal, the disposition is
				// "refused" and there is NO effective decision: a refused
				// renewal renews nothing. When the outcome cannot be
				// correlated safely, it is reported as "unavailable" rather
				// than guessed.
				authoritativeDisposition: this.allocationShadowAuthoritativeDisposition(decision),
			})
		} catch {
			// A shadow failure must NEVER affect the allocation decision.
		}
	}

	/**
	 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 (W4): the renewal gate.
	 *
	 * `selectItem` is the ONE choke point every same-item renewal commits
	 * through — the model's `select` proposal AND the host's own bounded
	 * continuation both arrive here — so this is the committed allocation
	 * boundary the policy belongs at.
	 *
	 * It returns a REFUSAL only for a SAME-ITEM RENEWAL whose bounded budget
	 * is exhausted. An ordinary allocation (a first selection, or a selection
	 * of a different item) is never refused here: the policy governs RENEWAL,
	 * not ownership. It never schedules, never commits, and never overrides an
	 * earlier authoritative decision.
	 *
	 * A renewal is recognised by the kernel's OWN durable marker: the target
	 * item's `renewalPending` is set when its allocation ended in an expiry,
	 * and the kernel consumes it on the next `select_item` of that same item.
	 * Reading the committed marker means this gate and the kernel agree on
	 * what a renewal is — there is no second notion of "renewal".
	 */
	private renewalDecisionFor(itemId: string, snapshot: TWLSnapshotJson): TWLRenewalDecision | null {
		const policy = this.renewalPolicy
		const item = snapshot.items.find((candidate) => candidate.itemId === itemId)
		if (!item) return null
		// NOT a renewal: the item's allocation did not end in an expiry.
		if (item.renewalPending !== true) return null
		// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3/W1): the ADVISORY
		// observation happens at the REAL allocation boundary, and it
		// happens for EVERY renewal — whether or not the PSR01 renewal
		// gate is enabled.
		//
		// The observer is a SINK: it is called, never awaited, and it has
		// no return value that could influence this function. The
		// decision below is computed exactly as it was before, so the
		// incumbent allocation is unaffected by the observation.
		//
		// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the PSR01 GATE
		// is evaluated FIRST, and the observation is made AFTER it, so the
		// observation's authoritative disposition is the disposition of
		// THIS proposal rather than of the previous one.
		//
		// The predecessor observed BEFORE the gate, so the disposition it
		// could read was the PREVIOUS proposal's outcome — a stale
		// disposition attached to the wrong proposal. The gate's own
		// decision is computed below and handed to the observation.
		//
		// The COMMIT outcome is NOT knowable here: the transition has not
		// been applied yet. So a gate-approved proposal is bound to
		// "not_committed" HERE, and the coordinator's own renewal decision
		// record carries the committed outcome once the transition lands.
		// The observation therefore NEVER claims a commitment it cannot
		// see.
		const decision = policy.enabled ? this.decideRenewalFor(itemId, item, snapshot) : null
		this.observeAllocationShadow(itemId, item, snapshot, decision)
		return decision
	}

	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the PSR01 renewal
	 * gate's decision for THIS proposal.
	 *
	 * It is computed against the EXACT snapshot the transition consumes, so
	 * the gate and the transition always judge the same state.
	 */
	private decideRenewalFor(itemId: string, item: TWLWorkItemJson, snapshot: TWLSnapshotJson): TWLRenewalDecision | null {
		const scope = this.renewalScopeOf(itemId, snapshot)
		return decideTwlRenewal(
			{
				committedRenewals: scope.reduce((total, member) => total + (member.renewalCount ?? 0), 0),
				// CUMULATIVE receipt credits for the LINEAGE. They are NOT
				// interval-specific progress: the ledger does not durably scope
				// a receipt to the allocation interval it was observed in.
				receiptCredits: scope.reduce((total, member) => total + countReceiptCredits(member), 0),
				coverage: this.renewalCoverageOf(item, snapshot),
				ownedWait: item.pendingRequestRevision !== null,
				externalBlocker: item.blockers.length > 0,
			},
			this.renewalPolicy,
		)
	}

	/**
	 * The item's RECOVERY SCOPE: its ancestors, itself and its descendants.
	 *
	 * The kernel's own `parentItemId` IS the lineage identity, so no
	 * obligation-equivalence oracle is introduced.
	 *
	 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C2). The
	 * scope bounds the lineage's RENEWAL COUNT, and the guarantee is narrowed
	 * accordingly to SAME-ITEM RENEWAL REFUSAL. It does NOT bound the
	 * lineage's AGGREGATE COMMITTED EXPENDITURE: a child carries no
	 * `renewalPending` marker, so it is a FIRST SELECTION and draws a fresh
	 * quantum of its own. A production-seam witness measured a lineage at
	 * 40 charged rounds (parent 24, child 8, grandchild 8) while the parent's
	 * renewalCount stayed at 2 — the renewal budget was not replenished, but
	 * the expenditure grew. No lineage-wide expenditure conservation is
	 * claimed, because bounding it would require new architecture.
	 *
	 * Two properties DO follow from using the kernel's parent/child identity:
	 *
	 *   - a decomposed obligation and its children share ONE renewal-count
	 *     budget, so a child's renewal is charged against its ancestors'
	 *     consumed renewals and moving the same work into a fresh child does
	 *     not buy fresh RENEWALS;
	 *   - a SIBLING is deliberately NOT in scope: it is a genuinely
	 *     independent obligation and may receive its own ordinary
	 *     allocation.
	 *
	 * A SIBLING is deliberately NOT in scope: it is a genuinely independent
	 * obligation and may receive its own ordinary allocation.
	 */
	private renewalScopeOf(itemId: string, snapshot: TWLSnapshotJson): TWLWorkItemJson[] {
		const items = snapshot.items
		const byId = new Map(items.map((candidate) => [candidate.itemId, candidate]))
		const scope = new Set<string>([itemId])
		// DESCENDANTS: the item's own decomposition. A decomposed obligation
		// and its children share ONE recovery budget.
		let grew = true
		while (grew) {
			grew = false
			for (const candidate of items) {
				if (scope.has(candidate.itemId)) continue
				const parent = candidate.parentItemId
				if (parent !== null && parent !== undefined && scope.has(parent)) {
					scope.add(candidate.itemId)
					grew = true
				}
			}
		}
		// ANCESTORS: the chain above the item. A child's recovery budget is
		// charged against its ancestors' consumed renewals, so moving the same
		// work into a fresh child does not buy fresh budget.
		let cursor = byId.get(itemId)?.parentItemId ?? null
		while (cursor !== null && cursor !== undefined && !scope.has(cursor)) {
			scope.add(cursor)
			cursor = byId.get(cursor)?.parentItemId ?? null
		}
		return items.filter((candidate) => scope.has(candidate.itemId))
	}

	/**
	 * Whether the host can OBSERVE this OBLIGATION's own evidence.
	 *
	 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C1). The
	 * previous computation was wrong in three independent ways, and each is
	 * corrected here:
	 *
	 *   1. It inherited coverage from the LINEAGE. A semantic obligation whose
	 *      ancestor or descendant carried a machine-checkable condition was
	 *      declared COVERED, so the ABSENCE of a receipt on the semantic
	 *      obligation was read as the absence of progress. Coverage is now
	 *      computed from the RENEWED ITEM'S OWN condition only: a relative's
	 *      condition observes the relative, never this obligation.
	 *
	 *   2. It treated the mere PRESENCE of a machine-checkable condition as an
	 *      observation channel, even when the host had already answered
	 *      `unavailable` for it. An `unavailable` verdict means the host could
	 *      not observe the obligation, so the absence of a further verdict
	 *      establishes NOTHING. The coverage is UNKNOWN in that case.
	 *
	 *   3. It called the result "progress coverage" at all. The ledger does
	 *      not durably scope a receipt to the allocation interval it was
	 *      observed in, so receipt credits are CUMULATIVE, never
	 *      interval-specific. The coverage is an OBSERVATION-CHANNEL fact and
	 *      nothing more; the ABSENCE of a new receipt is never, by itself,
	 *      sufficient to establish the absence of engineering progress.
	 *
	 * Unknown coverage is not evidence of stagnation, so the existing
	 * behaviour is preserved for such an item and the uncertainty is disclosed.
	 */
	private renewalCoverageOf(item: TWLWorkItemJson, snapshot: TWLSnapshotJson): "covered" | "unknown" {
		return renewalCoverageForItem(item, snapshot.allocationHistoryComplete === true)
	}

	observeProgress(itemId: string, evidenceRefs: string[], evidenceBearing: boolean): Promise<TWLOpOutcome> {
		return this.run({ tag: "observe_progress", itemId, evidenceRefs, evidenceBearing })
	}

	checkpoint(
		itemId: string,
		checkpointId: string,
		summary: string,
		evidenceRefs: string[],
		nextAction: string | null,
	): Promise<TWLOpOutcome> {
		return this.run({ tag: "checkpoint_item", itemId, checkpointId, summary, evidenceRefs, nextAction })
	}

	yieldQuantum(itemId: string, disposition: "continue" | "yield" | "block" | "refine", reason?: string): Promise<TWLOpOutcome> {
		return this.run({
			tag: "yield_quantum",
			itemId,
			disposition,
			...(reason === undefined ? {} : { reason }),
		})
	}

	block(itemId: string, blockers: string[]): Promise<TWLOpOutcome> {
		return this.run({ tag: "block_item", itemId, blockers })
	}

	unblock(itemId: string, resolved: string[]): Promise<TWLOpOutcome> {
		return this.run({ tag: "unblock_item", itemId, resolved })
	}

	requestVerification(itemId: string): Promise<TWLOpOutcome> {
		return this.run({ tag: "request_verification", itemId })
	}

	/**
	 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03,
	 * W3): RECORD A CONDITION-BOUND QUALIFICATION OBSERVATION.
	 *
	 * This is the HOST-to-KERNEL transition. It is deliberately NOT reachable
	 * through the model-facing tool surface: `ledger-tool.ts` exposes no
	 * operation that maps to it, so a model turn can neither create nor alter
	 * qualification evidence.
	 *
	 * The HOST owns executable observation and applicability validation; the
	 * KERNEL owns the corresponding qualification transition.
	 */
	recordQualificationEvidence(evidence: {
		readonly predicateId: string
		readonly predicateDefinitionDigest: string
		readonly subjectDigest: string
		readonly oracleDigest: string
		readonly invocationId: string
		readonly producerIdentity: string
		readonly outcome: string
	}): Promise<TWLOpOutcome> {
		return this.run({
			tag: "record_qualification_evidence",
			evidence: { ...evidence },
		})
	}

	/**
	 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1
	 * (EQI-03-C1, W1): REVOKE A QUALIFICATION CREDIT WHOSE APPLICABILITY WAS
	 * LOST.
	 *
	 * This is the HOST-to-KERNEL revocation. Like `recordQualificationEvidence`
	 * it is deliberately NOT reachable through the model-facing tool surface:
	 * `ledger-tool.ts` exposes no operation that maps to it, so a model turn
	 * can neither grant nor revoke qualification.
	 *
	 * The HISTORICAL evidence record is conserved by the kernel; only the
	 * CURRENT authority is cleared.
	 */
	invalidateQualificationEvidence(reason: string): Promise<TWLOpOutcome> {
		return this.run({
			tag: "invalidate_qualification_evidence",
			reason,
		})
	}

	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W3) — REVOKE
	 * ONE OBLIGATION'S CURRENT AUTHORITY, CONSERVING ITS HISTORY.
	 *
	 * This is the incumbent revocation transition, scoped to one obligation. The
	 * committed receipts, the settled state and every historical fact survive;
	 * only CURRENT applicability is withdrawn, so dependency and completion
	 * authority stop resting on evidence that no longer describes the subject.
	 *
	 * Host-only, like its task-level sibling: `ledger-tool.ts` exposes no
	 * operation that maps to it.
	 */
	invalidateItemQualificationEvidence(itemId: string, reason: string): Promise<TWLOpOutcome> {
		return this.run({
			tag: "invalidate_qualification_evidence",
			itemId,
			reason,
		})
	}

	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W3) — WHY A
	 * SETTLED OBLIGATION'S EVIDENCE NO LONGER APPLIES, or `null` when it does.
	 *
	 * Every branch can only REMOVE authority, and every branch fails closed: an
	 * unobservable subject, an unavailable authority, a changed authorized
	 * predicate and an absent in-process settlement record are all non-applicable.
	 * Nothing here grants credit, and nothing here decides eligibility — the
	 * kernel decides that from the commitment, exactly as before.
	 */
	private evidenceApplicabilityLapse(itemId: string): string | null {
		const applied = readAppliedEvidenceSubject(this.committed.taskId, itemId)
		if (applied === null) {
			// The settlement was not observed in THIS process (a restored
			// session, or a snapshot promoted into state). Persisted success is
			// not trusted current applicability: requalification is required.
			return "session_restored_without_evidence_authority"
		}
		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03-C1 (DEV-03-C1, W3):
		// THE RECORD MUST BELONG TO THIS LIFECYCLE, THIS OBLIGATION AND AN ACTUAL
		// RECEIPT.
		//
		// The registry is process-global and keyed by task and item only, so
		// without these checks a record produced by a DIFFERENT session that
		// happened to carry the same identity, or a settlement that produced no
		// receipt at all, would be read as current authority for this obligation.
		if (applied.sessionId !== this.committed.sessionId) return "foreign_session_evidence"
		if (applied.taskId !== this.committed.taskId || applied.itemId !== itemId) {
			return "foreign_obligation_evidence"
		}
		if (typeof applied.receiptId !== "string" || applied.receiptId.length === 0) {
			return "settlement_receipt_missing"
		}
		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03-C1 (DEV-03-C1, W3):
		// CURRENT APPLICABILITY IS RE-ESTABLISHED FROM THE SETTLEMENT'S OWN
		// OBSERVATION CONTEXT.
		//
		// A settlement produced through a host-authorized BINDING records the
		// working copy it was authorized against and the authorized check's
		// relevant inputs. That record is in-process only and is never serialised,
		// so it IS the trusted evidence identity — a restored session has none and
		// therefore still fails closed (see the `applied === null` branch above).
		//
		// Requiring a coordinator-level authority object here instead would
		// discard a genuine settlement the host itself just produced through the
		// binding route, which is the route the incumbent DEV-02 seam uses.
		let liveWorkspaceDigest: string
		try {
			liveWorkspaceDigest = `sha256:${createHash("sha256").update(realpathSync(applied.workspaceRoot)).digest("hex")}`
		} catch {
			return "workspace_unobservable"
		}
		if (liveWorkspaceDigest !== applied.workspaceRootDigest) return "workspace_mismatch"
		const authority = this.executableVerification
		if (authority !== undefined) {
			const check = authority.checkFor(itemId)
			if (check === null) return "authorized_check_unavailable"
			if (check.definitionDigest !== applied.predicateDefinitionDigest) {
				// The authorized predicate itself changed: the earlier pass is
				// evidence for a DIFFERENT predicate, not for this one.
				return "authorized_predicate_changed"
			}
			if (!hasAuthorizedLocalCheckCapability(check)) return "authorized_check_unavailable"
			// The CURRENT authority's working copy must be the settlement's own,
			// so a foreign checkout cannot inherit applicability.
			let authorityRootDigest: string
			try {
				authorityRootDigest = `sha256:${createHash("sha256").update(realpathSync(authority.workspaceRoot)).digest("hex")}`
			} catch {
				return "workspace_unobservable"
			}
			if (authorityRootDigest !== applied.workspaceRootDigest) return "workspace_mismatch"
		}
		const live = observeLocalSourceSubject(applied.workspaceRoot, applied.relevantPaths)
		if (
			live === null ||
			live.unsupportedIndexState !== null ||
			live.unreadableRelevantPaths.length > 0 ||
			live.unsupportedRelevantPaths.length > 0
		) {
			return "subject_unobservable"
		}
		if (live.subjectDigest !== applied.subjectDigest) return "subject_advanced"
		return null
	}

	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W3) — RECONCILE
	 * COMMITTED SETTLEMENTS WITH THE SUBJECT THAT EXISTS NOW.
	 *
	 * Called at the progression boundaries (dependent selection and terminal
	 * completion). It observes the CURRENT subject for every settled
	 * executable-verification obligation and asks the kernel to withdraw the
	 * current authority of the ones whose evidence no longer applies.
	 *
	 * It never rewrites history, never reopens a discharged item and never
	 * decides eligibility itself: withdrawal is a kernel transition, and the
	 * kernel's own eligibility and completion rules then do the refusing. An
	 * obligation already recorded as non-applicable is left alone, so this is
	 * idempotent and cheap on the ordinary path.
	 */
	private async reconcileCurrentEvidenceApplicability(): Promise<void> {
		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03-C1 (DEV-03-C1, W1):
		// THE DISCRIMINATOR IS THE COMMITTED OBLIGATION, NOT THE CONFIGURED
		// AUTHORITY.
		//
		// DEV-03 returned early whenever no executable-verification authority was
		// configured, which conflated two DIFFERENT situations:
		//
		//   - an ORDINARY task with no executable obligations owes no
		//     applicability contract at all and must keep the incumbent behaviour
		//     exactly;
		//   - an obligation whose COMMITTED assurance class REQUIRES executable
		//     evidence, whose authority has since disappeared (a restored
		//     session, a host that no longer provisions the check), still owes
		//     that contract and cannot satisfy it, so its current credit must be
		//     withdrawn.
		//
		// The loop below already discriminates on
		// `TWL_ASSURANCE_EXECUTABLE_VERIFICATION`, which is exactly the first
		// situation's exclusion, so the early return added no protection there.
		// Missing authority is a LAPSE, not an exemption: the lapse function fails
		// closed for it, and a settlement that was never observed in THIS process
		// is never trusted current authority.
		for (const item of this.committed.items) {
			if (item.assuranceRequirement !== TWL_ASSURANCE_EXECUTABLE_VERIFICATION) continue
			if (item.state !== "verified") continue
			const applicability = (item as unknown as Record<string, unknown>).qualificationApplicability
			if (typeof applicability === "string" && applicability.startsWith("not_applicable:")) continue
			const lapse = this.evidenceApplicabilityLapse(item.itemId)
			if (lapse === null) continue
			await this.invalidateItemQualificationEvidence(item.itemId, lapse)
		}
	}

	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1 (DEV-04-C1, W3) —
	 * THE HOST'S SYNCHRONOUS APPLICABILITY PROBE FOR THE ADMISSION BOUNDARY.
	 *
	 * `reconcileCurrentEvidenceApplicability` performs the kernel WITHDRAWAL at
	 * the progression boundaries, which are asynchronous. The work-plane
	 * admission boundary is a synchronous decision taken before a tool call, so
	 * it cannot await that reconciliation; it asks this SAME lapse predicate
	 * instead, and the kernel remains the only authority that withdraws.
	 *
	 * Every branch can only REMOVE authority, and only a SETTLED
	 * executable-verification obligation can be reported. `null` means nothing
	 * observed is stale.
	 */
	currentEvidenceApplicabilityLapse(): { readonly itemId: string; readonly reason: string } | null {
		for (const item of this.committed.items) {
			if (item.assuranceRequirement !== TWL_ASSURANCE_EXECUTABLE_VERIFICATION) continue
			if (item.state !== "verified") continue
			const applicability = (item as unknown as Record<string, unknown>).qualificationApplicability
			// A WITHTHDRAWN AUTHORITY IS NOT CURRENT AUTHORITY. The kernel
			// conserves the settled state and its receipts and marks only the
			// applicability, so admission must read that mark: otherwise a
			// dependent would be admitted immediately after the withdrawal that
			// exists precisely to stop it.
			if (typeof applicability === "string" && applicability.startsWith("not_applicable:")) {
				return Object.freeze({ itemId: item.itemId, reason: applicability })
			}
			const lapse = this.evidenceApplicabilityLapse(item.itemId)
			if (lapse !== null) return Object.freeze({ itemId: item.itemId, reason: lapse })
		}
		return null
	}

	consumeVerification(
		itemId: string,
		receiptId: string,
		source: "host_observation" | "executed_check" | "model_assertion" | "command_exit" | "structure",
		verdict: "verified" | "unverified" | "unavailable",
		conditionId: string,
		requestRevision: number,
	): Promise<TWLOpOutcome> {
		return this.run({ tag: "consume_verification", itemId, receiptId, source, verdict, conditionId, requestRevision })
	}

	/**
	 * Charge one REAL runtime round to the active item.
	 *
	 * `roundId` is the exact identity of the observation. A duplicated or replayed
	 * identity is not charged twice. Reaching the quantum limit is a scheduling
	 * boundary (a `yield_to_parent` effect), never an engineering verdict.
	 */
	recordRound(itemId: string, roundId: string): Promise<TWLOpOutcome> {
		return this.run({ tag: "record_round", itemId, roundId })
	}

	withdraw(itemId: string, reason: string): Promise<TWLOpOutcome> {
		return this.run({ tag: "withdraw_item", itemId, reason })
	}

	suspend(): Promise<TWLOpOutcome> {
		return this.run({ tag: "suspend" })
	}

	resume(): Promise<TWLOpOutcome> {
		return this.run({ tag: "resume" })
	}

	async evaluateCompletion(): Promise<TWLOpOutcome> {
		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W3):
		// TERMINAL COMPLETION IS A PROGRESSION BOUNDARY.
		//
		// A settled ledger is not a qualified ledger unless the settlements are
		// still CURRENT. An obligation whose evidence no longer applies becomes
		// outstanding again through the kernel's own applicability rule, so the
		// completion decision cannot authorize a qualified success on it.
		await this.reconcileCurrentEvidenceApplicability()

		// ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01 (W3.2).
		//
		// A RESTORED obligation that was verified under a condition the
		// corrected grammar now REFUSES keeps its historical receipt (nothing is
		// rewritten and no completed session is reopened), but it must not
		// contribute NEW parent-completion authority: the kernel counts a
		// `verified` item as settled, and the host can no longer decide that
		// condition at all.
		//
		// The host refuses the completion AUTHORIZATION here rather than
		// rewriting any state — the same seam that already refuses a malformed
		// settlement. The refusal names the offending obligation.
		const invalidlySettled = this.invalidlySettledObligations()
		if (invalidlySettled.length > 0) {
			return Promise.resolve({
				kind: "refused",
				violation: `invalidly_settled_condition_blocks_completion:${invalidlySettled.join(",")}`,
				model: this.committed,
				projection: this.projection,
			})
		}
		return this.run({ tag: "evaluate_completion" })
	}

	/**
	 * ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01 (W3.2) — THE OBLIGATIONS WHOSE
	 * SETTLEMENT NO LONGER RESTS ON A DECIDABLE CONDITION.
	 *
	 * These are the item identities whose committed condition the canonical
	 * classifier now refuses, while the item is already `verified`. Their
	 * historical receipt is preserved; only their authority to settle an
	 * ANCESTOR is withheld.
	 */
	private invalidlySettledObligations(): string[] {
		return findInvalidlySettledItems(this.committed.items)
	}

	/**
	 * The invalidly settled obligations that DESCEND from `itemId`.
	 *
	 * An item may not be settled on the strength of a descendant whose
	 * condition the host can no longer decide: that descendant's historical
	 * receipt is preserved, but it cannot decide the ancestor's completion.
	 */
	private invalidlySettledDescendantsOf(itemId: string): string[] {
		const invalid = new Set(this.invalidlySettledObligations())
		if (invalid.size === 0) return []
		const byId = new Map(this.committed.items.map((item) => [item.itemId, item]))
		const descendants: string[] = []
		for (const candidate of invalid) {
			let cursor = byId.get(candidate)?.parentItemId ?? null
			while (cursor !== null) {
				if (cursor === itemId) {
					descendants.push(candidate)
					break
				}
				cursor = byId.get(cursor)?.parentItemId ?? null
			}
		}
		return descendants
	}

	cancel(reason: string): Promise<TWLOpOutcome> {
		return this.run({ tag: "cancel", reason })
	}

	/**
	 * Request and evaluate verification for an item.
	 *
	 * The evaluated predicate is DERIVED INSIDE this seam from the committed
	 * item's authorized condition; there is no caller-supplied contract, so a
	 * host caller cannot attach a verdict about one condition to an item whose
	 * condition is different (V2).
	 *
	 * The request is a kernel transition; the verdict is a real host observation;
	 * only the kernel may promote the item. When the contract cannot be
	 * evaluated the verdict is `unavailable` and the item stays outstanding.
	 *
	 * Both the authorized condition identity and the exact request identity come
	 * from the COMMITTED model, so a receipt can never be retargeted at a
	 * different condition or a different request.
	 */
	async verifyItem(itemId: string): Promise<TWLOpOutcome> {
		const current = this.committed.items.find((item) => item.itemId === itemId)
		if (!current) {
			return {
				kind: "refused",
				violation: `unknown_item:${itemId}`,
				model: this.committed,
				projection: this.projection,
			}
		}
		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W2).
		//
		// THE MODEL-FACING DISPATCH, CONNECTED.
		//
		// An obligation whose COMMITTED policy demands executable verification is
		// routed to the host-owned executable route and NEVER falls through to
		// the artifact observation below. The model supplies only the item id:
		// the manager, the working copy, the authorized check, the binding, the
		// receipt and the settlement all belong to the host, and the kernel
		// decides admissibility from the committed assurance class.
		if (current.assuranceRequirement === TWL_ASSURANCE_EXECUTABLE_VERIFICATION) {
			return this.verifyExecutableItem(itemId)
		}
		const contract = contractForItem(current)
		const attempt = current.receipts.length + 1
		const requested = await this.requestVerification(itemId)
		if (requested.kind === "refused" || requested.kind === "commit_failed") {
			return requested
		}
		// The committed model now carries the exact request identity.
		const bound = this.committed.items.find((item) => item.itemId === itemId)
		if (!bound || bound.pendingRequestRevision === null) {
			return {
				kind: "refused",
				violation: `verification_request_identity_missing:${itemId}`,
				model: this.committed,
				projection: this.projection,
			}
		}
		const verdict = verifyItemContract(itemId, contract, this.verificationDeps, attempt)
		// ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W5).
		//
		// The verdict and its CAUSE were computed here and then discarded: the
		// kernel only receives `verdict`, so the model was told that a request was
		// "committed" and never learned whether the artifact was missing, lacked a
		// required marker, was ambiguous or was outside the host's authority. That
		// made every refusal look the same and pointed the model at the wrong
		// repair — the same false implication the predecessor repaired for the
		// `unreadable` message.
		//
		// This retention is FEEDBACK, not authority: the kernel still decides, and
		// what is remembered is only the observation the host just performed.
		this.lastObservation = {
			itemId,
			verdict: verdict.verdict,
			cause: verdict.cause,
			receiptId: verdict.receiptId,
		}
		return this.consumeVerification(
			itemId,
			verdict.receiptId,
			"host_observation",
			verdict.verdict,
			bound.conditionId,
			bound.pendingRequestRevision,
		)
	}

	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W2/W3) —
	 * THE EXECUTABLE VERIFICATION ROUTE, REACHED FROM THE MODEL-FACING DISPATCH.
	 *
	 *   model requests verification
	 *     -> THIS dispatch (incumbent `verifyItem`)
	 *     -> committed obligation policy (the kernel's assurance class)
	 *     -> HOST-authorized check for THIS obligation
	 *     -> committed request identity (kernel transition)
	 *     -> DEV-02 pre-execution binding
	 *     -> incumbent producer (a real child process)
	 *     -> DEV-02 settlement, which invokes the EXISTING kernel transition
	 *     -> incumbent scheduling releases the dependents
	 *
	 * It fails CLOSED at every missing premise. In particular an absent
	 * authority or an unauthorized check refuses BEFORE a verification request
	 * is opened, so the item never enters an `awaiting_verification` window that
	 * no host observation could ever close.
	 */
	private async verifyExecutableItem(itemId: string): Promise<TWLOpOutcome> {
		const refuse = (violation: string): TWLOpOutcome => ({
			kind: "refused",
			violation,
			model: this.committed,
			projection: this.projection,
		})

		const authority = this.executableVerification
		if (authority === undefined) {
			return refuse(`executable_verification_unavailable:${itemId}`)
		}
		const check = authority.checkFor(itemId)
		if (check === null) {
			return refuse(`executable_check_not_authorized:${itemId}`)
		}

		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1-A1 (A1, W1).
		//
		// AN OUTSTANDING REQUEST IS REUSED, NEVER REOPENED.
		//
		// The kernel makes `request_verification` ineligible for an item that is
		// already `awaiting_verification` (`ItemNotEligible`), and it deliberately
		// KEEPS an `unavailable` request outstanding. A dispatch that always
		// requested afresh therefore turned every refused attempt into a
		// PERMANENT dead end: the item waited for a verdict no host observation
		// could ever deliver, and the model could not repair the implementation it
		// had been told to repair.
		//
		// Reusing the request the kernel already committed is the INCUMBENT
		// request-resolution mechanism. No second request state machine is
		// introduced, the binding still reads `pendingRequestRevision` from
		// committed state, and a receipt can still only answer the exact request
		// the kernel committed.
		if (this.outstandingExecutableRequestRevision(itemId) === null) {
			// The request is a KERNEL transition: the host never fabricates the
			// request identity the binding reads.
			const requested = await this.requestVerification(itemId)
			if (requested.kind === "refused" || requested.kind === "commit_failed") {
				return requested
			}
		}

		const bindingOutcome = bindObligationVerification({
			coordinator: this,
			taskId: this.committed.taskId,
			sessionId: this.committed.sessionId,
			itemId,
			workspaceRoot: authority.workspaceRoot,
			check,
		})
		if (bindingOutcome.kind === "refused") {
			// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1-A1 (A1, W1/W2).
			//
			// NOTHING WAS EXECUTED, SO NOTHING IS RECORDED.
			//
			// The committed request is left OUTSTANDING and the item stays
			// `awaiting_verification`. That is the truth — the obligation has no
			// executed evidence — and it is RECOVERABLE, because the next attempt
			// reuses the same request instead of being refused as ineligible.
			//
			// The predecessor recorded an `executed_check`/`unverified` receipt
			// here, which presented an unavailable verifier as a FAILED EXECUTED
			// PREDICATE and consumed the request on the strength of nothing.
			return this.refuseUnobservedExecutableVerification(itemId, `executable_binding_refused:${bindingOutcome.reason}`)
		}

		let receipt: TWLLocalQualificationReceipt
		try {
			receipt = await runBoundObligationQualification({
				binding: bindingOutcome.binding,
				manager: authority.manager,
				workspaceRoot: authority.workspaceRoot,
			})
		} catch (error) {
			// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1-A1 (A1, W1).
			//
			// A THROWING PRODUCER MUST NOT STRAND THE REQUEST.
			//
			// No invocation identity was obtained, so no executed evidence is
			// recorded and no fabricated receipt id is minted. The committed
			// request stays outstanding and the next attempt reuses it.
			const message = error instanceof Error ? error.message : String(error)
			return this.refuseUnobservedExecutableVerification(itemId, `executable_producer_failed:${message}`)
		}
		if (receipt.outcome !== "pass") {
			// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1-A1 (A1, W2).
			//
			// ONLY A REAL, COMPLETED EXECUTION MAY PRODUCE EXECUTED-CHECK
			// EVIDENCE.
			//
			// An unavailable substrate, an unlaunchable executable, a dirty or
			// unobservable subject, and a subject that moved while the check ran
			// are NOT failed predicates: they carry NO qualification authority, so
			// they record NO receipt at all (and therefore no fabricated
			// invocation identity). The item stays `awaiting_verification` with its
			// request outstanding, which is both truthful and recoverable.
			if (!isExecutedCheckObservation(receipt)) {
				const cause = receipt.refusalReason ?? receipt.outcome
				return this.refuseUnobservedExecutableVerification(itemId, `executable_evidence_unavailable:${cause}`)
			}
			// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W4).
			//
			// A GENUINE EXECUTED FAIL IS RECORDED TRUTHFULLY AND STAYS REPAIRABLE.
			//
			// The incumbent kernel distinguishes `verified` from `unverified`, and
			// `unverified` returns the item to `in_progress` with its request
			// consumed. Refusing before the kernel transition would leave the
			// request open with no observation recorded. This is the SAME
			// transition the artifact route uses for an unmet condition, and it
			// grants NO credit. The receipt id is the REAL invocation identity.
			const requestRevision = bindingOutcome.binding.requestRevision
			const receiptId = `executable-evidence:${receipt.commandJobId}`
			const recorded = await this.consumeVerification(
				itemId,
				receiptId,
				"executed_check",
				"unverified",
				bindingOutcome.binding.conditionId,
				requestRevision,
			)
			this.lastObservation = {
				itemId,
				verdict: "unverified",
				cause: receipt.outcome,
				receiptId,
			}
			return recorded
		}
		const settlement = await settleObligationFromExecutableEvidence({
			coordinator: this,
			binding: bindingOutcome.binding,
			receipt,
			workspaceRoot: authority.workspaceRoot,
		})
		if (settlement.kind === "settled") {
			this.lastObservation = {
				itemId,
				verdict: "verified",
				cause: "executed_check",
				receiptId: settlement.receiptId,
			}
			return settlement.outcome
		}
		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1-A1 (A1, W1).
		//
		// A REFUSED SETTLEMENT CONSUMES NOTHING.
		//
		// The execution happened but may not dispose of this obligation (stale
		// subject, foreign workspace, superseded request, substituted predicate),
		// so no receipt is recorded and no credit is granted. The committed
		// request stays outstanding and the next attempt reuses it: the item is
		// recoverable rather than stranded.
		return this.refuseUnobservedExecutableVerification(
			itemId,
			`executable_verification_refused:${settlement.reason}${settlement.detail === undefined ? "" : `:${settlement.detail}`}`,
		)
	}

	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1-A1 (A1, W1) — THE
	 * REQUEST IDENTITY THIS ITEM IS ALREADY WAITING ON, OR `null`.
	 *
	 * An item that is `awaiting_verification` with a committed request cannot
	 * issue another request (the kernel refuses `ItemNotEligible`), so a dispatch
	 * that always requested afresh stranded every refused attempt. This reads the
	 * kernel's OWN outstanding request so the route can resolve it instead.
	 */
	private outstandingExecutableRequestRevision(itemId: string): number | null {
		const item = this.committed.items.find((candidate) => candidate.itemId === itemId)
		if (item === undefined) return null
		if (item.assuranceRequirement !== TWL_ASSURANCE_EXECUTABLE_VERIFICATION) return null
		if (item.state !== "awaiting_verification") return null
		return typeof item.pendingRequestRevision === "number" ? item.pendingRequestRevision : null
	}

	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1-A1 (A1, W1/W2) —
	 * REFUSE AN ATTEMPT THAT PRODUCED NO QUALIFICATION AUTHORITY.
	 *
	 * It records NO receipt (so nothing can be read as an executed observation),
	 * grants NO credit, and leaves the committed request outstanding so the item
	 * remains recoverable. The cause is retained as FEEDBACK only, exactly like
	 * the incumbent `lastObservation` discipline.
	 */
	private refuseUnobservedExecutableVerification(itemId: string, cause: string): TWLOpOutcome {
		this.lastObservation = { itemId, verdict: "unavailable", cause, receiptId: "" }
		return {
			kind: "refused",
			violation: cause,
			model: this.committed,
			projection: this.projection,
		}
	}

	// -- internals ----------------------------------------------------------

	/**
	 * Propose an evidence-backed MODEL ATTESTATION for a semantic obligation.
	 *
	 * The host supplies the two trusted inputs and nothing else:
	 *
	 *   - the ACTUAL evidence-reference resolution (a reference that does not
	 *     resolve makes the attestation inadmissible, and resolution is validity
	 *     of the reference, NOT semantic correctness);
	 *   - the item's authorized `conditionId`, taken from committed state so the
	 *     attestation cannot be retargeted at a different condition.
	 *
	 * The effective policy and the item's assurance class are read by the KERNEL
	 * from the committed snapshot: the model cannot grant itself either, and a
	 * host-verification requirement can never be attenuated into an attestation.
	 */
	async attestSemanticCompletion(input: {
		readonly itemId: string
		readonly attestationId: string
		readonly account: string
		readonly evidenceRefs: readonly string[]
		readonly limitations?: readonly string[]
	}): Promise<TWLOpOutcome> {
		const current = this.committed.items.find((item) => item.itemId === input.itemId)
		if (!current) {
			return {
				kind: "refused",
				violation: `unknown_item:${input.itemId}`,
				model: this.committed,
				projection: this.projection,
			}
		}
		// ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01-CORRECTION-01 (W2).
		//
		// THE TRUSTED SETTLEMENT BOUNDARY FOR AN ALREADY-COMMITTED MALFORMED
		// RESERVED CONDITION.
		//
		// The admission correction stops NEW proposals of this shape from
		// committing. A snapshot committed BEFORE that correction (dogfood 08)
		// still carries `assuranceRequirement = semantic_attestation` for the
		// malformed condition, because the durable record is conserved verbatim
		// and is never rewritten. Adopting the committed assurance on restore is
		// correct, but it left the obligation SETTLEABLE: the kernel admits an
		// attestation for it, so a model attestation could discharge a
		// host-verification obligation that the host can never decide, and the
		// resulting `attested` child then satisfied the parent's outstanding-child
		// contract, letting a premature parent attestation COMMIT.
		//
		// The commitment stays exactly as committed; what is refused here is a NEW
		// SEMANTIC DISCHARGE of it. Nothing about the durable record is rewritten,
		// nothing is migrated, and the historical disposition is preserved. The
		// safe disposition of such an obligation is the EXISTING authorized
		// withdraw + additive replacement lifecycle.
		if (contractForItem(current).kind === "malformed_machine_condition") {
			return {
				kind: "refused",
				violation: `malformed_machine_condition_not_attestable:${input.itemId}`,
				model: this.committed,
				projection: this.projection,
			}
		}
		// ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01 (W3.2).
		//
		// An item may not be settled on the strength of a DESCENDANT whose
		// committed condition the corrected grammar now refuses. The
		// descendant's historical receipt is preserved exactly as committed;
		// what is refused is a NEW settlement of the ancestor that would rely
		// on a condition the host can no longer decide.
		const invalidDescendants = this.invalidlySettledDescendantsOf(input.itemId)
		if (invalidDescendants.length > 0) {
			return {
				kind: "refused",
				violation: `invalidly_settled_condition_blocks_completion:${invalidDescendants.join(",")}`,
				model: this.committed,
				projection: this.projection,
			}
		}
		const resolved: string[] = []
		const unresolved: string[] = []
		// ACT-CLINEMM-TWL-TAC-01-C4 (R02). The accepted-answer occurrence
		// reference is a NARROW witness — the host accepted a nonempty current
		// answer for this occurrence, nothing about repository facts, artifacts
		// or engineering obligations. It is therefore admissible ONLY for the
		// AUTHORIZED SEMANTIC ANSWER-DELIVERY condition of THIS item. For any
		// other committed condition (machine-checkable, repository fact,
		// engineering, or an item with no authorized condition) it resolves to
		// NOTHING, so a transcript can never discharge a machine, engineering or
		// artifact obligation however the model cites it.
		const answerDeliveryAuthorized = isAuthorizedAnswerDeliveryCondition(current.verificationCondition)
		for (const ref of input.evidenceRefs) {
			let ok = false
			try {
				if (isAnswerOccurrenceEvidenceReference(ref) && !answerDeliveryAuthorized) {
					ok = false
				} else {
					ok = this.verificationDeps.resolveEvidenceRef(ref)
				}
			} catch {
				ok = false
			}
			if (ok) resolved.push(ref)
			else unresolved.push(ref)
		}
		const outcome = await this.run({
			tag: "attest_semantic_completion",
			itemId: input.itemId,
			attestationId: input.attestationId,
			conditionId: current.conditionId,
			requestRevision: current.pendingRequestRevision ?? -1,
			account: input.account,
			evidence: { resolved, unresolved },
			limitations: [...(input.limitations ?? [])],
		})
		// The kernel owns admissibility. When it refuses because a reference did
		// not resolve, the refusal NAMES the references so the model can obtain
		// admissible evidence instead of guessing; no verdict is added here.
		if (outcome.kind === "refused" && unresolved.length > 0) {
			return { ...outcome, unresolvedEvidenceRefs: unresolved }
		}
		return outcome
	}

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.2): is the
	 * INCOMING operation the SAME request as the interrupted one?
	 *
	 * The predecessor compared TAGS only. A tag is the operation KIND, so
	 * two genuinely distinct requests share one, and the comparison could
	 * neither identify the interrupted request nor distinguish it from an
	 * incoming one.
	 *
	 * The comparison is now over the FULL request identity: the tag AND the
	 * canonicalized payload. `expectRevision` is excluded because it is the
	 * revision the caller observed, not part of the request's identity — the
	 * re-drive necessarily runs against a NEW revision.
	 */
	private incomingIsInterruptedOperation(operation: Record<string, unknown>): boolean {
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1): the
		// identity is read from the DEBT, not from the ambiguity latch. The
		// debt is the state that survives a successful reconciliation, so it
		// is the authoritative record of WHICH request was interrupted.
		//
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1.10): a
		// SETTLED operation counts too. When the reconciliation PROVED that
		// the candidate reached the disk, the operation is already committed
		// and must never be replayed — so the re-proposal of that very
		// request must still be RECOGNISED, and answered with the committed
		// state rather than committed a second time.
		const interrupted = this.owedOperation ?? this.settledOperation
		if (interrupted === null) {
			return false
		}
		return interrupted.key === operationIdentityKey(operation)
	}

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.6/W2.7): the
	 * RE-DRIVE of the interrupted operation's OWN owed mutation.
	 *
	 * When the interrupted candidate provably did NOT land, the interrupted
	 * mutation is still OWED. The predecessor let the INCOMING operation
	 * silently take its place, so A's debt was erased by B.
	 *
	 * This re-drives A from A's OWN recorded payload — its legitimate
	 * authority — through the same kernel transition and the same durable
	 * persistence path as any other mutation, and only the LEDGER MUTATION is
	 * re-driven: an external side effect is never re-executed to rebuild a
	 * receipt.
	 *
	 * It returns `null` when A was re-driven successfully (the caller then
	 * proceeds with its own incoming operation), or the outcome that must be
	 * returned to the caller when A could not be re-driven. A's debt is never
	 * silently discarded: when A cannot be re-driven, the incoming operation
	 * is refused rather than allowed to erase it.
	 */
	private async redriveInterruptedOperation(): Promise<TWLOpOutcome | null> {
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1): the
		// re-drive reads the DEBT, which survives the reconciliation. The
		// ambiguity latch may already have been cleared by the recovery that
		// PROVED the outcome — but the owed mutation is what must still be
		// re-driven.
		//
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1.9): the
		// debt is settled ONLY ONCE, by its OWN request.
		//
		// The predecessor re-drove the owed mutation in service of an
		// UNRELATED incoming request, so a debt that had already survived a
		// reconciliation could be silently settled by the next operation —
		// and a distinct request then rode in on its commit. The debt must
		// remain admission-relevant until the request that OWNS it settles
		// it: an exact retry of A discharges A, and nothing else does.
		const interrupted = this.owedOperation
		if (interrupted === null) return null
		const operation = { ...interrupted.arguments, tag: interrupted.tag }
		let step: TWLStepResult
		try {
			step = await this.kernel.apply({ ...operation, expectRevision: this.committed.revision }, this.committed)
		} catch (error) {
			return {
				kind: "commit_failed",
				cause: `the interrupted operation "${interrupted.tag}" could not be re-driven (${error instanceof Error ? error.message : String(error)})`,
				committedModel: this.committed,
				committedRevision: this.committed.revision,
				projection: this.projection,
			}
		}
		if (step.refused !== undefined || step.effect.kind === "refuse_transition") {
			// The kernel refused the re-drive. A's mutation stays owed, and the
			// caller is told so rather than being allowed to erase the debt.
			return {
				kind: "refused",
				violation: `interrupted_operation_not_redriven:${interrupted.tag}:${step.refused ?? (step.effect.kind === "refuse_transition" ? step.effect.violation : "unknown")}`,
				model: this.committed,
				projection: this.projection,
			}
		}
		if (!effectRequiresPersistence(step.effect)) {
			return {
				kind: "not_persisted",
				model: step.model,
				effect: step.effect,
				projection: step.projection,
			}
		}
		const advancesEngineering = interrupted.advancesEngineering
		if (!this.commitCandidate(step, advancesEngineering, { tag: interrupted.tag, arguments: interrupted.arguments })) {
			// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1.11):
			// the re-drive FAILED, so the debt remains owed AND the debt has
			// now survived a FAILED SETTLING ATTEMPT.
			//
			// The predecessor let the NEXT operation settle the debt in
			// service of an UNRELATED request, so the owed mutation was
			// silently discharged by a re-drive the unrelated request merely
			// triggered — and that request then rode in on the commit. The
			// debt must be settled by its OWN request only.
			this.owedSurvivedReconciliation = true
			return {
				kind: "commit_failed",
				cause: `the interrupted operation "${interrupted.tag}" could not be re-driven: persistence acknowledgement did not match the candidate`,
				committedModel: this.committed,
				committedRevision: this.committed.revision,
				projection: this.projection,
			}
		}
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.6): the
		// interrupted mutation is now DISCHARGED — it was re-driven and
		// committed. The episode ends, so the retained identity is cleared and
		// the ledger is no longer carrying an owed request.
		//
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1): the
		// DEBT is cleared here, and only here on this path, because its
		// legitimate disposition has now been established — the owed
		// mutation was committed.
		this.owedOperation = null
		this.ambiguousOperation = null
		return null
	}

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1): the
	 * RE-DRIVE of the interrupted operation when the incoming operation IS
	 * that very request.
	 *
	 * The predecessor handled this case by FALLING THROUGH to the ordinary
	 * path, which re-proposed the incoming operation against the
	 * re-established authoritative state. That committed the mutation — but
	 * it never cleared the retained identity, so the debt outlived its own
	 * discharge and the ledger reported a FALSE OUTSTANDING OPERATION DEBT
	 * forever.
	 *
	 * This path performs the same re-drive explicitly, under the SAME
	 * authority the interrupted operation was originally granted, and clears
	 * the debt once — and only once — the commit is established.
	 *
	 * ACT-CLINEMM-TWL-PR-EXACT-RETRY-CARDINALITY-01 (N3): the predecessor
	 * returned `null` when the re-drive committed, and the caller read that
	 * as "the re-drive succeeded, proceed" — so the caller PROCEEDED with the
	 * ordinary processing of the incoming operation, which IS A again. The
	 * successful exact-retry path therefore applied A TWICE: once through the
	 * re-drive and once through the ordinary fall-through. The kernel
	 * evaluated the operation twice against the same base revision, and the
	 * store attempted two durable writes, for ONE logical request.
	 *
	 * The re-drive IS the application of A. When it commits, A has been
	 * applied ONCE and the request is COMPLETE: the recovered outcome is
	 * returned to the caller, and the processing of the exact retry
	 * TERMINATES there. The fall-through is preserved ONLY for a DISTINCT
	 * incoming operation, which is handled by the other re-drive path.
	 *
	 * The debt is never silently discarded: when the re-drive cannot be
	 * committed, the debt stays owed and the caller is told so.
	 */
	private async redriveExactInterruptedOperation(operation: Record<string, unknown>): Promise<TWLOpOutcome | null> {
		const interrupted = this.owedOperation
		if (interrupted === null) return null
		let step: TWLStepResult
		try {
			step = await this.kernel.apply({ ...operation, expectRevision: this.committed.revision }, this.committed)
		} catch (error) {
			return {
				kind: "commit_failed",
				cause: `the interrupted operation "${interrupted.tag}" could not be re-driven (${error instanceof Error ? error.message : String(error)})`,
				committedModel: this.committed,
				committedRevision: this.committed.revision,
				projection: this.projection,
			}
		}
		if (step.refused !== undefined || step.effect.kind === "refuse_transition") {
			// The kernel refused the re-drive. A's mutation stays owed, and the
			// caller is told so rather than being allowed to erase the debt.
			return {
				kind: "refused",
				violation: `interrupted_operation_not_redriven:${interrupted.tag}:${step.refused ?? (step.effect.kind === "refuse_transition" ? step.effect.violation : "unknown")}`,
				model: this.committed,
				projection: this.projection,
			}
		}
		if (!effectRequiresPersistence(step.effect)) {
			// The transition required no persistence, so nothing was owed to
			// the durable state and nothing was committed: the debt cannot be
			// discharged by a no-op, so it is retained.
			return {
				kind: "not_persisted",
				model: step.model,
				effect: step.effect,
				projection: step.projection,
			}
		}
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W2.8): the
		// ORIGINAL advancement decision is preserved across the recovery —
		// it is never re-inferred from the operation tag alone.
		const advancesEngineering = interrupted.advancesEngineering
		// ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 —
		// FINAL CONSERVATION PROBE (ESSC-01): the settlement state BEFORE
		// this re-drive commit, captured BEFORE the commit replaces it.
		//
		// The predecessor read `this.projection` AFTER `commitCandidate()`
		// had already replaced it with the committed projection, so the
		// supplied before-state was the POST-commit state: the before/after
		// pair was ALWAYS equal and the strict-counter branch could never
		// observe a settlement increase on a re-driven transition — a
		// genuine settlement advance was laundered as non-progress.
		//
		// The ordinary commit path captures the before-state the same way
		// (before `commitCandidate()`); this re-drive path now does too.
		const settlementBefore = this.projection
		if (!this.commitCandidate(step, advancesEngineering, { tag: interrupted.tag, arguments: interrupted.arguments })) {
			return {
				kind: "commit_failed",
				cause: `the interrupted operation "${interrupted.tag}" could not be re-driven: persistence acknowledgement did not match the candidate`,
				committedModel: this.committed,
				committedRevision: this.committed.revision,
				projection: this.projection,
			}
		}
		// The owed mutation is now DISCHARGED: it was re-driven and committed.
		this.owedOperation = null
		this.ambiguousOperation = null
		// ACT-CLINEMM-TWL-PR-EXACT-RETRY-CARDINALITY-01 (N3): the recovered
		// outcome IS the outcome of this request. The re-drive was A's own
		// application, and it has been applied ONCE, so the request is
		// COMPLETE and the caller is given that outcome. Returning `null`
		// here would tell the caller to carry on and process the incoming
		// operation — which IS A — a second time.
		return {
			kind: "committed",
			model: step.model,
			effect: step.effect,
			projection: step.projection,
			// ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 —
			// FINAL CONSERVATION PROBE (ESSC-01): the settlement state BEFORE
			// the re-drive commit. The re-drive is A's own application, so
			// the before state is the state A was formed against.
			settlementBefore,
		}
	}

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.1): the
	 * interrupted operation that is still OWED, if any.
	 *
	 * It is the interrupted request's identity and payload, so a consumer can
	 * tell WHICH mutation was interrupted and re-drive it. It is in-memory
	 * and non-durable: it is feedback about an interrupted attempt, never an
	 * alternative record of committed state.
	 */
	pendingInterruptedOperation(): TWLInterruptedOperationRecord | null {
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1): this
		// reports the DEBT (`owedOperation`), not the ambiguity latch. The
		// debt survives a successful reconciliation — reconciliation proves
		// the persistence outcome, it does not settle the owed mutation — so
		// this is the authoritative answer to "is an interrupted mutation
		// still owed?".
		const owed = this.owedOperation
		if (owed === null) return null
		return { tag: owed.tag, arguments: owed.arguments, key: owed.key }
	}

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.14): publish a
	 * RECOVERY OBSERVATION, exception-isolated and observational only.
	 *
	 * The observer is a SINK: it reports what the host established, and it can
	 * never change the outcome. It is therefore called inside a try/catch: an
	 * observer that throws must not turn an established recovery into a
	 * failure, and it must not abort the recovery the caller is waiting for.
	 *
	 * It is called only AFTER the outcome was established, so it can only
	 * ever describe an outcome that actually happened.
	 */
	private publishRecoveryObservation(observation: TWLRecoveryObservation): void {
		const observer = this.recoveryObserver
		if (!observer) return
		try {
			observer(observation)
		} catch {
			// A failing observer never changes the recovery outcome.
		}
	}

	/**
	 * Apply one operation with the commit ordering.
	 *
	 * The kernel is handed the EXACT committed snapshot, so the candidate is
	 * always evaluated from durable state and the worker can never run ahead of
	 * it. `expectRevision` is the committed revision, so the kernel's own
	 * stale-revision guard is exercised on every call.
	 *
	 * Operations are serialized: a second operation cannot observe a half-applied
	 * first one.
	 */
	private run(
		operation: Record<string, unknown>,
		runtimeOwnedScheduling = false,
		/**
		 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C4).
		 *
		 * An optional PRE-CHECK, evaluated INSIDE the serialized chain against
		 * the EXACT snapshot the kernel transition is applied to. A non-null
		 * result is returned as the operation's outcome and the transition is
		 * NOT performed.
		 *
		 * This is what makes a policy gate SERIALIZED with the transition it
		 * guards: a gate evaluated outside the chain would read a snapshot that
		 * another committed operation may have already superseded.
		 */
		preCheck?: (snapshot: TWLSnapshotJson) => TWLOpOutcome | null,
	): Promise<TWLOpOutcome> {
		const result = this.tail.then(() => this.runExclusive(operation, runtimeOwnedScheduling, preCheck))
		// Keep the chain alive even when the operation rejects.
		this.tail = result.then(
			() => undefined,
			() => undefined,
		)
		return result
	}

	private async runExclusive(
		operation: Record<string, unknown>,
		runtimeOwnedScheduling: boolean,
		preCheck?: (snapshot: TWLSnapshotJson) => TWLOpOutcome | null,
	): Promise<TWLOpOutcome> {
		const previous = this.committed
		if (preCheck !== undefined) {
			const refusal = preCheck(previous)
			if (refusal !== null) return refusal
		}

		if (this.ambiguousCause !== null || this.owedOperation !== null) {
			// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W2): the ambiguity guard
			// is no longer TERMINAL.
			//
			// Before this repair, an ambiguous durable state refused every
			// mutation forever and NOTHING in production ever called
			// `reconcile()`, so a transient storage failure (ENOSPC) stranded
			// an otherwise valid task: the only escape was for the MODEL to
			// repair harness-owned persistence state.
			//
			// The ledger now recovers ITSELF, inside this same serialized
			// chain, before refusing the operation:
			//
			//   - reconciliation is bounded and single-flight;
			//   - the persistence OUTCOME is classified (applied /
			//     not_applied / unresolved);
			//   - a COMMITTED operation is never replayed;
			//   - a NOT-APPLIED ledger mutation may be safely retried, and
			//     only when operation identity and preconditions are
			//     established;
			//   - corrupt, conflicting or unprovable state stays BLOCKED.
			//
			// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.3/W2.4/
			// W2.5/W2.6): RECONCILIATION OF A IS SEPARATE FROM THE PROCESSING
			// OF INCOMING B.
			//
			// The predecessor did both in one step: after proving that A did
			// NOT land, it simply fell through and re-proposed the INCOMING
			// operation. Two things were wrong with that:
			//
			//   - A's owed mutation was SILENTLY DISCARDED. Nothing recorded
			//     that A was still owed, so A was lost;
			//   - when A DID land, the coordinator returned `not_persisted`
			//     for ANY incoming operation, so a genuinely distinct B was
			//     silently CONSUMED — never evaluated, never committed.
			//
			// The recovery below now establishes the outcome of A and reports
			// it; the processing of B then proceeds INDEPENDENTLY against the
			// re-established authoritative state. A is never replayed, and B is
			// never consumed by A.
			const recovered = await this.recoverAmbiguity(operation)
			if (recovered === null) {
				// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1):
				// the durable state is NOT ambiguous — a reconciliation has
				// already re-established it — but an INTERRUPTED-OPERATION
				// DEBT may still be owed. The debt is admission-relevant on
				// its own, so the owed mutation is re-driven here, exactly
				// as it is in the recovery path below.
				if (this.owedOperation !== null) {
					if (this.incomingIsInterruptedOperation(operation)) {
						// ACT-CLINEMM-TWL-PR-EXACT-RETRY-CARDINALITY-01 (N3):
						// the incoming operation IS A. The re-drive IS A's
						// application, so it is TERMINAL: the recovered
						// outcome is returned and the exact retry is not
						// processed a second time. The fall-through below
						// is reachable ONLY for a DISTINCT incoming
						// operation.
						const redriven = await this.redriveExactInterruptedOperation(operation)
						if (redriven !== null) return redriven
					} else {
						const redriven = await this.redriveInterruptedOperation()
						if (redriven !== null) return redriven
					}
					if (this.owedOperation !== null) {
						return {
							kind: "refused",
							violation: `interrupted_operation_still_owed:${this.owedOperation.tag}`,
							model: this.committed,
							projection: this.projection,
						}
					}
					// The debt has been discharged: the incoming operation
					// proceeds against the re-established authoritative state.
				} else {
					return {
						kind: "commit_failed",
						cause: `durable state is ambiguous (${this.ambiguousCause}); reconcile() before mutating`,
						committedModel: previous,
						committedRevision: previous.revision,
						projection: this.projection,
					}
				}
			} else if (recovered.kind === "committed") {
				// Recovery PROVED that the interrupted candidate DID reach the
				// disk and was adopted verbatim as the committed state.
				//
				// The interrupted operation A MUST NOT be replayed: it is
				// already committed. Re-running it would double-apply the
				// transition.
				//
				// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01
				// (W2.5): the incoming operation B is a DISTINCT request and
				// must NOT be consumed by A. If B is the SAME request as A
				// (the exact re-proposal of the interrupted operation), the
				// caller is told the operation is already committed; if B is
				// DISTINCT, B proceeds against the re-established
				// authoritative state below.
				//
				// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1):
				// A's DEBT IS DISCHARGED HERE — its legitimate disposition has
				// been established. A was PROVEN to have reached the disk and
				// to have been adopted verbatim as the committed state, so
				// there is nothing left owed. The debt is cleared here, and
				// nowhere else on this path, so the ledger stops reporting an
				// outstanding operation debt for a mutation that is already
				// committed.
				//
				// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1.10):
				// the IDENTITY IS COMPARED BEFORE THE DEBT IS CLEARED. The
				// incoming request must still be recognised as the very same
				// request A was — otherwise it would fall through and be
				// committed a second time, double-applying the transition A
				// already committed.
				const incomingIsTheInterruptedOperation = this.incomingIsInterruptedOperation(operation)
				this.owedOperation = null
				this.ambiguousOperation = null
				this.owedSurvivedReconciliation = false
				if (incomingIsTheInterruptedOperation) {
					return {
						kind: "not_persisted",
						model: this.committed,
						effect: { kind: "no_effect" },
						projection: this.projection,
					}
				}
				// A DISTINCT incoming operation B: fall through and evaluate B
				// against the re-established authoritative state. It is never
				// silently consumed.
			} else if (recovered.kind === "not_persisted") {
				// Recovery PROVED that the interrupted candidate did NOT reach
				// the disk. The interrupted ledger mutation A is therefore still
				// OWED.
				//
				// ONLY THE LEDGER MUTATION is re-driven here. An external side
				// effect (a command, a file edit) is NEVER repeated merely
				// because its ledger receipt failed to persist: the host does
				// not re-run the world to rebuild a receipt.
				//
				// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.6/
				// W2.7): A's owed mutation is re-driven ONLY through its own
				// legitimate authority — the host's OWN re-drive of A's own
				// recorded payload — and never by silently substituting the
				// incoming operation for it.
				//
				// When the incoming operation IS A (the exact re-proposal of
				// the interrupted request), the ordinary fall-through below
				// re-drives it: the SAME request, against the re-established
				// authoritative state, exactly once.
				//
				// When the incoming operation B is DISTINCT from A, A's owed
				// mutation must NOT be silently discarded. It is re-driven
				// FIRST, through its own payload, and only then is B
				// processed. If A's re-drive cannot be committed, B is refused
				// rather than allowed to erase A's debt.
				//
				// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1):
				// A's DEBT SURVIVES THE RECONCILIATION. The reconciliation
				// PROVED that the candidate did not land; it did not settle
				// the owed mutation. So the debt stays admission-relevant
				// here, and the ordinary fall-through below is reached ONLY
				// once the debt has been legitimately discharged.
				if (!this.incomingIsInterruptedOperation(operation)) {
					// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02
					// (W1.9): the DEBT IS RE-DRIVEN, and the DISTINCT request
					// does not ride in on it.
					//
					// The owed mutation is re-driven through its OWN recorded
					// payload, through its OWN legitimate authority — that is
					// A's mutation, not the incoming request's — so the re-drive
					// DISCHARGES the debt when it commits. That is what makes
					// the debt dischargeable at all: the mutation is owed and
					// it must be re-driven, or it is lost.
					//
					// What the distinct request must NOT do is be COMMITTED on
					// the strength of that re-drive: it must not be admitted as
					// if the owed mutation had been settled by it.
					//
					// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02
					// (W1.11): the debt may be settled ONLY by its OWN request
					// once a settling attempt has FAILED.
					//
					// The re-drive is still ATTEMPTED here: the owed mutation
					// must be re-driven or it is lost, and a re-drive that
					// COMMITS is the legitimate discharge of the debt. What the
					// distinct request must not do is be COMMITTED on the
					// strength of that re-drive — so when the re-drive does
					// not commit, the debt REMAINS and the distinct request is
					// refused rather than allowed to erase it.
					const redriven = await this.redriveInterruptedOperation()
					if (redriven !== null) return redriven
					if (this.owedOperation !== null) {
						// The re-drive did not commit: the debt REMAINS, and a
						// distinct request must not bypass it.
						return {
							kind: "refused",
							violation: `interrupted_operation_still_owed:${this.owedOperation.tag}`,
							model: this.committed,
							projection: this.projection,
						}
					}
					// The re-drive COMMITTED: A's debt has been DISCHARGED —
					// its legitimate disposition has been established.
					//
					// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02
					// (W1.12): the DISTINCT REQUEST IS RE-EVALUATED, not
					// admitted on the strength of A's re-drive.
					//
					// A's commit changed the authoritative state, so the
					// distinct request must be evaluated against the state A's
					// commit actually produced — never against the state it
					// was going to be applied to before that commit. The
					// ordinary fall-through below applies it to the CURRENT
					// committed state, which is exactly A's committed result.
					//
					// There is no longer an owed mutation to bypass: the debt
					// was discharged by A's OWN mutation, through A's OWN
					// authority.
				} else {
					// The incoming operation IS A — the exact re-proposal of
					// the interrupted request. It is re-driven through A's OWN
					// recorded payload, against the re-established
					// authoritative state, exactly once.
					//
					// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02
					// (W1): A's debt is discharged by THAT commit, so it is
					// cleared once the commit is established — never before,
					// and never left standing after it.
					//
					// ACT-CLINEMM-TWL-PR-EXACT-RETRY-CARDINALITY-01 (N3): the
					// re-drive IS A's application. When it commits, the request
					// is COMPLETE: the recovered outcome is returned and the
					// processing of the exact retry TERMINATES here. The
					// fall-through below is reachable ONLY for a DISTINCT
					// incoming operation.
					const redriven = await this.redriveExactInterruptedOperation(operation)
					if (redriven !== null) return redriven
				}
				// Fall through: the operation proceeds against the
				// re-established authoritative state.
			} else {
				// The outcome could not be established (corrupt, conflicting or
				// unprovable durable state): the ledger stays BLOCKED.
				return recovered
			}
		}

		// ACT-CLINEMM-TWL-PR-EXACT-RETRY-CARDINALITY-01 (N5): the incoming
		// operation is evaluated against the CURRENT authoritative state.
		//
		// `previous` is the snapshot captured BEFORE the recovery, so it is
		// STALE whenever the recovery moved the authoritative state — and
		// the recovery DOES move it: A's re-drive commits, carrying the
		// state to a new revision. Evaluating a distinct incoming B
		// against that stale snapshot would apply B to the state it was
		// going to be applied to before A's commit, not to the state A's
		// commit actually produced.
		//
		// The base is therefore read from the coordinator's CURRENT
		// committed state, which is A's committed result whenever the
		// recovery committed.
		const base = this.committed
		let step: TWLStepResult
		try {
			step = await this.kernel.apply({ ...operation, expectRevision: base.revision }, base)
		} catch (error) {
			return {
				kind: "commit_failed",
				cause: error instanceof Error ? error.message : String(error),
				committedModel: base,
				committedRevision: base.revision,
				projection: this.projection,
			}
		}

		if (step.refused !== undefined || step.effect.kind === "refuse_transition") {
			// ACT-CLINEMM-TDP-02: a typed kernel REFUSAL is correlated to this
			// attempt but is NEVER a committed transition. Strictly observational.
			this.observeTimeline((recorder) =>
				recorder.recordNonCommitted({
					eventClass: "refused",
					family: classifyTwlOperationFamily(String(operation.tag)),
					beforeRevision: base.revision,
					afterRevision: base.revision,
				}),
			)
			return {
				kind: "refused",
				violation: step.refused ?? (step.effect.kind === "refuse_transition" ? step.effect.violation : "unknown"),
				model: step.model,
				projection: step.projection,
			}
		}

		if (!effectRequiresPersistence(step.effect)) {
			// ACT-CLINEMM-TDP-02: a no-persistence outcome is NOT a durable
			// transition and proves nothing about an ambiguous write. Observational.
			this.observeTimeline((recorder) =>
				recorder.recordNonCommitted({
					eventClass: "not_persisted",
					family: classifyTwlOperationFamily(String(operation.tag)),
					beforeRevision: base.revision,
					afterRevision: base.revision,
				}),
			)
			return {
				kind: "not_persisted",
				model: step.model,
				effect: step.effect,
				projection: step.projection,
			}
		}

		if (step.model.revision === base.revision) {
			return {
				kind: "commit_failed",
				cause: `kernel predicted persistence without advancing revision ${base.revision}`,
				committedModel: base,
				committedRevision: base.revision,
				projection: this.projection,
			}
		}

		// Round charging is an accounting observation and host-owned continuation
		// of outstanding work is runtime-owned scheduling: neither is a MODEL
		// engineering decision, so neither may advance the token the model forms
		// its proposals against. Every other transition is engineering intent.
		const advancesEngineering = String(operation.tag) !== "record_round" && !runtimeOwnedScheduling
		// ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — FINAL
		// CONSERVATION PROBE (ESSC-01).
		//
		// The SETTLEMENT STATE BEFORE this commit, captured before the commit
		// replaces it. The committed `projection` carries the AFTER state, and
		// the after state alone cannot distinguish a settlement ADVANCEMENT
		// from a durable mutation that settled nothing — a ledger that
		// already held settled obligations reports a nonzero count either way.
		//
		// The coordinator owns the serialized commit chain, so it is the layer
		// that legitimately observes BOTH sides of the transition.
		const settlementBefore = this.projection
		if (
			!this.commitCandidate(step, advancesEngineering, {
				tag: String(operation.tag),
				// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.1):
				// the operation's OWN PAYLOAD is recorded with its identity, so
				// the interrupted mutation is RE-DRIVABLE — not merely
				// recognizable — when reconciliation proves it did not land.
				arguments: operationIdentityArguments(operation),
			})
		) {
			return {
				kind: "commit_failed",
				cause: "persistence acknowledgement did not match the candidate",
				committedModel: previous,
				committedRevision: previous.revision,
				projection: this.projection,
			}
		}

		return {
			kind: "committed",
			model: step.model,
			effect: step.effect,
			projection: step.projection,
			settlementBefore,
		}
	}

	/**
	 * Persist a candidate and bind the acknowledgement to it. Returns false (and
	 * leaves the committed state untouched) on any failure or mismatch.
	 *
	 * A failure marks the durable state AMBIGUOUS: the candidate is not published,
	 * no dependent effect runs, and further mutation is refused until
	 * `reconcile()` re-reads the store.
	 */
	private commitCandidate(
		step: TWLStepResult,
		advancesEngineering: boolean,
		operation?: { readonly tag: string; readonly arguments?: Readonly<Record<string, unknown>> },
	): boolean {
		const candidate = step.model
		const expectedTransitionId =
			step.effect.kind === "persist_snapshot"
				? step.effect.transitionId
				: step.effect.kind === "yield_to_parent" || step.effect.kind === "authorize_parent_completion"
					? candidate.lastTransitionId
					: null
		// Hoisted so the committed transition identity is visible to the
		// observational timeline AFTER the acknowledgement is validated.
		let acknowledgedTransitionId: string | null = null
		try {
			const ack = this.store.write(candidate)
			if (ack.sessionId !== candidate.sessionId || ack.taskId !== candidate.taskId || ack.revision !== candidate.revision) {
				this.markAmbiguous(
					`acknowledgement mismatch at revision ${candidate.revision}`,
					candidate,
					advancesEngineering,
					operation,
				)
				return false
			}
			if (expectedTransitionId !== null && ack.transitionId !== expectedTransitionId) {
				this.markAmbiguous(
					`acknowledgement transition mismatch at revision ${candidate.revision}`,
					candidate,
					advancesEngineering,
					operation,
				)
				return false
			}
			acknowledgedTransitionId = ack.transitionId
		} catch (error) {
			this.markAmbiguous(error instanceof Error ? error.message : String(error), candidate, advancesEngineering, operation)
			return false
		}
		// The initialize transition establishes the ledger's FIRST committed
		// revision. The coordinator is constructed with the already-initialized
		// model, so `this.committed.revision` is the candidate revision (1); the
		// authority's own pre-transition origin is revision 0 (elm-bridge uses
		// previousRevision 0 for initialize). Recording 0 here keeps the observed
		// committed chain contiguous from a genuine origin instead of a 1->1
		// self-loop.
		const previousRevision = operation?.tag === "initialize" ? 0 : this.committed.revision
		// ACT-CLINEMM-RCT-01-C2-C1: the EXACT previous committed endpoint,
		// captured BEFORE `this.committed` is reassigned. It is the only valid
		// "before" for the authority-derived affected-reference extraction.
		const previousCommittedSnapshot = this.committed
		this.committed = candidate
		this.projection = step.projection
		if (advancesEngineering) this.engineeringRevision = candidate.revision
		// ACT-CLINEMM-TDP-02: CERTIFIED ACKNOWLEDGED COMMIT.
		//
		// Recorded ONLY here, AFTER the acknowledgement matched the candidate's
		// identity/revision/transition. The transition identity is the ack's own
		// committed transition id; the before/after revisions are the exact
		// committed publication endpoints. Strictly observational and
		// failure-isolated — a sink error can never invert this `true`.
		//
		// ACT-CLINEMM-RCT-01-C2-C1: the affected identities are DERIVED FROM
		// THOSE TWO COMMITTED ENDPOINTS, inside the observer's failure isolation.
		// Initialize has no real before endpoint (the coordinator already holds
		// the initialized rev-1 model), so its extraction is certified
		// NOT APPLICABLE — never a fabricated known-empty set and never a
		// root-creation delta.
		this.observeTimeline((recorder) => {
			const affected = extractAffectedItemIdentities({
				kind: operation?.tag === "initialize" ? "not_applicable" : "acknowledged",
				before: operation?.tag === "initialize" ? null : previousCommittedSnapshot,
				after: candidate,
			})
			recorder.recordCommitted({
				reconciled: false,
				transitionId: acknowledgedTransitionId,
				beforeRevision: previousRevision,
				afterRevision: candidate.revision,
				family: classifyTwlOperationFamily(operation?.tag),
				affectedStatus: affected.status,
				affectedRefs: affected.identities,
			})
		})
		return true
	}

	/**
	 * Record an ambiguous acknowledgement together with the EXACT candidate that
	 * may or may not have landed, so reconciliation can recognise it.
	 *
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W2): the OUTCOME is recorded
	 * as `unresolved` — conservatively — because at the moment of the failure
	 * the host cannot establish whether the candidate reached the disk. The
	 * reconciliation attempt is what PROVES the outcome afterwards.
	 *
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.1/W2.2): the
	 * interrupted operation's FULL REQUEST IDENTITY is recorded — its tag,
	 * its payload and the canonical key — so that (a) an incoming operation
	 * can be distinguished from the interrupted one, and (b) the owed
	 * mutation can be RE-DRIVEN from its own payload instead of being
	 * silently discarded.
	 */
	private markAmbiguous(
		cause: string,
		candidate: TWLSnapshotJson,
		advancesEngineering: boolean,
		operation?: { readonly tag: string; readonly arguments?: Readonly<Record<string, unknown>> },
	): void {
		this.ambiguousCause = cause
		this.ambiguousCandidate = candidate
		this.ambiguousAdvancesEngineering = advancesEngineering
		// Conservative: the outcome is NOT established at the moment of the
		// failure, whatever the failure looked like. Only reconciliation can
		// establish it, and only by exact identity comparison.
		this.ambiguousOutcome = "unresolved"
		this.ambiguousOperation =
			operation === undefined
				? null
				: {
						tag: operation.tag,
						arguments: operation.arguments ?? {},
						// The key is the canonical identity of the REQUEST (tag +
						// payload), computed EXACTLY as an incoming operation's
						// key is computed by `operationIdentityKey()`, so the two
						// can be compared. Both sides exclude the fields that
						// are not part of the request's identity.
						//
						// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02
						// (W1): the payload is spread at the TOP LEVEL, exactly
						// as an incoming operation is keyed.
						// `operationIdentityKey()` copies every field except
						// `expectRevision` and `tag` into the identity, so
						// passing the payload under an `arguments` KEY would
						// make the interrupted side
						// `{tag, arguments: {arguments: {...}}}` while an
						// incoming operation is `{tag, ...payload}` — the two
						// keys could NEVER be equal, so an incoming operation
						// was never recognised as the interrupted one and the
						// debt was never discharged on that path.
						key: operationIdentityKey({
							tag: operation.tag,
							...(operation.arguments ?? {}),
						}),
						// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02
						// (W2.8): the ORIGINAL advancement decision travels with
						// the interrupted operation, so a replay never re-infers
						// it from the tag alone.
						advancesEngineering,
					}
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1): the
		// interrupted operation is OWED from this moment — its mutation may
		// or may not have landed, so the ledger is carrying an obligation it
		// cannot discharge on its own. The debt is recorded SEPARATELY from
		// the ambiguity latch, because the two have different lifetimes: the
		// latch is cleared by a reconciliation that PROVES the persistence
		// outcome, while the debt is cleared only by a disposition that
		// SETTLES the owed mutation.
		this.owedOperation = this.ambiguousOperation
		// A NEW ambiguity episode starts with a fresh automatic budget.
		this.recoveryAttempts = 0
		// ACT-CLINEMM-TDP-02: an UNRESOLVED commit attempt. This is NOT a commit
		// — it is a bounded unresolved observation that a later reconciliation
		// may prove applied (as ONE commit) or not applied (as zero). The
		// before/after endpoint is the candidate's predicted revision; the
		// unresolved status is what keeps it from counting as committed.
		this.observeTimeline((recorder) =>
			recorder.recordNonCommitted({
				eventClass: "commit_unresolved",
				family: classifyTwlOperationFamily(operation?.tag),
				// R02: the published cut is the committed endpoint; the candidate
				// revision is SEPARATELY typed and never a committed endpoint.
				beforeRevision: this.committed.revision,
				afterRevision: this.committed.revision,
				candidateRevision: candidate.revision,
			}),
		)
	}

	private clearAmbiguous(): void {
		this.ambiguousCause = null
		this.ambiguousCandidate = null
		this.ambiguousAdvancesEngineering = false
		this.ambiguousOutcome = "unresolved"
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.1): the
		// interrupted operation's IDENTITY SURVIVES the reconciliation.
		//
		// The predecessor cleared it here, because the identity was only ever
		// consulted while the latch was still set — and the latch is cleared
		// BY the reconciliation that proves the outcome. So by the time the
		// outcome was known, the identity of the interrupted operation was
		// gone, and an incoming operation could not be compared against it.
		//
		// The identity is now RETAINED for the episode: it is the record of
		// WHICH request was interrupted, and it is what lets the owed
		// mutation be re-driven (or an incoming operation be recognized as
		// the very same request) once the outcome has been established.
		//
		// It is cleared when the episode ENDS — when the interrupted request
		// has been discharged (re-driven and committed) or when a NEW
		// ambiguity episode begins, which replaces it.
		//
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1): this
		// clears the AMBIGUITY LATCH only. It deliberately does NOT clear the
		// INTERRUPTED-OPERATION DEBT (`owedOperation`): a reconciliation
		// PROVES the persistence OUTCOME, it never SETTLES the owed
		// mutation. The debt survives here and is cleared only once its
		// legitimate disposition has been established.
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1.13): the
		// SETTLED episode's attempt count is retained, so the status reports
		// the attempts that actually happened rather than the count of an
		// episode that no longer exists.
		this.settledAttempts = this.recoveryAttempts
		this.recoveryAttempts = 0
	}

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W2): attempt to re-establish
	 * the authoritative durable state after an ambiguous write.
	 *
	 * Returns:
	 *   - `not_persisted` — the interrupted mutation provably did NOT reach
	 *     the disk; the caller MAY re-drive the ledger mutation;
	 *   - `committed` — the interrupted mutation DID reach the disk; the
	 *     candidate was adopted and the operation MUST NOT be replayed;
	 *   - `commit_failed` — the outcome could not be established (corrupt,
	 *     conflicting or unreadable durable state); the ledger stays BLOCKED.
	 *
	 * `null` means "no automatic recovery was attempted" (there was nothing
	 * ambiguous), which the caller treats as a refusal.
	 *
	 * The recovery is BOUNDED (a fixed attempt budget with bounded backoff)
	 * and SINGLE-FLIGHT (concurrent requests share one attempt). It runs
	 * INSIDE the coordinator's serialized operation chain, so it is serialized
	 * with ordinary ledger mutations by construction.
	 */
	private async recoverAmbiguity(operation: Record<string, unknown>): Promise<TWLOpOutcome | null> {
		if (this.ambiguousCause === null) return null

		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W4): the evidence about the
		// INTERRUPTED attempt is captured HERE, BEFORE any reconciliation
		// runs.
		//
		// `reconcileExclusive()` calls `clearAmbiguous()`, which nulls the
		// cause and the operation identity. Capturing them afterwards would
		// report "unknown" for the failure cause and lose the interrupted
		// operation's identity.
		const failureCause = this.ambiguousCause
		const interruptedOperation = this.ambiguousOperation?.tag ?? null
		// The classified outcome is captured HERE for the same reason: the
		// reconciliation records the PROVEN outcome and then clears the
		// latch, which resets the classification to "unresolved".
		const classifiedOutcome = this.ambiguousOutcome

		// SINGLE-FLIGHT: share the in-flight attempt rather than starting a
		// second one. This is what prevents N concurrent mutations from
		// producing N reconciliations of the same candidate.
		if (this.recoveryInFlight !== null) {
			return this.recoveryInFlight
		}

		const attempt = (async (): Promise<TWLOpOutcome | null> => {
			// BOUNDED and RATE-LIMITED (W2.9): the automatic budget is finite
			// and each attempt waits a bounded backoff. There is no busy loop
			// and no permanent polling daemon: recovery runs only inside an
			// operation the caller actually asked for.
			while (this.recoveryAttempts < TaskWorkLedgerCoordinator.MAX_RECOVERY_ATTEMPTS) {
				// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W2): an outstanding
				// recovery must not outlive the session. A disposed
				// coordinator starts NO further recovery attempt, so a bounded
				// backoff can never keep a disposed ledger alive.
				if (this.disposed) {
					return {
						kind: "commit_failed",
						cause: `durable state is ambiguous (${this.ambiguousCause}); the ledger was disposed before recovery could complete`,
						committedModel: this.committed,
						committedRevision: this.committed.revision,
						projection: this.projection,
					}
				}
				const backoff = TaskWorkLedgerCoordinator.RECOVERY_BACKOFF_MS[this.recoveryAttempts] ?? 0
				if (backoff > 0) {
					await new Promise((resolve) => setTimeout(resolve, backoff))
				}
				// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.13):
				// DISPOSAL IS CHECKED AGAIN AFTER THE ASYNCHRONOUS BACKOFF.
				//
				// The check above happens BEFORE the backoff, so a coordinator
				// disposed DURING the backoff would still touch the released
				// persistence authority below. The second check closes that
				// window: a disposed ledger never touches its released store
				// again, and never keeps a disposed session alive.
				if (this.disposed) {
					return {
						kind: "commit_failed",
						cause: `durable state is ambiguous (${this.ambiguousCause}); the ledger was disposed during recovery backoff`,
						committedModel: this.committed,
						committedRevision: this.committed.revision,
						projection: this.projection,
					}
				}
				// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1.13): the
				// attempt is counted inside `reconcileExclusive()`, which every
				// reconciliation attempt passes through — so the count is not
				// incremented here as well (that would double-count it).

				const outcome = await this.reconcileExclusive()
				if (outcome.kind === "committed" || outcome.kind === "not_persisted") {
					// Recovery ESTABLISHED the outcome:
					//   - `not_persisted` → the candidate did NOT land, so the
					//     interrupted mutation is still owed and may be
					//     re-driven (ledger mutation only).
					//   - `committed` → the candidate DID land and was adopted
					//     verbatim; the operation MUST NOT be replayed.
					// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W4): report the
					// ESTABLISHED outcome to the existing evidence authority.
					// The observer is a SINK: it cannot change the outcome.
					//
					// The classified outcome is DERIVED from the reconciliation
					// result, not read from the latch: the latch still holds the
					// pre-recovery "unresolved" value at this point, because the
					// outcome is only PROVEN by the reconciliation that just
					// completed.
					const provenOutcome: TWLAmbiguousOutcome = outcome.kind === "committed" ? "applied" : "not_applied"
					// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01
					// (W2.14): the observation is EXCEPTION-ISOLATED and
					// OBSERVATIONAL ONLY. A failing observer must never change
					// the recovery outcome, and it is called AFTER the outcome
					// was established so it can only ever describe it.
					this.publishRecoveryObservation({
						sessionId: this.committed.sessionId,
						taskId: this.committed.taskId,
						outcome: provenOutcome,
						failureCause,
						operation: interruptedOperation,
						committedRevision: this.committed.revision,
						reconciliationResult: outcome.kind === "committed" ? "candidate_adopted" : "candidate_absent",
						operationOutcome:
							outcome.kind === "committed" ? "already_committed_not_replayed" : "not_applied_may_be_redriven",
						// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01
						// (W2.15): the retry disposition is emitted only AFTER
						// the actual retry outcome is established. Here the
						// reconciliation has PROVEN that the candidate did not
						// land, so the owed ledger mutation may be re-driven —
						// but it has NOT been re-driven yet, and the disposition
						// says exactly that.
						retryDisposition:
							outcome.kind === "committed" ? "not_replayed" : "ledger_mutation_owed_replayable_not_yet_redriven",
						attempts: this.recoveryAttempts,
					})
					return outcome
				}
				// The outcome could not be established yet (the storage fault
				// may still be present). The next attempt retries, with
				// bounded backoff.
			}
			// The automatic budget is exhausted.
			//
			// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.8):
			// RECOVERY MUST REMAIN REACHABLE. The predecessor treated the
			// exhausted budget as TERMINAL: `markAmbiguous()` reset the
			// budget only when a NEW ambiguity episode began, so once the
			// budget was spent every later operation re-entered this loop,
			// found the budget already spent and returned `commit_failed`
			// forever. The storage fault could be removed and the ledger
			// could still never recover without recreating the session.
			//
			// The budget is now RE-ARMED here, once the automatic attempts
			// for this episode are spent: the next operation gets a fresh
			// bounded budget, so recovery stays reachable. It remains
			// BOUNDED and RATE-LIMITED — a fresh bounded budget per
			// operation, never an unbounded loop and never a polling daemon.
			this.recoveryAttempts = 0
			return {
				kind: "commit_failed",
				cause: `durable state is ambiguous (${this.ambiguousCause}); automatic recovery exhausted its budget after ${TaskWorkLedgerCoordinator.MAX_RECOVERY_ATTEMPTS} attempt(s); a fresh bounded budget is armed for the next operation`,
				committedModel: this.committed,
				committedRevision: this.committed.revision,
				projection: this.projection,
			}
		})()

		this.recoveryInFlight = attempt
			.then((outcome): TWLOpOutcome => {
				this.recoveryInFlight = null
				// `null` means "no recovery was attempted", which the caller
				// treats as a refusal. It cannot happen here (the ambiguity
				// guard guarantees there IS something to recover), but the
				// outcome type admits it.
				return (
					outcome ?? {
						kind: "commit_failed",
						cause: `durable state is ambiguous (${this.ambiguousCause}); the automatic recovery could not be attempted`,
						committedModel: this.committed,
						committedRevision: this.committed.revision,
						projection: this.projection,
					}
				)
			})
			.catch((error): TWLOpOutcome => {
				this.recoveryInFlight = null
				return {
					kind: "commit_failed",
					cause: `durable state is ambiguous (${this.ambiguousCause}); the automatic recovery failed (${error instanceof Error ? error.message : String(error)})`,
					committedModel: this.committed,
					committedRevision: this.committed.revision,
					projection: this.projection,
				}
			})
		return this.recoveryInFlight
	}

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W4): the RECOVERY OBSERVER.
	 *
	 * It is a SINK, not a decision: it observes the recovery outcome the
	 * coordinator established and reports it to the EXISTING evidence
	 * authorities (the Flight Recorder and the task status presentation). It
	 * never decides anything, and the coordinator's behaviour is identical
	 * whether an observer is attached or not.
	 *
	 * It is `undefined` unless the host attaches one, so an unmodified
	 * deployment produces byte-identical allocation decisions and performs no
	 * recovery work.
	 */
	private recoveryObserver: ((observation: TWLRecoveryObservation) => void) | undefined

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W4): attach the recovery
	 * observer.
	 */
	setRecoveryObserver(observer: ((observation: TWLRecoveryObservation) => void) | undefined): void {
		this.recoveryObserver = observer
	}

	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W4): the CLASSIFIED recovery
	 * status of the current ambiguity episode.
	 *
	 * It is in-memory and non-durable on purpose: while storage is
	 * unavailable the durable state cannot be trusted to carry this, and
	 * claiming it was durably persisted would be a false durability claim.
	 */
	recoveryStatus(): {
		readonly ambiguous: boolean
		readonly cause: string | null
		readonly outcome: TWLAmbiguousOutcome
		readonly attempts: number
		readonly budgetExhausted: boolean
		readonly operation: string | null
		/**
		 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.17): is an
		 * interrupted mutation still OWED?
		 *
		 * While the durable state is ambiguous, the host CANNOT claim that
		 * no work was lost: the interrupted candidate may or may not have
		 * reached the disk, and until reconciliation proves one of the two
		 * the ledger is carrying an obligation it cannot discharge on its
		 * own. A consumer therefore reads this flag instead of inferring
		 * conservation from the absence of an error.
		 *
		 * It is `true` while an interrupted mutation is still owed, and
		 * `false` once the interrupted mutation has been discharged (or
		 * proven not to have been owed in the first place).
		 */
		readonly operationOwed: boolean
	} {
		return {
			ambiguous: this.ambiguousCause !== null,
			cause: this.ambiguousCause,
			outcome: this.ambiguousOutcome,
			// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1.13):
			// the attempt count reports the attempts that ACTUALLY HAPPENED.
			// While the episode is live it is the live count; once the episode
			// has been settled it is the settled episode's own count, because
			// the live counter is reset with the latch.
			attempts: this.ambiguousCause !== null ? this.recoveryAttempts : this.settledAttempts,
			budgetExhausted:
				this.ambiguousCause !== null && this.recoveryAttempts >= TaskWorkLedgerCoordinator.MAX_RECOVERY_ATTEMPTS,
			operation: this.owedOperation?.tag ?? null,
			// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1): the
			// owed mutation is exactly the DEBT — it survives a successful
			// reconciliation, because reconciliation proves the persistence
			// OUTCOME and never settles the owed mutation. It is cleared only
			// once its legitimate disposition has been established.
			operationOwed: this.owedOperation !== null,
		}
	}

	/** True while the durable state is ambiguous and further mutation is refused. */
	needsReconciliation(): boolean {
		return this.ambiguousCause !== null
	}

	/**
	 * Re-establish which revision is actually durable, after an ambiguous write.
	 *
	 * The durable snapshot is re-read and re-validated:
	 *
	 *   - equal to the committed revision → nothing landed; the ledger resumes
	 *     from that revision and the ambiguity is cleared;
	 *   - exactly one ahead → the write DID land; the kernel restores it and the
	 *     ledger adopts it as durable state (restoration is distinguished from any
	 *     subsequent recovery transition);
	 *   - anything else is unreconcilable and stays closed.
	 */
	reconcile(): Promise<TWLOpOutcome> {
		const result = this.tail.then(() => this.reconcileExclusive())
		this.tail = result.then(
			() => undefined,
			() => undefined,
		)
		return result
	}

	private async reconcileExclusive(): Promise<TWLOpOutcome> {
		const previous = this.committed
		const fail = (cause: string): TWLOpOutcome => ({
			kind: "commit_failed",
			cause,
			committedModel: previous,
			committedRevision: previous.revision,
			projection: this.projection,
		})

		if (this.ambiguousCause === null) {
			return fail("no reconciliation is pending")
		}

		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1.13): the
		// attempt is COUNTED here, where every reconciliation attempt passes
		// through — the automatic recovery loop AND the explicit `reconcile()`
		// call. The predecessor counted only the automatic loop, so an
		// explicitly requested reconciliation reported zero attempts: the
		// count of an episode that had not been attempted at all.
		this.recoveryAttempts += 1

		let durable: TWLSnapshotJson | null
		try {
			durable = this.store.read(previous.sessionId)
		} catch (error) {
			return fail(`durable ledger unreadable (${error instanceof Error ? error.message : String(error)})`)
		}
		if (durable === null) {
			return fail("durable ledger disappeared during reconciliation")
		}
		if (!snapshotValid(durable)) {
			return fail("durable ledger snapshot does not satisfy the snapshot invariants")
		}
		if (durable.revision === previous.revision) {
			// Revision equality is NOT enough: the durable state must be the EXACT
			// previously committed snapshot. A different snapshot at the same
			// revision is conflicting durable state, and adopting it would silently
			// manufacture a different committed state under one revision.
			if (!sameSnapshot(durable, previous)) {
				return fail(`durable revision ${durable.revision} conflicts with the committed snapshot at that revision`)
			}
			// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W2): the outcome is
			// PROVEN here — the exact previously committed snapshot is durable,
			// so the interrupted candidate provably did NOT land.
			this.ambiguousOutcome = "not_applied"
			// ACT-CLINEMM-TDP-02: reconciliation proved NON-APPLICATION. This is
			// NOT a commit and never creates one; a later independently
			// acknowledged re-drive may. Strictly observational.
			this.observeTimeline((recorder) =>
				recorder.recordNonCommitted({
					eventClass: "reconciliation_not_applied",
					family: classifyTwlOperationFamily(this.ambiguousOperation?.tag),
					beforeRevision: previous.revision,
					afterRevision: previous.revision,
				}),
			)
			// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1.9):
			// the debt has now SURVIVED a reconciliation. The outcome is
			// proven, but the owed mutation is NOT settled: only the request
			// that OWNS it may settle it.
			if (this.owedOperation !== null) this.owedSurvivedReconciliation = true
			this.clearAmbiguous()
			return {
				kind: "not_persisted",
				model: previous,
				effect: { kind: "no_effect" },
				projection: this.projection,
			}
		}
		if (durable.revision !== previous.revision + 1) {
			return fail(`durable revision ${durable.revision} is not reconcilable from committed revision ${previous.revision}`)
		}
		// Revision arithmetic is NOT identity. The durable state must be the EXACT
		// candidate whose acknowledgement failed; anything else is a conflicting
		// durable write and mutation stays blocked.
		if (this.ambiguousCandidate === null || !sameSnapshot(durable, this.ambiguousCandidate)) {
			return fail(
				`durable revision ${durable.revision} is not the exact attempted candidate; conflicting durable state, mutation remains blocked`,
			)
		}
		const step = await this.kernel.apply({ tag: "restore_snapshot", snapshot: durable }, null)
		if (step.effect.kind === "refuse_transition") {
			return fail(`kernel refused reconciliation restore: ${step.effect.violation}`)
		}
		// ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 (W4.A).
		//
		// ADOPT THE EXACT CANDIDATE.
		//
		// `restore_snapshot` is the LOAD-TIME transition: it clears
		// `activeItemId`, sets `suspended = true` and stamps a new
		// `lastTransitionId`, all WITHOUT advancing the durable revision. Using
		// its model here would mean the committed snapshot differs from the
		// durable candidate at the same revision — silently changing canonical
		// engineering state (who owns the quantum, whether the ledger is
		// suspended, the transition identity) and then writing that divergence
		// under the candidate's revision.
		//
		// Reconciliation is not a load. The durable candidate is the exact state
		// whose acknowledgement was lost, so it is adopted verbatim. The
		// suspension/`activeItemId` cleanup that `restore_snapshot` performs is a
		// NON-AUTHORITATIVE EXECUTION VIEW here (the kernel returns it as the
		// projection); it is not persisted, and any real suspension or
		// interrupted-execution recovery must be its own persisted transition.
		this.committed = durable
		this.projection = step.projection
		// Keep the engineering baseline consistent with what was actually adopted:
		// an accounting-only candidate must not move it.
		if (this.ambiguousAdvancesEngineering) this.engineeringRevision = step.model.revision
		// ACT-CLINEMM-TDP-02: CERTIFIED RECONCILED COMMIT — exactly ONE commit,
		// attributed to the lost-ack candidate's own committed transition id.
		// It is NOT a second commit of a previously acknowledged event (the
		// lost acknowledgement meant no commit was ever published). Recorded
		// AFTER the exact-candidate adoption is proven; failure-isolated.
		// ACT-CLINEMM-RCT-01-C2-C1: the affected identities are derived from the
		// TWO COMMITTED ENDPOINTS — the previous committed snapshot and the
		// DURABLE adopted candidate — NEVER from the restore-normalised
		// `step.model`/projection, which may differ in active owner, suspension
		// or transition identity. Recorded exactly once, after the exact
		// candidate adoption is proven, inside the observer's failure isolation.
		this.observeTimeline((recorder) => {
			const affected = extractAffectedItemIdentities({ kind: "reconciled", before: previous, after: durable })
			recorder.recordCommitted({
				reconciled: true,
				transitionId: durable.lastTransitionId,
				beforeRevision: previous.revision,
				afterRevision: durable.revision,
				family: classifyTwlOperationFamily(this.ambiguousOperation?.tag),
				affectedStatus: affected.status,
				affectedRefs: affected.identities,
			})
		})
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W2): the outcome is PROVEN
		// here — the exact attempted candidate IS durable, so the interrupted
		// operation DID reach the disk and MUST NOT be replayed.
		this.ambiguousOutcome = "applied"
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1): A's
		// DEBT IS DISCHARGED HERE. Its legitimate disposition has been
		// established: A was PROVEN to have reached the disk and to have been
		// adopted verbatim as the committed state, so there is nothing left
		// owed and A must never be replayed. The debt is cleared only after
		// this disposition — never before, and never left standing after it.
		//
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1.10): the
		// SETTLED IDENTITY IS RETAINED, so the caller can still recognise an
		// incoming request as the very request A was. The predecessor kept
		// the retained identity across the reconciliation for exactly this
		// reason: without it, the re-proposal of an ALREADY-COMMITTED
		// operation is not recognised and is committed a second time, which
		// double-applies the transition.
		this.settledOperation = this.ambiguousOperation
		this.owedOperation = null
		this.ambiguousOperation = null
		this.owedSurvivedReconciliation = false
		this.clearAmbiguous()
		return {
			kind: "committed",
			model: step.model,
			effect: { kind: "no_effect" },
			projection: step.projection,
			// ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 —
			// FINAL CONSERVATION PROBE (ESSC-01): the settlement state BEFORE
			// the reconciliation adopted the durable candidate. The
			// reconciliation PROVED that the candidate was already durable,
			// so no new settlement advancement occurred here.
			settlementBefore: this.projection,
		}
	}
}
