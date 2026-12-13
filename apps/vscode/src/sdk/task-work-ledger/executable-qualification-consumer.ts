/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W3) —
 * THE CONDITION-BOUND EVIDENCE CONSUMER.
 *
 * WHAT IT IS
 * ----------
 * The single place where a trusted executable observation is checked for
 * APPLICABILITY and, only then, handed to the Elm kernel's qualification
 * transition.
 *
 * WHY APPLICABILITY IS CHECKED HERE
 * ---------------------------------
 * Producer authenticity and predicate relevance are SEPARATE requirements. The
 * producer establishes that a real execution happened; this module establishes
 * that the execution was of the AUTHORIZED predicate, against the AUTHORIZED
 * definition, for the AUTHORIZED task and session, against the SUBJECT that is
 * actually being qualified, and that it is still FRESH.
 *
 * Every check below can only REMOVE authority. There is no path through this
 * module by which a missing, stale, foreign, substituted or fabricated
 * observation grants credit.
 *
 * THE MODEL CANNOT REACH THIS
 * ---------------------------
 * Nothing here is exposed through the model-facing ledger tool. The model may
 * reference evidence, but it cannot mint it: the producer identity is a host
 * constant and the observed execution comes from the incumbent
 * `CommandJobManager`.
 */

import { Logger } from "@/shared/services/Logger"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "./contracts"
import type { TaskWorkLedgerCoordinator } from "./coordinator"
import {
	computeSubjectIdentity,
	digestFileBytes,
	resolveExecutableQualificationEvaluationRoot,
	TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
	TWL_EXECUTABLE_PREDICATE_HARNESS_PATH,
	TWL_EXECUTABLE_PREDICATE_ID,
	TWL_TRUSTED_EXPECTATIONS,
} from "./executable-qualification-predicate"
import {
	hasTrustedProducerCapability,
	readExecutableQualificationObservationAuthority,
	TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY,
	type TWLAuthorizedExecutablePredicate,
	type TWLExecutableQualificationEvidence,
} from "./executable-qualification-producer"

/**
 * Join a workspace root with a repository-relative path.
 *
 * It mirrors the predicate module's own joining rule, so the consumer reads
 * exactly the file the invocation read.
 */
function joinPath(root: string, relative: string): string {
	const normalizedRoot = root.replace(/\/+$/, "")
	return `${normalizedRoot}/${relative}`
}

/** Why an observation was refused. */
export type TWLQualificationRefusalReason =
	| "task_mismatch"
	| "session_mismatch"
	| "predicate_mismatch"
	| "definition_mismatch"
	| "producer_mismatch"
	| "producer_unverified"
	| "invocation_missing"
	| "subject_mismatch"
	| "subject_unreadable"
	| "oracle_not_authorized"
	| "harness_not_authorized"
	| "outcome_not_pass"
	| "not_required"
	| "kernel_refused"

/** The outcome of consuming one observation. */
export type TWLQualificationConsumption =
	| { readonly accepted: true; readonly qualificationStatus: string }
	| { readonly accepted: false; readonly reason: TWLQualificationRefusalReason; readonly detail?: string }

/**
 * The inputs the consumer needs.
 */
export interface TWLQualificationConsumerInput {
	/** The coordinator that owns the committed kernel model. */
	readonly coordinator: TaskWorkLedgerCoordinator
	/** The observation to consume. */
	readonly evidence: TWLExecutableQualificationEvidence
	/** The authorized predicate for this task. */
	readonly predicate: TWLAuthorizedExecutablePredicate
	/** The task the qualification belongs to. */
	readonly taskId: string
	/** The session that owns the execution. */
	readonly sessionId: string
	/** The workspace root the subject is evaluated in. */
	readonly workspaceRoot: string
}

/**
 * Consume one condition-bound observation.
 *
 * The order of the checks is load-bearing: the IDENTITY checks come first
 * (they reject a foreign or substituted observation), then FRESHNESS (the
 * subject must still be the one under evaluation), and only then the OUTCOME.
 */
