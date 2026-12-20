/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 AMENDMENT-01 — the ledger's contract
 * surface: wire shapes, predicted-effect classes, snapshot invariants and the
 * coordinator's error taxonomy.
 *
 * Kept separate from the coordinator itself so the commit engine stays inside the
 * 500-line policy and each module owns one responsibility.
 */

import type { CommandJobManager } from "../command-job-manager"
import type { TWLAllocationShadowContext, HepTwlAllocationShadowObservation as TWLAllocationShadowObservation } from "../hep-twl-allocation-shadow"
import type { TWLEffectJson, TWLProjectionJson, TWLRelativeBindingJson, TWLSnapshotJson, TWLWorkItemJson } from "./elm-bridge"
import type { TWLHostVerificationDeps, TWLInadmissibleCondition, TWLMalformedCondition } from "./host-verification"
import type { TWLAuthorizedLocalCheck } from "./local-working-copy-qualification"
import type { ProgressSensitiveRenewalPolicy } from "./renewal-policy"
import type { TWLSnapshotStore } from "./snapshot-store"

export const TWL_ASSURANCE_HOST_VERIFICATION = "host_verification"
export const TWL_ASSURANCE_SEMANTIC_ATTESTATION = "semantic_attestation"
/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W3) — THE
 * PER-OBLIGATION EXECUTABLE ASSURANCE CLASS.
 *
 * This is the THIRD proposition the obligation lifecycle needs, and it is what
 * made the predecessor's numbers possible (8/8 settled, 0/8 independently
 * verified):
 *
 *   1. the CAPABILITY exists — the DEV-02 binding, producer and settlement are
 *      real production modules;
 *   2. the TASK requires executable qualification —
 *      `TWL_QUALIFICATION_EXECUTABLE_REQUIRED`, a task-level, host-owned
 *      requirement;
 *   3. THIS OBLIGATION requires executable verification — this class.
 *
 * (2) must never imply (3): an executable-capable task would then convert every
 * obligation into something only an executed check can dispose of. (3) must
 * never be weakenable into `semantic_attestation` or into an artifact
 * observation, or the whole point of demanding executed evidence disappears.
 *
 * The KERNEL owns the settlement policy: an item of this class accepts only an
 * `executed_check` receipt, and the attestation path already refuses anything
 * that is not `semantic_attestation`. The host's job is to authenticate the
 * evidence and to supply the authorized check — never to decide admissibility
 * itself.
 */
export const TWL_ASSURANCE_EXECUTABLE_VERIFICATION = "executable_verification"
export const TWL_POLICY_HOST_VERIFICATION_ONLY = "host_verification_only"
export const TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED = "semantic_attestation_authorized"

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
 * (EQI-02): the HOST-OWNED task-level executable-qualification REQUIREMENT.
 *
 * This is a SEPARATE proposition from the completion policy and from every
 * item's assurance requirement:
 *
 *   - the completion policy says WHICH assurance classes may settle an
 *     obligation;
 *   - an item's assurance requirement says how ONE obligation may be disposed
 *     of;
 *   - this says whether the TASK as a whole must be qualified by EXECUTED
 *     BEHAVIOUR, independently of how any individual obligation was settled.
 *
 * The defect it represents is UPSTREAM of verification. A task whose
 * instructions demand executable qualification had NO runtime representation of
 * that demand, so the model could discharge it by choosing a weaker
 * verification condition for its obligations, settle them by attestation, and
 * drive the ledger to its `completed` terminal disposition with no executable
 * qualification ever established.
 *
 * DEFAULT = `none` (LEGACY). ACTIVATION = EXPLICIT. AUTHORITY = HOST-OWNED.
 * TASK-BOUND = YES. MODEL-MUTABLE = NO: no tool operation accepts it, so it
 * can be neither granted nor revoked by a model turn.
 */
export const TWL_QUALIFICATION_NONE = "none"
export const TWL_QUALIFICATION_EXECUTABLE_REQUIRED = "executable_qualification_required"

export type TWLQualificationRequirement = typeof TWL_QUALIFICATION_NONE | typeof TWL_QUALIFICATION_EXECUTABLE_REQUIRED

/**
 * The AUTHORITATIVE qualification status of a task, as projected for the
 * operator.
 *
 *   - `not_required` — the task does not require executable qualification;
 *   - `unproven`     — it does require it, and no applicable trusted
 *                       executable evidence has established it;
 *   - `satisfied`    — applicable trusted executable evidence established it.
 *
 * There is deliberately NO `failed` state: today no trusted executable
 * evidence producer exists, so "failed" could only ever be a fabricated claim.
 */
export const TWL_QUALIFICATION_STATUS_NOT_REQUIRED = "not_required"
export const TWL_QUALIFICATION_STATUS_UNPROVEN = "unproven"
export const TWL_QUALIFICATION_STATUS_SATISFIED = "satisfied"

export type TWLQualificationStatus =
	| typeof TWL_QUALIFICATION_STATUS_NOT_REQUIRED
	| typeof TWL_QUALIFICATION_STATUS_UNPROVEN
	| typeof TWL_QUALIFICATION_STATUS_SATISFIED

