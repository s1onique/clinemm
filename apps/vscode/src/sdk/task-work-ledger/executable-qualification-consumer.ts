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
	resolveExecutableQualificationEvaluationRoot,
	TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
	TWL_EXECUTABLE_PREDICATE_ID,
} from "./executable-qualification-predicate"
import {
	TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY,
	type TWLAuthorizedExecutablePredicate,
	type TWLExecutableQualificationEvidence,
} from "./executable-qualification-producer"

/** Why an observation was refused. */
export type TWLQualificationRefusalReason =
	| "task_mismatch"
	| "session_mismatch"
	| "predicate_mismatch"
	| "definition_mismatch"
	| "producer_mismatch"
	| "invocation_missing"
	| "subject_mismatch"
	| "subject_unreadable"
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

	// IDENTITY: the observation must belong to THIS task and session.
	if (input.evidence.taskId !== input.taskId) {
		return { accepted: false, reason: "task_mismatch", detail: input.evidence.taskId }
	}
	if (input.evidence.sessionId !== input.sessionId) {
		return { accepted: false, reason: "session_mismatch", detail: input.evidence.sessionId }
	}

	// PREDICATE IDENTITY: the observation must be of the AUTHORIZED predicate.
	if (input.evidence.predicateId !== input.predicate.predicateId) {
		return { accepted: false, reason: "predicate_mismatch", detail: input.evidence.predicateId }
	}
	if (input.evidence.predicateId !== TWL_EXECUTABLE_PREDICATE_ID) {
		return { accepted: false, reason: "predicate_mismatch", detail: input.evidence.predicateId }
	}

	// DEFINITION IDENTITY: the predicate's IMMUTABLE definition must match, so
	// evidence for a different (or altered) definition is inapplicable.
	if (input.evidence.predicateDefinitionDigest !== input.predicate.definitionDigest) {
		return { accepted: false, reason: "definition_mismatch" }
	}
	if (input.evidence.predicateDefinitionDigest !== TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST) {
		return { accepted: false, reason: "definition_mismatch" }
	}

	// PRODUCER AUTHENTICITY: only the trusted host producer's observations are
	// admissible. A receipt-shaped object carries no producer authority.
	if (input.evidence.producerIdentity !== TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY) {
		return { accepted: false, reason: "producer_mismatch", detail: input.evidence.producerIdentity }
	}

	// INVOCATION IDENTITY: an observation with no observed invocation is not a
	// result of anything.
	if (typeof input.evidence.invocationId !== "string" || input.evidence.invocationId.length === 0) {
		return { accepted: false, reason: "invocation_missing" }
	}

	// FRESHNESS / SUBJECT APPLICABILITY: the subject the observation applies to
	// must be the subject that IS under evaluation NOW. The host recomputes the
	// subject identity from the actual bytes, so a mutation after the pass
	// invalidates the evidence.
	//
	// The root is resolved through the SAME resolution the producer used, so
	// the freshness check observes exactly the bytes the invocation read.
	const evaluationRoot = resolveExecutableQualificationEvaluationRoot(input.workspaceRoot)
	const currentSubject = computeSubjectIdentity(evaluationRoot)
	if (currentSubject === null) {
		return { accepted: false, reason: "subject_unreadable" }
	}
	if (
		currentSubject.subjectDigest !== input.evidence.subjectIdentity.subjectDigest ||
		currentSubject.oracleDigest !== input.evidence.subjectIdentity.oracleDigest
	) {
		return { accepted: false, reason: "subject_mismatch" }
	}

	// OUTCOME: only an actual PASSING observation can establish the
	// qualification. A failing or unavailable observation grants nothing.
	if (input.evidence.outcome !== "pass") {
		return { accepted: false, reason: "outcome_not_pass", detail: input.evidence.outcome }
	}

	// HAND IT TO THE KERNEL. The kernel owns the qualification transition.
	const outcome = await input.coordinator.recordQualificationEvidence({
		predicateId: input.evidence.predicateId,
		predicateDefinitionDigest: input.evidence.predicateDefinitionDigest,
		subjectDigest: input.evidence.subjectIdentity.subjectDigest,
		oracleDigest: input.evidence.subjectIdentity.oracleDigest,
		invocationId: input.evidence.invocationId,
		producerIdentity: input.evidence.producerIdentity,
		outcome: input.evidence.outcome,
	})
	if (outcome.kind === "refused" || outcome.kind === "commit_failed") {
		Logger.warn(
			`[TWL] the kernel refused the qualification evidence: ${"violation" in outcome ? outcome.violation : outcome.kind}`,
		)
		return { accepted: false, reason: "kernel_refused" }
	}
	return { accepted: true, qualificationStatus: "satisfied" }
}