export async function consumeExecutableQualificationEvidence(
	input: TWLQualificationConsumerInput,
): Promise<TWLQualificationConsumption> {
	// THE REQUIREMENT MUST BE IN FORCE. A LEGACY task's qualification status is
	// `not_required` and an observation must never change that.
	const model = input.coordinator.model() as unknown as Record<string, unknown>
	if (model.qualificationRequirement !== TWL_QUALIFICATION_EXECUTABLE_REQUIRED) {
		return { accepted: false, reason: "not_required" }
	}

	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
	// TERMINAL CONTAINMENT AMENDMENT): THE PRODUCER'S OWN RECORD IS THE
	// AUTHORITATIVE METADATA.
	//
	// The observation object is caller-visible in-process, so reading its fields
	// here would decide on whatever the caller currently holds — not on what the
	// producer observed. `authority` is derived from the producer's frozen
	// record, keyed by this observation object, and it is what every decision
	// below uses.
	//
	// When the object carries no record it was not produced by the trusted
	// producer at all; the specific-checks below then read the object's own
	// fields only so that the refusal names the MOST SPECIFIC applicable reason,
	// and the authenticity check refuses it before any credit is granted.
	const authority = readExecutableQualificationObservationAuthority(input.evidence)
	const observed = authority ?? input.evidence

	// IDENTITY: the observation must belong to THIS task and session.
	if (observed.taskId !== input.taskId) {
		return { accepted: false, reason: "task_mismatch", detail: observed.taskId }
	}
	if (observed.sessionId !== input.sessionId) {
		return { accepted: false, reason: "session_mismatch", detail: observed.sessionId }
	}

	// PREDICATE IDENTITY: the observation must be of the AUTHORIZED predicate.
	if (observed.predicateId !== input.predicate.predicateId) {
		return { accepted: false, reason: "predicate_mismatch", detail: observed.predicateId }
	}
	if (observed.predicateId !== TWL_EXECUTABLE_PREDICATE_ID) {
		return { accepted: false, reason: "predicate_mismatch", detail: observed.predicateId }
	}

	// DEFINITION IDENTITY: the predicate's IMMUTABLE definition must match, so
	// evidence for a different (or altered) definition is inapplicable.
	if (observed.predicateDefinitionDigest !== input.predicate.definitionDigest) {
		return { accepted: false, reason: "definition_mismatch" }
	}
	if (observed.predicateDefinitionDigest !== TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST) {
		return { accepted: false, reason: "definition_mismatch" }
	}

	// PRODUCER AUTHENTICITY: only the trusted host producer's observations are
	// admissible. A receipt-shaped object carries no producer authority.
	if (observed.producerIdentity !== TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY) {
		return { accepted: false, reason: "producer_mismatch", detail: observed.producerIdentity }
	}

	// INVOCATION IDENTITY: an observation with no observed invocation is not a
	// result of anything.
	if (typeof observed.invocationId !== "string" || observed.invocationId.length === 0) {
		return { accepted: false, reason: "invocation_missing" }
	}

	// THE AUTHORIZED EXPECTATIONS: the observation must have been produced
	// against the oracle and the harness the HOST trusts.
	//
	// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
	// W2): OBSERVATION IDENTITY IS NOT AUTHORIZATION.
	//
	// The predecessor compared the observation's oracle digest against the
	// digest of whatever the WORKSPACE currently carried. A model that
	// rewrote the oracle therefore produced an observation that was fresh and
	// applicable with respect to its OWN substituted expectation.
	//
	// The authority is the PREDICATE DEFINITION, which binds the authorized
	// oracle and harness bytes together with the resolved runner, so evidence
	// produced against a DIFFERENT oracle is evidence for a DIFFERENT
	// predicate and is refused by the `definition_mismatch` check above.
	//
	// What remains here is the live-bytes freshness check below, which catches
	// an expectation mutated AFTER the invocation.
	if (TWL_TRUSTED_EXPECTATIONS === undefined) {
		return { accepted: false, reason: "oracle_not_authorized" }
	}
	if (observed.harnessDigest.length === 0) {
		return { accepted: false, reason: "harness_not_authorized" }
	}

	// FRESHNESS / SUBJECT APPLICABILITY: the subject the observation applies to
	// must be the subject that IS under evaluation NOW. The host recomputes the
	// subject identity from the actual bytes, so a mutation after the pass
	// invalidates the evidence.
	//
	// The root is resolved through the SAME resolution the producer used, so
	// the freshness check observes exactly the bytes the invocation read.
	const evaluationRoot = resolveExecutableQualificationEvaluationRoot(input.workspaceRoot)
	if (evaluationRoot === undefined) {
		// No applicable subject: there is nothing the observation could apply
		// to, so it cannot establish qualification.
		return { accepted: false, reason: "subject_unreadable" }
	}
	const currentSubject = computeSubjectIdentity(evaluationRoot)
	if (currentSubject === null) {
		return { accepted: false, reason: "subject_unreadable" }
	}
	if (currentSubject.subjectDigest !== observed.subjectIdentity.subjectDigest) {
		return { accepted: false, reason: "subject_mismatch" }
	}

	// THE LIVE EXPECTATIONS MUST STILL BE THE AUTHORIZED ONES.
	//
	// Comparing the observation's RECORDED digest against the trusted digest
	// is necessary but NOT sufficient: the observation's digest is a snapshot
	// of what the invocation read, so an oracle mutated AFTER the invocation
	// still leaves the observation's recorded digest equal to the authorized
	// one. The LIVE bytes must be checked too.
	if (currentSubject.oracleDigest !== observed.subjectIdentity.oracleDigest) {
		return { accepted: false, reason: "subject_mismatch" }
	}
	const liveHarnessDigest = digestFileBytes(joinPath(evaluationRoot, TWL_EXECUTABLE_PREDICATE_HARNESS_PATH))
	if (liveHarnessDigest === null) {
		return { accepted: false, reason: "harness_not_authorized" }
	}
	if (liveHarnessDigest !== observed.harnessDigest) {
		return { accepted: false, reason: "harness_not_authorized" }
	}

	// THE PRODUCER'S AUTHENTICITY, EVALUATED LAST.
	//
	// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
	// W3): PRODUCER IDENTITY IS NOT PRODUCER AUTHENTICITY.
	//
	// The producer-identity check above is a CORRELATION predicate: the
	// observation names the right producer. It is not an AUTHENTICITY
	// predicate, because a receipt-shaped object can carry that string and
	// claim to have observed a real execution.
	//
	// The AUTHENTICITY predicate is the producer's IN-PROCESS CAPABILITY: the
	// trusted producer mints an opaque capability for each observation it
	// creates, and the consumer verifies that THIS observation object carries
	// one. It is a fact about object identity, not about the object's
	// contents, so it cannot be forged by constructing a look-alike object,
	// and it is not serialized, so a restored or fabricated observation cannot
	// carry one either.
	//
	// It is evaluated LAST, after every more specific applicability check, so
	// a refusal always names the MOST SPECIFIC reason.
	if (authority === undefined || !hasTrustedProducerCapability(input.evidence)) {
		return { accepted: false, reason: "producer_unverified" }
	}

	// OUTCOME: only an actual PASSING observation can establish the
	// qualification. A failing or unavailable observation grants nothing.
	if (observed.outcome !== "pass") {
		return { accepted: false, reason: "outcome_not_pass", detail: observed.outcome }
	}

	// HAND IT TO THE KERNEL. The kernel owns the qualification transition.
	const outcome = await input.coordinator.recordQualificationEvidence({
		predicateId: observed.predicateId,
		predicateDefinitionDigest: observed.predicateDefinitionDigest,
		subjectDigest: observed.subjectIdentity.subjectDigest,
		oracleDigest: observed.subjectIdentity.oracleDigest,
		invocationId: observed.invocationId,
		producerIdentity: observed.producerIdentity,
		outcome: observed.outcome,
	})
	if (outcome.kind === "refused" || outcome.kind === "commit_failed") {
		Logger.warn(
			`[TWL] the kernel refused the qualification evidence: ${"violation" in outcome ? outcome.violation : outcome.kind}`,
		)
		return { accepted: false, reason: "kernel_refused" }
	}
	return { accepted: true, qualificationStatus: "satisfied" }
}