/**
 * ACT-CLINEMM-VE-BRQ-04-B / -C1: the verification-criterion vocabulary and the
 * relative-capable schema version.
 *
 * `absolute` is the incumbent meaning. `baseline_relative` is a SEPARATE
 * criterion whose typed result/binding may only live in the relative-capable
 * snapshot schema (v4). A legacy v2/v3 snapshot must never carry relative
 * state; the host validator refuses it, matching the Elm codec.
 */
export const TWL_CRITERION_ABSOLUTE = "absolute"
export const TWL_CRITERION_BASELINE_RELATIVE = "baseline_relative"
/** Relative-capable snapshot schema (v4). v2/v3 stay legacy (absolute only). */
export const TWL_RELATIVE_CAPABLE_SCHEMA_VERSION = 4
/** The relative results that are CREDITABLE (eligible) — PARITY with Elm. */
export const TWL_RELATIVE_ELIGIBLE_RESULTS: readonly string[] = ["pass", "baseline_preserved"]
/** All recognised relative results (eligible + diagnostic-only). */
export const TWL_RELATIVE_RESULTS: readonly string[] = ["pass", "baseline_preserved", "regression", "indeterminate"]
/**
 * ACT-CLINEMM-VE-BRQ-04-B-C2 (W2.B): the only verdict an ELIGIBLE relative
 * receipt may carry — a relative credit is only ever a satisfied result. Parity
 * with the Elm kernel's `criterionGuard` (`payload.verdict /= VerdictVerified`).
 */
export const TWL_VERDICT_VERIFIED = "verified"

/**
 * Schema versions this host can safely adopt (v2 is upgraded deterministically).
 *
 * v2/v3 are the LEGACY (absolute-only) schemas; v4 is the RELATIVE-CAPABLE
 * schema. An older v2/v3-only consumer refuses v4 (unknown version), so no
 * cross-version silent semantic erasure can occur.
 */
export const TWL_SUPPORTED_SCHEMA_VERSIONS: readonly number[] = [2, 3, 4]

export interface TWLItemSpecInput {
	itemId: string
	parentItemId?: string | null
	title: string
	dependencies?: string[]
	verificationCondition?: string | null
	nextAction?: string | null
	/**
	 * How this item's completion may be established. Defaults to
	 * `host_verification`; a `host_verification` obligation can never be
	 * downgraded to a semantic attestation by any later proposal.
	 *
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W3):
	 * `executable_verification` is the THIRD class. It is admissible only under
	 * a task whose host-owned contract requires executable qualification, and
	 * the KERNEL then accepts only an `executed_check` receipt for it.
	 */
	assuranceRequirement?:
		| typeof TWL_ASSURANCE_HOST_VERIFICATION
		| typeof TWL_ASSURANCE_SEMANTIC_ATTESTATION
		| typeof TWL_ASSURANCE_EXECUTABLE_VERIFICATION
}

/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W2) — THE
 * HOST-OWNED EXECUTABLE VERIFICATION AUTHORITY.
 *
 * This is the seam the model can never reach: the HOST decides WHICH incumbent
 * execution facility runs the check, WHICH working copy the check is evaluated
 * in, and WHICH authorized check belongs to a given obligation. The model's only
 * input to verification remains its own `request_verification` operation.
 *
 * `checkFor` returning `null` is a genuine answer — "no check is authorized for
 * this obligation" — and the route then fails closed instead of falling back to
 * artifact observation.
 */
export interface TWLExecutableVerificationAuthority {
	/** The incumbent execution facility (the same one `run_commands` uses). */
	readonly manager: CommandJobManager
	/** The working copy the authorized check is evaluated in. */
	readonly workspaceRoot: string
	/** The HOST's authorized check for ONE obligation, or `null`. */
	checkFor(itemId: string): TWLAuthorizedLocalCheck | null
}

export interface TWLOpenOptions {
	readonly sessionId: string
	readonly taskId: string
	readonly objective: string
	readonly completionCondition: string | null
	readonly roundLimit?: number
	readonly items?: TWLItemSpecInput[]
	/**
	 * The EFFECTIVE completion policy, established by the HOST before model
	 * execution. Never supplied by a model proposal.
	 */
	readonly completionPolicy?: typeof TWL_POLICY_HOST_VERIFICATION_ONLY | typeof TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED
	/** Assurance class of the ROOT obligation (the user's task condition). */
	readonly rootAssurance?: typeof TWL_ASSURANCE_HOST_VERIFICATION | typeof TWL_ASSURANCE_SEMANTIC_ATTESTATION
	/**
	 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	 * (EQI-02): the HOST-OWNED task-level executable-qualification
	 * REQUIREMENT.
	 *
	 * Omitted means `none` (LEGACY): the task does not require executable
	 * qualification and every incumbent behaviour is unchanged. It is
	 * established by the HOST before model execution and is never supplied by
	 * a model proposal, an obligation proposal or an attestation account.
	 */
	readonly qualificationRequirement?: TWLQualificationRequirement
	/** Defaults to `resolveTaskWorkLedgerKernelPath()` when omitted. */
	readonly kernelPath?: string
	/**
	 * ACT-CLINEMM-DEV-02A-C4-C2 (F68) — the TRUSTED CONSUMER CONTEXT for kernel
	 * admission.
	 *
	 * Omitted means the context is derived from a trusted host fact (whether a
	 * production kernel path was pinned at activation), never from a pathname
	 * component. Callers that genuinely know their context (tests, one-shot tooling)
	 * may state it explicitly, and an explicit value always wins.
	 */
	readonly consumer?: "development" | "installed"
	readonly store: TWLSnapshotStore
	readonly verificationDeps?: TWLHostVerificationDeps
	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W2):
	 * the HOST-OWNED executable verification authority.
	 *
	 * Omitted means NO authorized executable route exists. An obligation whose
	 * committed assurance class is `executable_verification` then fails closed:
	 * it can neither be settled by an artifact observation nor by a semantic
	 * attestation, and the model is told exactly why.
	 */
	readonly executableVerification?: TWLExecutableVerificationAuthority
	/**
	 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 (W3): the EFFECTIVE
	 * progress-sensitive renewal policy.
	 *
	 * Omitted means "resolve the experimental default", which is DISABLED.
	 * The policy is a HOST-established experimental parameter, never a model
	 * proposal: the model cannot grant itself renewal budget.
	 */
	readonly renewalPolicy?: ProgressSensitiveRenewalPolicy
	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the DEFAULT-OFF
	 * allocation shadow observer.
	 *
	 * Omitted means NO observer: the ledger performs no shadow work at
	 * all, and its allocation decisions are byte-identical to a build
	 * without this ACT.
	 *
	 * The observer is a SINK. It is called, never awaited, and it cannot
	 * influence an allocation decision.
	 */
	readonly allocationShadowObserver?: (observation: TWLAllocationShadowObservation, context: TWLAllocationShadowContext) => void
}

export type TWLOpOutcome =
	| {
			readonly kind: "committed"
			readonly model: TWLSnapshotJson
			readonly effect: TWLEffectJson
			readonly projection: TWLProjectionJson
			/**
			 * ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — FINAL
			 * CONSERVATION PROBE (ESSC-01).
			 *
			 * The SETTLEMENT COUNTERS of the ledger state BEFORE this
			 * transition was committed.
			 *
			 * The committed `projection` carries the counters AFTER the
			 * commit, which is not enough to decide whether the commit
			 * ADVANCED anything: a ledger that already held settled
			 * obligations reports a nonzero count after a transition that
			 * settled nothing. The before/after PAIR is the discriminating
			 * fact, and the coordinator — which owns the serialized commit
			 * chain — is the layer that legitimately observes both.
			 */
			readonly settlementBefore: TWLProjectionJson
	  }
	| {
			readonly kind: "refused"
			readonly violation: string
			readonly model: TWLSnapshotJson
			readonly projection: TWLProjectionJson
			/**
			 * ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01 (W2).
			 *
			 * The evidence references the HOST could not resolve in this proposal,
			 * present only when the refusal is `attestation_evidence_unresolved`.
			 * It carries no verdict — the kernel still refuses — it only makes the
			 * refusal name WHICH references were unusable and therefore actionable.
			 */
			readonly unresolvedEvidenceRefs?: readonly string[]
			/**
			 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W3).
			 *
			 * Present only when the refusal is
			 * `inadmissible_verification_condition:<ids>`: the machine-checkable
			 * condition(s) whose artifact the effective host verification authority
			 * cannot observe. Nothing was committed — not the item, not its siblings,
			 * not a durable obligation — and the proposed conditions are reported
			 * verbatim so the model can re-propose against an authorized location.
			 */
			readonly inadmissibleConditions?: readonly TWLInadmissibleCondition[]
			/**
			 * ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W2/W3).
			 *
			 * Present only when the refusal is
			 * `malformed_machine_verification_condition:<ids>`: the proposed
			 * condition(s) that OPENED with reserved machine-verification syntax
			 * and did not satisfy the grammar. Nothing was committed — not the
			 * item, not its siblings, no ownership change, no mutation-token
			 * advancement and no durable write — and no receipt is fabricated. The
			 * proposed conditions are reported verbatim, so the model can correct
			 * the SYNTAX instead of downgrading the obligation to prose.
			 */
			readonly malformedConditions?: readonly TWLMalformedCondition[]
	  }
	| {
			readonly kind: "not_persisted"
			readonly model: TWLSnapshotJson
			readonly effect: TWLEffectJson
			readonly projection: TWLProjectionJson
	  }
	| {
			readonly kind: "commit_failed"
			readonly cause: string
			readonly committedModel: TWLSnapshotJson
			readonly committedRevision: number
			readonly projection: TWLProjectionJson
	  }

/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W2): the PERSISTENCE OUTCOME
 * classification of an interrupted ledger mutation.
 *
 * The three states are what make an automatic, safe recovery possible:
 *
 *   - `applied` — the candidate reached the disk. The operation is ALREADY
 *     COMMITTED and MUST NOT be replayed.
 *   - `not_applied` — the candidate provably did NOT reach the disk. The
 *     ledger mutation may be safely re-driven (ledger mutation only — never
 *     an external side effect).
 *   - `unresolved` — the outcome could not be established. The ledger stays
 *     BLOCKED until reconciliation can prove one of the two.
 *
 * A boolean "ambiguous" latch cannot distinguish "retry is safe" from
 * "retry would double-apply", which is why the classification exists.
 */
export type TWLAmbiguousOutcome = "applied" | "not_applied" | "unresolved"

/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.1/W2.2): the
 * IDENTITY of an interrupted ledger mutation.
 *
 * The predecessor recorded only the operation's TAG (`select_item`,
 * `record_round`, ...). A tag is the operation KIND, not the request
 * identity: two genuinely distinct requests share a tag, so a tag can
 * neither identify the interrupted request nor distinguish it from an
 * incoming one. The identity is therefore composed of the parts that
 * actually identify the request:
 *
 *   - `tag`      — the operation kind;
 *   - `arguments`— the operation's own payload, canonicalized, so the
 *                  interrupted request can be RE-DRIVEN and not merely
 *                  recognized;
 *   - `key`      — a stable digest of the two, which is what an incoming
 *                  operation is compared against.
 *
 * `key` is a DIGEST, not a claim of authority: it says "these two requests
 * are the same request", never "this request may be executed".
 */
export interface TWLInterruptedOperation {
	/** The operation kind ("select_item", "consume_verification", ...). */
	readonly tag: string
	/** The operation's payload, canonicalized for exact comparison. */
	readonly arguments: Readonly<Record<string, unknown>>
	/** A stable digest of the tag and the arguments. */
	readonly key: string
	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W2.8): the
	 * ORIGINAL engineering-revision advancement decision.
	 *
	 * The decision is computed ONCE, where the transition is applied: a
	 * round charge is an accounting observation and a runtime-owned
	 * scheduling act is not a model engineering decision, so neither may
	 * move the engineering baseline. It is carried here so that a RECOVERY
	 * replays the interrupted operation under the authority it was
	 * originally granted.
	 *
	 * The predecessor re-inferred it from the operation TAG ALONE
	 * (`tag !== "record_round"`), which cannot express "runtime-owned
	 * scheduling": a runtime-owned act carries the same tag as a model
	 * engineering act, so the replay silently promoted it to a model
	 * decision and advanced the engineering revision.
	 */
	readonly advancesEngineering: boolean
}

/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.2): the
 * CANONICAL identity of an operation, computed the same way for an
 * interrupted operation and for an incoming one.
 *
 * Two requests are the SAME request iff their tag AND their payload agree.
 * Comparing the tag alone is what allowed a distinct operation to be
 * mistaken for the interrupted one — and, worse, allowed a distinct
 * operation to be silently consumed by it.
 */
export function operationIdentityKey(operation: Record<string, unknown>): string {
	// The tag is the operation KIND and it IS part of the request's identity:
	// a `select_item` and a `record_round` are different requests even when
	// their payloads happen to agree. It is therefore carried explicitly,
	// while the payload excludes it (and `expectRevision`) so the two sides
	// of the comparison are computed identically.
	return JSON.stringify({
		tag: operation.tag,
		arguments: canonicalizeForIdentity(operationIdentityArguments(operation)),
	})
}
/**
 * Canonicalize an operation's payload for EXACT comparison.
 *
 * Keys are sorted recursively so that two payloads that differ only in key
 * order are the same payload. Values are otherwise compared structurally.
 */
export function canonicalizeForIdentity(value: unknown): unknown {
	if (Array.isArray(value)) return value.map((entry) => canonicalizeForIdentity(entry))
	if (value !== null && typeof value === "object") {
		const source = value as Record<string, unknown>
		const result: Record<string, unknown> = {}
		for (const key of Object.keys(source).sort()) {
			result[key] = canonicalizeForIdentity(source[key])
		}
		return result
	}
	return value
}

/**
 * The operation's PAYLOAD, without the fields that are not part of the
 * request's identity.
 *
 * `expectRevision` is excluded: it is the revision the caller observed, not
 * something the request asked for, and the re-drive necessarily runs against
 * a NEW revision. The `tag` is excluded too — it is carried separately as
 * the operation's kind.
 */
export function operationIdentityArguments(operation: Record<string, unknown>): Readonly<Record<string, unknown>> {
	const result: Record<string, unknown> = {}
	for (const key of Object.keys(operation)) {
		if (key === "expectRevision" || key === "tag") continue
		result[key] = operation[key]
	}
	return result
}

/**
 * The EXACT interrupted operation's payload and identity.
 *
 * It is in-memory and non-durable on purpose (the same discipline as
 * `lastObservation`): it is feedback about an interrupted attempt, never an
 * alternative record of committed state. It exists so the interrupted
 * mutation is not silently discarded — the owed request survives the
 * reconciliation that proves it did not land.
 */
export interface TWLInterruptedOperationRecord {
	readonly tag: string
	readonly arguments: Readonly<Record<string, unknown>>
	readonly key: string
}

/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W4): the RECOVERY OBSERVATION.
 *
 * It is what the coordinator reports once a recovery outcome has been
 * ESTABLISHED. It carries every field the existing evidence authorities need
 * to establish the recovery, and nothing else:
 *
 *   - `failureCause` — the classified persistence failure;
 *   - `operation` — the identity of the interrupted operation, where known;
 *   - `committedRevision` — the last known authoritative revision;
 *   - `reconciliationResult` — what the reconciliation concluded;
 *   - `operationOutcome` — what happened to the interrupted operation;
 *   - `retryDisposition` — how the interrupted mutation was (or was not)
 *     re-driven.
 *
 * It is FEEDBACK about a recovery the host just performed. It is not
 * engineering state and is never persisted as such.
 */
export interface TWLRecoveryObservation {
	readonly sessionId: string
	readonly taskId: string | undefined
	readonly outcome: TWLAmbiguousOutcome
	readonly failureCause: string
	readonly operation: string | null
	readonly committedRevision: number
	readonly reconciliationResult: string
	readonly operationOutcome: string
	readonly retryDisposition: string
	readonly attempts: number
}

export class TWLIdentityError extends Error {
	constructor(message: string) {
		super(`[twl-coordinator] ${message}`)
		this.name = "TWLIdentityError"
	}
}

/**
 * Raised/detected when an operation is attempted while the durable state is
 * ambiguous.
 *
 * Once a persistence acknowledgement has failed, the host does not know whether
 * the candidate reached the disk. The ledger therefore refuses further mutation
 * until `reconcile()` re-reads the durable snapshot and re-establishes which
 * revision is actually committed.
 */
export class TWLReconciliationRequiredError extends Error {
	constructor(message: string) {
		super(`[twl-coordinator] ${message}`)
		this.name = "TWLReconciliationRequiredError"
	}
}

/** Effects that require the candidate to become durable before anything else. */
export function effectRequiresPersistence(effect: TWLEffectJson): boolean {
	return (
		effect.kind === "persist_snapshot" || effect.kind === "yield_to_parent" || effect.kind === "authorize_parent_completion"
	)
}

export function specToWire(spec: TWLItemSpecInput): Record<string, unknown> {
	return {
		itemId: spec.itemId,
		parentItemId: spec.parentItemId ?? null,
		title: spec.title,
		dependencies: spec.dependencies ?? [],
		verificationCondition: spec.verificationCondition ?? null,
		nextAction: spec.nextAction ?? null,
		assuranceRequirement: spec.assuranceRequirement ?? TWL_ASSURANCE_HOST_VERIFICATION,
	}
}

/**
 * Structural + semantic invariants a durable snapshot must satisfy before it may
 * become the committed ledger.
 *
 * Shape alone is not enough: a structurally decodable snapshot that carries a
 * non-positive revision, a missing root obligation, a dangling parent/dependency
 * reference, an out-of-range quantum, or an active item that is not executable is
 * corrupt and must fail closed rather than be adopted.
 */
/**
 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W1).
 *
 * The allocation-boundary field set of ONE item must be coherent.
 *
 * The set is optional only as a WHOLE. A snapshot written before the counters
 * existed carries none of them; such a snapshot stays adoptable and its
 * allocation history is UNKNOWN, never a fabricated zero. A snapshot that
 * carries only SOME of them is corrupt: the Elm codec decodes an absent
 * counter as a zero, so a partial set would be adopted as committed
 * accounting carrying fabricated zeros.
 *
 * When the set is present, the counters and the pending marker must agree:
 *
 *   - a renewal consumes the expiry that armed the pending marker, so
 *     renewals can never outnumber expirations;
 *   - the pending marker means exactly "an expiration of THIS item has not
 *     been renewed yet", so while it is armed at least one expiration is
 *     still unrenewed, and while it is clear every expiration has been
 *     renewed.
 */
function allocationFieldsCoherent(item: TWLWorkItemJson): boolean {
	const expiryCount = item.expiryCount
	const renewalCount = item.renewalCount
	const renewalPending = item.renewalPending
	const present =
		(expiryCount !== undefined ? 1 : 0) + (renewalCount !== undefined ? 1 : 0) + (renewalPending !== undefined ? 1 : 0)
	// Optional as a whole, never in part.
	if (present !== 0 && present !== 3) return false
	if (present === 0) return true
	// A counter that IS present must be a non-negative integer.
	if (typeof expiryCount !== "number" || !Number.isInteger(expiryCount) || expiryCount < 0) return false
	if (typeof renewalCount !== "number" || !Number.isInteger(renewalCount) || renewalCount < 0) return false
	if (typeof renewalPending !== "boolean") return false
	// COUNTER / PENDING-MARKER RELATIONSHIPS.
	if (renewalCount > expiryCount) return false
	if (renewalPending) return renewalCount < expiryCount
	return renewalCount === expiryCount
}

/** ACT-CLINEMM-VE-BRQ-04-B / -C1: an absent item criterion is legacy `absolute`. */
function itemCriterionOf(item: TWLWorkItemJson): string {
	return item.criterion === undefined ? TWL_CRITERION_ABSOLUTE : item.criterion
}

/** ACT-CLINEMM-VE-BRQ-04-B / -C1: an absent receipt criterion is legacy `absolute`. */
function receiptCriterionOf(receipt: TWLWorkItemJson["receipts"][number]): string {
	return receipt.criterion === undefined ? TWL_CRITERION_ABSOLUTE : receipt.criterion
}

/**
 * ACT-CLINEMM-VE-BRQ-04-B / -C1: structural well-formedness of a relative
 * binding — PARITY with `Domain.relativeBindingWellFormed`. Shape only; the
 * effect-time re-authentication of the binding is BRQ-04-C.
 */
function relativeBindingWellFormed(binding: TWLRelativeBindingJson | null | undefined): boolean {
	if (!binding || typeof binding !== "object") return false
	const nonEmpty = (value: unknown): boolean => typeof value === "string" && value.trim().length > 0
	if (!nonEmpty(binding.taskId)) return false
	if (!nonEmpty(binding.sessionId)) return false
	if (!nonEmpty(binding.itemId)) return false
	if (!nonEmpty(binding.conditionId)) return false
	if (!Number.isInteger(binding.requestRevision) || binding.requestRevision < 1) return false
	if (!nonEmpty(binding.candidateIdentity)) return false
	if (!nonEmpty(binding.baselineIdentity)) return false
	if (!Number.isInteger(binding.comparisonEpoch) || binding.comparisonEpoch < 0) return false
	if (!Number.isInteger(binding.comparisonRevision) || binding.comparisonRevision < 1) return false
	if (!nonEmpty(binding.evaluationOccurrenceId)) return false
	if (!nonEmpty(binding.policyRevision)) return false
	if (!nonEmpty(binding.assuranceClass)) return false
	return true
}

export function snapshotValid(snapshot: TWLSnapshotJson): boolean {
	if (!TWL_SUPPORTED_SCHEMA_VERSIONS.includes(snapshot.schemaVersion)) return false
	if (!Number.isInteger(snapshot.revision) || snapshot.revision < 1) return false
	if (!Array.isArray(snapshot.items) || snapshot.items.length === 0) return false
	if (!snapshot.status || typeof snapshot.status.kind !== "string") return false
	if (!snapshot.quantum || !Number.isInteger(snapshot.quantum.roundsUsed) || snapshot.quantum.roundLimit < 1) return false
	if (snapshot.quantum.roundsUsed < 0 || snapshot.quantum.roundsUsed >= snapshot.quantum.roundLimit) return false
	if (typeof snapshot.suspended !== "boolean") return false

	const itemIds = new Set<string>()
	const receiptIds = new Set<string>()
	const attestationIds = new Set<string>()
	for (const item of snapshot.items) {
		if (!item.itemId || itemIds.has(item.itemId)) return false
		itemIds.add(item.itemId)
		if (typeof item.state !== "string") return false
		if (!Array.isArray(item.evidenceRefs) || !Array.isArray(item.chargedRoundIds)) return false
		if (!Array.isArray(item.receipts)) return false
		// Load-bearing: a verification receipt must belong to the item that holds
		// it, must be bound to that item's AUTHORIZED condition, and must not be
		// replayed under a second identity.
		for (const receipt of item.receipts) {
			if (!receipt.receiptId || receiptIds.has(receipt.receiptId)) return false
			receiptIds.add(receipt.receiptId)
			if (receipt.itemId !== item.itemId) return false
			if (receipt.conditionId !== item.conditionId) return false
			if (!Number.isInteger(receipt.revision) || receipt.revision > snapshot.revision) return false
		}
		if (!Number.isInteger(item.createdRevision) || item.createdRevision < 1) return false
		if (!Number.isInteger(item.updatedRevision) || item.updatedRevision < item.createdRevision) return false
		if (item.updatedRevision > snapshot.revision) return false
		// ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: the allocation-boundary
		// counters are OPTIONAL as a SET, because a durable snapshot written
		// before this ACT does not carry them — such a snapshot stays
		// adoptable, and its allocation history is reported as UNKNOWN rather
		// than as a fabricated zero. But the set is optional only as a WHOLE:
		// the Elm codec decodes an ABSENT counter as a zero, so a snapshot
		// carrying only SOME of the allocation fields would have its missing
		// fields decoded into fabricated zeros and then adopted as committed
		// accounting. A partial set is therefore rejected outright.
		//
		// ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W1).
		if (!allocationFieldsCoherent(item)) return false
	}
	// The model-level allocation coverage flags are OPTIONAL for the same
	// reason, and validated only when present.
	if (snapshot.allocationTracking !== undefined && typeof snapshot.allocationTracking !== "boolean") return false
	if (snapshot.allocationHistoryComplete !== undefined && typeof snapshot.allocationHistoryComplete !== "boolean") {
		return false
	}
	// ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W1).
	// COVERAGE INTEGRITY AT THE ADOPTION BOUNDARY.
	//
	// A tracking-enabled snapshot CLAIMS authoritative allocation accounting,
	// so it must carry the COMPLETE coverage flag set AND the COMPLETE
	// allocation field set on EVERY item. A half-declared coverage is a
	// contradiction the decoder cannot resolve, and a partial field set would
	// be decoded into fabricated zeros by the additive codec.
	if (snapshot.allocationTracking !== undefined && snapshot.allocationHistoryComplete === undefined) return false
	// CONTRADICTORY COVERAGE FLAGS FAIL CLOSED: a history cannot be complete
	// when the ledger does not track allocation boundaries at all.
	if (snapshot.allocationHistoryComplete === true && snapshot.allocationTracking !== true) return false
	if (snapshot.allocationTracking === true) {
		for (const item of snapshot.items) {
			if (item.expiryCount === undefined || item.renewalCount === undefined || item.renewalPending === undefined) {
				return false
			}
		}
	}
	if (snapshot.schemaVersion >= 3) {
		// ASSURANCE SEPARATION (v3). A disposition established by model
		// attestation is a different engineering fact from a host verification,
		// so the durable snapshot must not be able to conflate them:
		//
		//   - every item declares an assurance class;
		//   - an `attested` item must carry an attestation bound to its own
		//     condition, and must be attestation-eligible;
		//   - a host-verification requirement can never be `attested`;
		//   - `attested` requires the authorizing policy to be in force.
		if (snapshot.completionPolicy !== TWL_POLICY_HOST_VERIFICATION_ONLY) {
			if (snapshot.completionPolicy !== TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED) return false
		}
		for (const item of snapshot.items) {
			if (
				item.assuranceRequirement !== TWL_ASSURANCE_HOST_VERIFICATION &&
				item.assuranceRequirement !== TWL_ASSURANCE_SEMANTIC_ATTESTATION &&
				item.assuranceRequirement !== TWL_ASSURANCE_EXECUTABLE_VERIFICATION
			) {
				return false
			}
			if (!Array.isArray(item.attestations)) return false
			for (const attestation of item.attestations) {
				// Identity: present, unique in the attestation namespace (a
				// replayed attestation identity must not be adoptable), and bound
				// to THIS item and THIS item's authorized condition.
				if (typeof attestation.attestationId !== "string" || attestation.attestationId.trim().length === 0) return false
				if (attestationIds.has(attestation.attestationId)) return false
				attestationIds.add(attestation.attestationId)
				if (attestation.itemId !== item.itemId) return false
				if (attestation.conditionId !== item.conditionId) return false
				// Revision ordering: an attestation answers a request that was
				// committed at or before it, and neither may be ahead of the
				// snapshot that carries them.
				if (!Number.isInteger(attestation.revision) || attestation.revision > snapshot.revision) return false
				if (attestation.revision < item.createdRevision) return false
				if (!Number.isInteger(attestation.requestRevision) || attestation.requestRevision < 1) return false
				if (attestation.requestRevision > attestation.revision) return false
				// Non-empty completion account and a valid evidence-reference
				// representation: at least one non-empty reference, each one a
				// non-empty string.
				if (typeof attestation.account !== "string" || attestation.account.trim().length === 0) return false
				if (!Array.isArray(attestation.evidenceRefs) || attestation.evidenceRefs.length === 0) return false
				if (attestation.evidenceRefs.some((ref) => typeof ref !== "string" || ref.trim().length === 0)) return false
				// AMENDMENT-01 (W4): `limitations` is `List String` in the
				// transition contract (Domain.Attestation) and is decoded with
				// `decodeStringList`, so a snapshot carrying anything else cannot
				// have come from that contract. Checking only `Array.isArray` let a
				// durable sidecar smuggle non-string elements into a record the
				// kernel could never round-trip. Empty strings remain legal — the
				// contract is `String`, not a non-empty string.
				if (!Array.isArray(attestation.limitations)) return false
				if (attestation.limitations.some((limitation) => typeof limitation !== "string")) return false
			}
			if (item.state === "attested") {
				if (item.assuranceRequirement !== TWL_ASSURANCE_SEMANTIC_ATTESTATION) return false
				if (snapshot.completionPolicy !== TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED) return false
				if (item.attestations.length === 0) return false
			}
		}
	}
	// ACT-CLINEMM-VE-BRQ-04-B / -C1: CRITERION / RELATIVE-STATE REPRESENTATION
	// CONSERVATION AT THE ADOPTION BOUNDARY.
	//
	// A legacy (v2/v3) snapshot MUST NOT carry baseline-relative state: that is
	// exactly the shape an older v3 reader accepts while silently dropping the
	// relative criterion/result/binding, erasing the distinction. Conversely,
	// the relative-capable schema (v4) requires each receipt's
	// criterion/result/binding to be mutually consistent — the same rule the
	// Elm codec's `validateReceipt` enforces.
	if (snapshot.schemaVersion < TWL_RELATIVE_CAPABLE_SCHEMA_VERSION) {
		for (const item of snapshot.items) {
			if (itemCriterionOf(item) !== TWL_CRITERION_ABSOLUTE) return false
			for (const receipt of item.receipts) {
				if (receiptCriterionOf(receipt) !== TWL_CRITERION_ABSOLUTE) return false
				if (receipt.relativeResult != null || receipt.relativeBinding != null) return false
			}
		}
	} else {
		for (const item of snapshot.items) {
			const itemCriterion = itemCriterionOf(item)
			if (itemCriterion !== TWL_CRITERION_ABSOLUTE && itemCriterion !== TWL_CRITERION_BASELINE_RELATIVE) return false
			for (const receipt of item.receipts) {
				const receiptCriterion = receiptCriterionOf(receipt)
				if (receiptCriterion !== TWL_CRITERION_ABSOLUTE && receiptCriterion !== TWL_CRITERION_BASELINE_RELATIVE) {
					return false
				}
				// ACT-CLINEMM-VE-BRQ-04-B-C2 (W2.B): CRITERION AGREEMENT. A receipt
				// must answer the SAME criterion as the item that holds it — a
				// relative receipt may not live on an absolute item, nor an absolute
				// receipt on a relative item. This is the decode-time mirror of the
				// kernel's `VerificationCriterionMismatch` cross-kind refusal.
				if (receiptCriterion !== itemCriterion) return false
				if (receiptCriterion === TWL_CRITERION_ABSOLUTE) {
					// An absolute receipt must carry NO relative result/binding.
					if (receipt.relativeResult != null || receipt.relativeBinding != null) return false
				} else {
					// A baseline-relative receipt must carry an ELIGIBLE result, a
					// VERIFIED verdict (a relative credit is only ever a satisfied
					// result) and a well-formed binding consistent with its
					// item/receipt identity and exact historical occurrence identity.
					if (receipt.verdict !== TWL_VERDICT_VERIFIED) return false
					if (typeof receipt.relativeResult !== "string") return false
					if (!TWL_RELATIVE_ELIGIBLE_RESULTS.includes(receipt.relativeResult)) return false
					if (!relativeBindingWellFormed(receipt.relativeBinding)) return false
					const binding = receipt.relativeBinding as TWLRelativeBindingJson
					if (binding.itemId !== item.itemId) return false
					if (binding.conditionId !== item.conditionId) return false
					if (binding.conditionId !== receipt.conditionId) return false
				}
			}
		}
	}
	if (!itemIds.has("root")) return false
	for (const item of snapshot.items) {
		if (item.parentItemId !== null && !itemIds.has(item.parentItemId)) return false
		for (const dependency of item.dependencies) {
			if (!itemIds.has(dependency)) return false
		}
		for (const child of item.childItemIds) {
			const resolved = snapshot.items.find((candidate) => candidate.itemId === child)
			if (!resolved || resolved.parentItemId !== item.itemId) return false
		}
	}
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	// (EQI-02): THE DURABLE QUALIFICATION-AUTHORITY INVARIANT.
	//
	// ABSENT means LEGACY: a snapshot written before this ACT carries no
	// qualification authority and keeps its original behaviour.
	//
	// PRESENT means the authority is HOST-OWNED and task-bound, so it must be
	// a RECOGNISED value. An unrecognised value is corrupt and is refused:
	// a corrupted or incompatible qualification-bearing session must never be
	// mistaken for a historical legacy session, and it must never silently
	// fall back to legacy.
	//
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	// -CORRECTION-01 (W1): THE QUALIFICATION COVERAGE MARKER.
	//
	// The authority field alone cannot distinguish a GENUINE HISTORICAL snapshot
	// (written before this ACT, so it never carried the field) from a NEW
	// snapshot whose authority field was REMOVED. `schemaVersion` cannot help
	// either: it was already 3 before this ACT, so both cases are v3.
	//
	// The marker is the trusted discriminator, on the incumbent allocation
	// COVERAGE-FLAG pattern:
	//
	//   - marker ABSENT  -> a snapshot that predates this ACT. The authority
	//     field is absent too, and the session stays LEGACY. If such a
	//     snapshot DOES carry an authority field, that value is still
	//     validated, so a corrupted value never slips through on the
	//     historical path either.
	//
	//   - marker PRESENT -> the snapshot belongs to the qualification-aware
	//     schema, so its authority field MUST be present and recognised. A
	//     missing authority field is a CORRUPTED qualification-bearing session
	//     and is refused, never downgraded to legacy.
	//
	//   - marker MALFORMED (present but not a boolean) -> corrupt state, and
	//     corrupt state fails closed.
	//
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	// -CORRECTION-01 (W1): THE MARKER MEANS "THIS SNAPSHOT CARRIES
	// QUALIFICATION AUTHORITY".
	//
	// A snapshot with the marker ABSENT that nevertheless carries an authority
	// field is a TRANSITIONAL snapshot: it was written by EQI-02 BEFORE the
	// coverage marker existed, so it carries a REAL, recognised authority that
	// simply predates the marker. It is NOT legacy, and the marker-less
	// authority field is VALIDATED exactly as the marked case is — an
	// unrecognised value still fails closed.
	//
	// This is what keeps the transitional EQI-02 snapshot adoptable across
	// consecutive restorations with its authority intact: the encoder re-emits
	// the authority field for a snapshot that carries coverage, so the next
	// restoration resolves it again.
	const qualification = snapshot.qualificationRequirement
	const qualificationCoverage = snapshot.qualificationCoverage
	if (qualificationCoverage !== undefined && typeof qualificationCoverage !== "boolean") return false
	if (qualificationCoverage === true) {
		// The snapshot claims qualification coverage, so the authority field
		// MUST be present and recognised.
		if (qualification === undefined) return false
		if (qualification !== TWL_QUALIFICATION_NONE && qualification !== TWL_QUALIFICATION_EXECUTABLE_REQUIRED) return false
	} else if (qualificationCoverage === false) {
		// The snapshot declares NO qualification coverage AT ALL.
		//
		// The authority field may still be PRESENT, because the authority is a
		// definite value of the model and the encoder emits it
		// unconditionally: the host-facing model projection IS the authority
		// record. What the marker declares is that the snapshot carries NO
		// qualification coverage, so the authority MUST then be the LEGACY
		// DEFAULT (`none`) — a REQUIREMENT alongside the marker is a genuine
		// contradiction, and a contradiction fails closed.
		//
		// This is what keeps the ROUND TRIP stable: an accepted historical
		// snapshot is persisted back with `qualificationRequirement = "none"`
		// alongside `qualificationCoverage = false`, and that persisted
		// snapshot is then adopted again, instead of being refused.
		if (qualification !== undefined && qualification !== TWL_QUALIFICATION_NONE) return false
	} else if (qualification !== undefined) {
		// A TRANSITIONAL snapshot (no marker) that nevertheless carries an
		// authority field: the value is validated.
		if (qualification !== TWL_QUALIFICATION_NONE && qualification !== TWL_QUALIFICATION_EXECUTABLE_REQUIRED) return false
	}
	if (snapshot.activeItemId !== null) {
		const active = snapshot.items.find((item) => item.itemId === snapshot.activeItemId)
		if (!active) return false
		if (active.state !== "in_progress" && active.state !== "pending") return false
		// Execution ownership: an outstanding verification request must be attached
		// to the item that actually owns the quantum.
		if (active.pendingRequestRevision !== null) return false
	}
	return true
}
