/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W2) —
 * THE TRUSTED EXECUTABLE EVIDENCE PRODUCER.
 *
 * WHAT IT IS
 * ----------
 * The producer that evaluates the ONE authorized executable predicate and
 * yields a CONDITION-BOUND result: an observation that names what it
 * establishes, the subject it applies to, the invocation that produced it and
 * the producer that observed it.
 *
 * IT REUSES THE INCUMBENT EXECUTION SUBSYSTEM
 * -------------------------------------------
 * The invocation goes through the incumbent `CommandJobManager` — the same
 * producer the `run_commands` tool uses. So the existing execution
 * permissions, the sandbox boundary, the deadline clamping and the terminal
 * observation semantics are CONSERVED rather than re-implemented. No
 * privileged general-purpose shell executor is introduced, and the invocation
 * is a STRUCTURED command (an executable plus an argv array), so there is no
 * shell parsing, no expansion and no way to smuggle an extra argument.
 *
 * THE MODEL CANNOT SUBSTITUTE ANYTHING
 * -------------------------------------
 * The argv is the FROZEN definition. It is not read from the model, not from
 * the environment, not from a tool argument and not from the workspace. The
 * executable, the arguments and the oracle all come from
 * `executable-qualification-predicate.ts`, which the model cannot write.
 *
 * PRODUCER AUTHENTICITY (invariant I04)
 * -------------------------------------
 * The result is derived from the manager's OWN terminal job record. A
 * receipt-shaped JSON object cannot impersonate it, because the model has no
 * surface that mints one.
 *
 * THE SUBJECT IS BOUND AT EXECUTION TIME
 * ---------------------------------------
 * The subject identity is computed by the HOST from the actual bytes on disk,
 * immediately BEFORE the invocation. The invocation reads only those files,
 * so the digest identifies the bytes that were actually read. This is the
 * honest, bounded closure for this predicate — it does not claim to cover the
 * whole repository, the index, the toolchain or untracked files.
 */

import { Logger } from "@/shared/services/Logger"
import type { CommandJobManager } from "../command-job-manager"
import type { TWLExecutableQualificationProfile } from "./activation-policy"
import {
	admitPositiveQualification,
	buildExecutablePredicateInvocation,
	resolveExecutableQualificationEvaluationRoot,
	stageExecutableQualificationSnapshot,
	TWL_EXECUTABLE_PREDICATE_ARGV,
	TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
	TWL_EXECUTABLE_PREDICATE_ID,
	TWL_TRUSTED_EXPECTATIONS,
	type TWLExecutablePredicateOutcome,
	type TWLExecutableSubjectIdentity,
} from "./executable-qualification-predicate"

/**
 * The identity of the producer that observed the result.
 *
 * It is a CONSTANT of the host, not a value the model supplies. It names the
 * production subsystem the observation actually came from.
 */
export const TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY = "clinemm.task-work-ledger.command-job-manager.v1"

/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
 * W3): THE PRODUCER'S IN-PROCESS CAPABILITY.
 *
 * The producer identity is a STRING, and a string is not authority: any
 * receipt-shaped object can carry `clinemm.task-work-ledger.command-job-manager.v1`
 * and claim to have observed a real execution.
 *
 * So the producer mints an OPAQUE, HOST-OWNED capability object for each
 * observation it creates, and the consumer verifies the observation against
 * that capability's INTERNAL identity — an object identity the model cannot
 * construct, forge or copy, because the model has no surface that produces
 * one and the capability is only ever created inside this module.
 *
 * The capability is deliberately NOT serialized: it is a live, in-process
 * fact about "this observation object was created by the trusted producer",
 * not a claim an object can make about itself. A restored or fabricated
 * observation therefore cannot carry one.
 */
const TWL_PRODUCER_CAPABILITIES = new WeakSet<object>()

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01, W0):
 * THE PRODUCER-OWNED AUTHORITATIVE RECORD OF ONE OBSERVATION.
 *
 * The capability above answers only "did the trusted producer create THIS
 * object?". That is the authenticity predicate, and it is necessary. It is
 * NOT sufficient, because raising the capability must not be the only thing
 * that has to be true for a RESUMPTION to be authoritative.
 *
 * A resumption observes the terminal record of an invocation that was already
 * started. Two facts are load-bearing, and neither of them may be supplied by
 * the caller:
 *
 *   - WHICH observation is being resumed, i.e. the producer's own record of
 *     the invocation it started, the task and session it started it for, the
 *     predicate it admitted and the subject it evaluated;
 *   - WHICH execution authority owns that invocation, i.e. the identity of
 *     the `CommandJobManager` this producer started the job on. An arbitrary
 *     manager that happens to answer for the same job id is NOT the authority
 *     that ran it.
 *
 * So the producer keeps this record for every observation it creates, keyed
 * by the observation OBJECT (never by a field it carries). The fields of an
 * observation are model-invisible but caller-visible in-process, and a
 * caller can copy or mutate them; the record is a private, frozen snapshot
 * that a mutated or substituted observation cannot reach.
 */
interface TWLProducerInvocationRecord {
	readonly taskId: string
	readonly sessionId: string
	readonly predicateId: string
	readonly predicateDefinitionDigest: string
	readonly subjectIdentity: TWLExecutableSubjectIdentity
	readonly harnessDigest: string
	readonly invocationId: string
	/** The observed execution class of THIS observation. */
	readonly outcome: TWLExecutablePredicateOutcome
	/** The execution authority that started the invocation. */
	readonly manager: CommandJobManager | undefined
}

const TWL_PRODUCER_INVOCATIONS = new WeakMap<object, TWLProducerInvocationRecord>()

/**
 * Mint the producer capability for an observation the trusted producer
 * actually produced, and record WHAT it is authoritative for.
 *
 * It is module-private on purpose: only the producer can mint one. The record
 * is frozen, so a later mutation of the (exposed) observation object cannot
 * change what the producer recorded — the record is the producer's own fact.
 */
function mintProducerCapability(evidence: TWLExecutableQualificationEvidence, record: TWLProducerInvocationRecord): void {
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
	// TERMINAL CONTAINMENT AMENDMENT): THE TERMINAL OBSERVATION IS FROZEN
	// BEFORE ANY CONSUMER CAN SEE IT.
	//
	// The capability above says WHO produced the object, and the record says WHAT
	// it is authoritative for. Both are defeated if the authoritative metadata
	// can still be overwritten between production and consumption: the consumer
	// would then read a caller's edit — a different outcome, a different subject
	// digest, a different invocation — from an object that genuinely carries the
	// producer capability.
	//
	// So the producer FREEZES the observation, and the nested subject identity
	// with it: a shallow freeze would leave `subjectIdentity.subjectDigest`
	// writable, which is exactly the field the applicability check and the kernel
	// payload read. A write attempt after minting therefore throws (module code
	// is strict mode) instead of silently changing a verdict.
	//
	// Freezing is defence in depth, not the authority: the consumer derives every
	// decision from the producer's own frozen RECORD below, so even a mechanism
	// that could bypass the freeze could not change what the consumer reads.
	Object.freeze(evidence.subjectIdentity)
	Object.freeze(evidence)
	TWL_PRODUCER_CAPABILITIES.add(evidence)
	TWL_PRODUCER_INVOCATIONS.set(
		evidence,
		Object.freeze({
			...record,
			subjectIdentity: Object.freeze({ ...record.subjectIdentity }),
		}),
	)
}

/**
 * Is this observation one the trusted producer actually minted?
 *
 * This is the AUTHENTICITY predicate (invariant I05). It answers "did the
 * trusted producer create THIS object?", which is a fact about object
 * identity rather than about the object's contents.
 */
export function hasTrustedProducerCapability(evidence: object): boolean {
	return TWL_PRODUCER_CAPABILITIES.has(evidence)
}

/**
 * The producer-owned record of an observation, or `undefined` when the object
 * was not created by the trusted producer.
 *
 * Only an observation the producer itself minted can be RESUMED, and only its
 * own record decides what the resumption is about.
 */
function readProducerInvocationRecord(evidence: object): TWLProducerInvocationRecord | undefined {
	return TWL_PRODUCER_INVOCATIONS.get(evidence)
}

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
 * TERMINAL CONTAINMENT AMENDMENT): THE AUTHORITATIVE METADATA OF AN OBSERVATION.
 *
 * Every field a consumer decides on, taken from the PRODUCER'S OWN frozen
 * record rather than from the observation object the caller holds.
 *
 * WHY THIS EXISTS
 * ---------------
 * The observation object is caller-visible in-process, and "the producer minted
 * this object" is a fact about identity, not about contents. So a consumer that
 * reads `evidence.outcome` or `evidence.subjectIdentity` is reading whatever the
 * caller currently has in those properties — not what the producer observed.
 *
 * This projection is derived from the frozen record, so the authoritative
 * metadata cannot be modified before direct consumption: the record is written
 * once, frozen, and keyed by the observation object itself.
 *
 * `undefined` means the object was not produced by the trusted producer at all,
 * so it has no authoritative metadata and can never grant credit.
 */
export interface TWLProducerObservationAuthority {
	readonly taskId: string
	readonly sessionId: string
	readonly predicateId: string
	readonly predicateDefinitionDigest: string
	readonly subjectIdentity: TWLExecutableSubjectIdentity
	readonly harnessDigest: string
	readonly invocationId: string
	readonly producerIdentity: string
	readonly outcome: TWLExecutablePredicateOutcome
}

/** Read the producer's own authoritative metadata for an observation. */
export function readExecutableQualificationObservationAuthority(evidence: object): TWLProducerObservationAuthority | undefined {
	const record = readProducerInvocationRecord(evidence)
	if (record === undefined) return undefined
	return Object.freeze({
		taskId: record.taskId,
		sessionId: record.sessionId,
		predicateId: record.predicateId,
		predicateDefinitionDigest: record.predicateDefinitionDigest,
		subjectIdentity: record.subjectIdentity,
		harnessDigest: record.harnessDigest,
		invocationId: record.invocationId,
		producerIdentity: TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY,
		outcome: record.outcome,
	})
}

/**
 * ONE condition-bound executable qualification observation.
 *
 * Every field participates in an authority or applicability decision.
 */
export interface TWLExecutableQualificationEvidence {
	/** The identity of this observation. */
	readonly evidenceId: string

	/** The task this observation belongs to. */
	readonly taskId: string
	/** The session that owns the execution. */
	readonly sessionId: string

	/** The authorized predicate's identity. */
	readonly predicateId: string
	/** The immutable digest of the authorized predicate's definition. */
	readonly predicateDefinitionDigest: string

	/** The subject the observation applies to. */
	readonly subjectIdentity: TWLExecutableSubjectIdentity
	/**
	 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
	 * W2): the digest of the HARNESS bytes the invocation actually executed.
	 *
	 * The harness is part of the authorized expectations, so the observation
	 * must name the harness it ran against — otherwise the consumer could not
	 * distinguish an observation produced by the authorized harness from one
	 * produced by a substituted one.
	 */
	readonly harnessDigest: string
	/** The invocation identity the host observed. */
	readonly invocationId: string

	/** The producer that observed the result. */
	readonly producerIdentity: string

	/** What the observation established. */
	readonly outcome: TWLExecutablePredicateOutcome
	/** The observed exit status, when the invocation produced one. */
	readonly exitCode: number | undefined
	/** The observed terminal state, when the invocation produced one. */
	readonly terminalState: string | undefined
}

/**
 * The host-owned authority that owns the authorized predicate for a task.
 *
 * It is established at task admission, from the operator's activation
 * switch, and it is NOT a model-proposed contract. This module owns only the
 * ONE predicate; it is not a registry.
 */
export interface TWLAuthorizedExecutablePredicate {
	readonly predicateId: string
	readonly definitionDigest: string
	readonly taskId: string
	/**
	 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
	 * TERMINAL CONTAINMENT AMENDMENT): the PROFILE the predicate was admitted
	 * under.
	 *
	 * It travels WITH the admission, so the producer's containment guard decides
	 * from the authorization that actually occurred rather than from an ambient
	 * switch read later.
	 */
	readonly profile: TWLExecutableQualificationProfile
	/** The argv, frozen. */
	readonly argv: readonly string[]
}

/**
 * THE OPERATOR-ADMITTED PREDICATE.
 *
 * This is the production admission path for the first predicate: the
 * operator's `CLINEMM_TWL_EXECUTABLE_QUALIFICATION` switch establishes the
 * REQUIREMENT at task admission (in `session-host.ts`), and the host then
 * admits THIS predicate for that task. The model has no surface that could
 * name, alter or widen it.
 *
 * ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-01 (CSQ-01, W0.2) — F24: THERE IS
 * NO IMPLICIT PROFILE.
 *
 * The predecessor gave `profile` a default of
 * `TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE`, so a caller that named
 * NO authority obtained a POSITIVE experimental authorization. That is an
 * implicit grant: the admission then claims an authorization nobody performed,
 * and every containment guard that reads the admitted profile is satisfied by a
 * default rather than by a decision.
 *
 * The profile is therefore REQUIRED. A caller must name the profile that
 * actually admitted the predicate, so "who authorized this" is answered at the
 * call site and cannot be answered by omission. Nothing about the requirement,
 * the experimental profile or the containment guards changes: an explicitly
 * experimental admission is exactly as capable as it was before, and an
 * admission nobody authorized no longer exists.
 */
export function admitAuthorizedExecutablePredicate(
	taskId: string,
	profile: TWLExecutableQualificationProfile,
): TWLAuthorizedExecutablePredicate {
	return {
		predicateId: TWL_EXECUTABLE_PREDICATE_ID,
		definitionDigest: TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
		taskId,
		profile,
		argv: TWL_EXECUTABLE_PREDICATE_ARGV,
	}
}

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01, W2):
 * THE SNAPSHOT'S LIFETIME IS THE INVOCATION'S LIFETIME.
 *
 * A snapshot must survive while the authorized invocation is still running:
 * removing it would delete the very bytes the running runner is reading, and
 * the invocation would then fail for a reason that has nothing to do with the
 * subject. So a PENDING observation keeps its snapshot, and the disposer is
 * released when the SAME invocation reaches a terminal observation.
 *
 * The map is keyed by the invocation identity the producer itself started, so
 * it is not reachable for an invocation the producer did not start.
 */
const TWL_PENDING_SNAPSHOT_DISPOSERS = new Map<string, () => void>()

/**
 * Release the staged snapshot of an observation that has just been produced.
 *
 * A terminal observation releases it immediately; a pending one defers the
 * release until the invocation's terminal observation is consumed.
 */
function releaseStagedSnapshot(
	invocationId: string,
	snapshot: { dispose(): void },
	outcome: TWLExecutablePredicateOutcome,
): void {
	if (outcome === "pending" && invocationId.length > 0) {
		TWL_PENDING_SNAPSHOT_DISPOSERS.set(invocationId, () => snapshot.dispose())
		return
	}
	TWL_PENDING_SNAPSHOT_DISPOSERS.delete(invocationId)
	snapshot.dispose()
}

/**
 * Release a PENDING snapshot once its invocation has terminated.
 */
function releaseDeferredSnapshot(invocationId: string): void {
	const disposer = TWL_PENDING_SNAPSHOT_DISPOSERS.get(invocationId)
	if (disposer === undefined) return
	TWL_PENDING_SNAPSHOT_DISPOSERS.delete(invocationId)
	disposer()
}

/**
 * The inputs the producer needs to evaluate the authorized predicate.
 */
export interface TWLExecutableProducerInput {
	/** The task the predicate is admitted for. */
	readonly taskId: string
	/** The session that owns the execution. */
	readonly sessionId: string
	/** The workspace root the subject is evaluated in. */
	readonly workspaceRoot: string
	/** The incumbent execution authority. */
	readonly manager: CommandJobManager
	/** The authorized predicate. */
	readonly predicate: TWLAuthorizedExecutablePredicate
	/** How long the invocation may run. */
	readonly executionDeadlineMs: number
	/** How long the producer waits for the terminal result. */
	readonly waitBudgetMs: number
}

/**
 * Evaluate the authorized predicate and produce a condition-bound result.
 *
 * The order of operations is load-bearing:
 *
 *   1. the SUBJECT IDENTITY is computed FIRST, from the actual bytes, so the
 *      evidence names the subject that was under evaluation;
 *   2. the invocation runs through the incumbent manager with the FROZEN argv;
 *   3. the RESULT is read from the manager's own terminal job record.
 *
 * A failure at any step yields `unavailable` or `fail` — never a pass.
 */
export async function produceExecutableQualificationEvidence(
	input: TWLExecutableProducerInput,
): Promise<TWLExecutableQualificationEvidence> {
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
	// TERMINAL CONTAINMENT AMENDMENT): THE REQUIRED PROTECTION IS UNAVAILABLE,
	// SO A POSITIVE QUALIFICATION IS SUPPORTED ONLY INSIDE THE DEDICATED
	// EXPERIMENTAL PROFILE.
	//
	// The execution snapshot is host-OWNED but NOT model-inaccessible (see
	// `TWL_EXECUTION_CONTAINMENT_ASSURANCE` in the predicate module): staging it
	// under the installed package directory establishes nothing about who can
	// read or write it. Because the required protection genuinely does not
	// exist, the one outcome that AUTHORIZES anything may only be produced where
	// it is an experiment.
	//
	// The refusal happens BEFORE anything is staged or executed, so an
	// unsupported admission produces no observation about the subject at all —
	// and it is `unavailable`, never `fail`.
	const admission = admitPositiveQualification(input.predicate.profile)
	if (!admission.admitted) {
		return unavailableEvidence(input, admission.reason)
	}

	// THE EVALUATION ROOT IS RESOLVED, NOT ASSUMED.
	//
	// The subject, the oracle and the argv are relative to the predicate's own
	// package root, while the session's workspace root is a DIFFERENT
	// directory in production. Binding the evaluation to the session's cwd
	// would make the subject unreadable, and the predicate would then be
	// permanently `unavailable` — it could never pass, no matter what the
	// implementation did.
	//
	// So the root is resolved against the predicate's own inputs: a workspace
	// root that ACTUALLY contains them is honoured, and otherwise the
	// predicate's authoritative root is used.
	// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
	// W2): there is NO FIXTURE FALLBACK. The root is resolved against the
	// predicate's own inputs: a workspace root that ACTUALLY contains them is
	// honoured, and a workspace root that does NOT is not this predicate's
	// subject — the predicate is then `unavailable` for it, never qualified
	// by the package's own fixture.
	const evaluationRoot = resolveExecutableQualificationEvaluationRoot(input.workspaceRoot)
	if (evaluationRoot === undefined) {
		// No applicable subject: the authorized invocation has nothing to
		// evaluate. That is `unavailable`, never a pass.
		return unavailableEvidence(input, "no_applicable_subject")
	}
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01, W2):
	// THE SUBJECT IS STAGED INTO A HOST-OWNED EXECUTION SNAPSHOT.
	//
	// The predecessor hashed the workspace's subject and then ran the harness
	// IN THAT SAME MUTABLE WORKSPACE, where the runner discovers the
	// workspace's own configuration. A zero exit status therefore did not
	// establish that the AUTHORIZED harness evaluated the IDENTIFIED subject.
	//
	// The snapshot is the closed set of inputs the invocation may read, and it
	// is what the invocation runs in, so the digests below identify the bytes
	// that are actually executed.
	const snapshot = stageExecutableQualificationSnapshot(evaluationRoot)
	if (snapshot === null) {
		// The subject or the oracle could not be staged: the predicate CANNOT
		// be evaluated. That is `unavailable`, never a pass.
		return unavailableEvidence(input, "subject_or_oracle_unreadable")
	}
	const subjectIdentity = snapshot.subjectIdentity
	const harnessDigest = snapshot.harnessDigest
	/** Refuse the evaluation AND discard the staged snapshot. */
	const deny = (cause: string): TWLExecutableQualificationEvidence => {
		snapshot.dispose()
		return unavailableEvidence(input, cause)
	}

	// THE AUTHORIZED EXPECTATIONS MUST BE THE ONES THE INVOCATION READ.
	//
	// The predicate's definition binds the AUTHORIZED oracle and harness
	// bytes. The invocation, however, reads the evaluation root's copies. If
	// those differ, the invocation would evaluate the subject against an
	// expectation the host never authorized — and a substituted oracle that
	// always passes would yield a PASSING observation.
	//
	// So the substitution is refused HERE, at the producer: the predicate is
	// `unavailable` for a root whose expectations are not the authorized
	// ones. A substituted oracle can therefore never produce a passing
	// observation at all, rather than merely being rejected downstream.
	// The expectations compared here are those of the STAGED bytes — the bytes
	// the invocation will actually read — so the comparison and the execution
	// cannot disagree: there is no window in which the workspace could be
	// swapped between the check and the run.
	if (TWL_TRUSTED_EXPECTATIONS === undefined) {
		return deny("expectation_not_authorized")
	}
	if (subjectIdentity.oracleDigest !== TWL_TRUSTED_EXPECTATIONS.oracleDigest) {
		return deny("expectation_not_authorized")
	}
	if (harnessDigest !== TWL_TRUSTED_EXPECTATIONS.harnessDigest) {
		return deny("expectation_not_authorized")
	}
	const invocation = buildExecutablePredicateInvocation(snapshot.root)
	const [executable, ...args] = invocation.argv
	if (typeof executable !== "string" || executable.length === 0) {
		return deny("predicate_argv_empty")
	}

	let jobId: string
	try {
		const started = await input.manager.start(
			{
				// A STRUCTURED command: the executable and the argv are passed
				// directly, with NO shell parsing and NO expansion.
				command: { command: executable, args },
				// THE SNAPSHOT IS THE WORKING DIRECTORY. The invocation therefore
				// reads exactly the staged bytes that were hashed above, and the
				// runner's explicit `--root` / `--config` pins keep a workspace
				// configuration out of the execution closure entirely.
				cwd: invocation.cwd,
				waitBudgetMs: input.waitBudgetMs,
				executionDeadlineMs: input.executionDeadlineMs,
			},
			{ sessionId: input.sessionId } as never,
		)
		jobId = started.jobId
	} catch (error) {
		Logger.warn(
			`[TWL] the authorized executable qualification invocation could not start: ${
				error instanceof Error ? error.message : String(error)
			}`,
		)
		return deny("invocation_start_failed")
	}

	// WAIT FOR THE TERMINAL RESULT through the manager's own observation seam.
	let terminal: { state: string; exitCode: number | undefined; stdout: string } | null = null
	try {
		const status = await input.manager.status({ jobId, waitMs: input.waitBudgetMs })
		if (status.ok) {
			terminal = {
				state: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
				stdout: String(status.snapshot.stdout ?? ""),
			}
		}
	} catch {
		terminal = null
	}

	if (terminal === null) {
		const unavailable = unavailableEvidence(input, "terminal_observation_unavailable")
		snapshot.dispose()
		return { ...unavailable, invocationId: jobId }
	}

	// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
	// W3): THE OBSERVED EXECUTION CLASS, NOT A COLLAPSED VERDICT.
	//
	// The predecessor derived the outcome from the terminal state alone, so
	// EVERY other state became a `fail`. That conflated three semantically
	// different situations:
	//
	//   - `running`: the invocation is STILL RUNNING. There is no terminal
	//     result at all, so reading it as a failure would report a predicate
	//     failure that never happened.
	//   - `spawn_failed` / `deadline_exceeded` / `cancelled` /
	//     `containment_failed`: the authorized execution did not produce a
	//     trustworthy verdict about the SUBJECT. That is `unavailable`.
	//   - `exited` with a non-zero status: the assertions RAN and the subject
	//     did not satisfy the oracle. That is a genuine `fail`, and it is the
	//     class that legitimately permits a productive repair.
	const outcome: TWLExecutablePredicateOutcome = classifyObservedExecution(terminal.state, terminal.exitCode)

	if (outcome === "fail") {
		// The observed output is logged (not returned to the model) so a
		// failing evaluation is diagnosable from the HOST side without
		// becoming model-facing evidence.
		Logger.warn(
			`[TWL] the authorized executable qualification predicate did not pass (state=${terminal.state}, exitCode=${terminal.exitCode}): ${terminal.stdout.slice(0, 2000)}`,
		)
	}

	const observation: TWLExecutableQualificationEvidence = {
		evidenceId: `${input.predicate.predicateId}:${input.taskId}:${jobId}`,
		taskId: input.taskId,
		sessionId: input.sessionId,
		predicateId: input.predicate.predicateId,
		predicateDefinitionDigest: input.predicate.definitionDigest,
		subjectIdentity,
		harnessDigest,
		invocationId: jobId,
		producerIdentity: TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY,
		outcome,
		exitCode: terminal.exitCode,
		terminalState: terminal.state,
	}
	// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
	// W3): mint the producer's in-process capability for THIS observation. Only
	// the trusted producer can do so, so the consumer can establish
	// authenticity from object identity rather than from a string the
	// observation carries.
	//
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
	// W0): the capability is minted TOGETHER WITH the producer's own record of
	// the invocation, so a later resumption is bound to the authority that
	// actually ran it and to the subject that was actually evaluated.
	mintProducerCapability(observation, {
		taskId: input.taskId,
		sessionId: input.sessionId,
		predicateId: input.predicate.predicateId,
		predicateDefinitionDigest: input.predicate.definitionDigest,
		subjectIdentity,
		harnessDigest,
		invocationId: jobId,
		outcome,
		manager: input.manager,
	})
	// The snapshot's lifetime is the INVOCATION's lifetime (see
	// `releaseStagedSnapshot`): a terminal observation releases it now, a
	// pending one keeps it until the invocation's terminal result is consumed.
	releaseStagedSnapshot(jobId, snapshot, outcome)
	return observation
}

/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
 * W2): CONSUME THE RESULT OF THE SAME INVOCATION.
 *
 * A pending observation is NOT a lost result. When the producer's bounded wait
 * expires, it returns `pending` — the authorized invocation is still running —
 * and this function observes the TERMINAL record of THAT SAME job through the
 * incumbent manager.
 *
 * WHAT IT PRESERVES (and why it is not a second invocation)
 * ---------------------------------------------------------
 *   - the INVOCATION IDENTITY is the pending observation's own `invocationId`,
 *     so the result consumed is the result of the invocation that was already
 *     in flight — never a fresh one;
 *   - the SUBJECT IDENTITY is carried VERBATIM from the pending observation,
 *     so it names the bytes that WERE evaluated. It is deliberately NOT
 *     recomputed from the live workspace: a subject mutated during the
 *     invocation must keep producing an observation bound to the evaluated
 *     bytes, so the applicability consumer can still see the mismatch and
 *     refuse the credit (EQI-03-C1 W1 C2).
 *
 * An unavailable or failing terminal record is classified exactly as the
 * producer classifies it, and only the trusted producer mints the capability,
 * so a resumed observation is as authenticated as a freshly produced one.
 */
export async function observeExecutableQualificationInvocation(input: {
	/** The PENDING observation whose invocation is to be resumed. */
	readonly evidence: TWLExecutableQualificationEvidence
	/** The incumbent execution authority that owns the invocation. */
	readonly manager: CommandJobManager
	/** How long to wait for the same invocation's terminal record. */
	readonly waitBudgetMs: number
}): Promise<TWLExecutableQualificationEvidence> {
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01, W0):
	// A RESUMED OBSERVATION MUST DERIVE ITS AUTHORITY FROM THE PRODUCER.
	//
	// The predecessor accepted ANY evidence-shaped object, observed whatever
	// `invocationId` that object NAMED, spread the object's own fields into a
	// new observation and minted the producer capability for it. So an
	// arbitrary object that merely named a genuine, already-successful job id
	// became a trusted passing observation — the producer authenticated the
	// JOB but never authenticated the OBSERVATION.
	//
	// The authority therefore comes from the producer's own record, and the
	// caller supplies only WHICH observation it wants resumed:
	//
	//   1. the object must be one the producer minted (otherwise there is no
	//      producer fact to resume, and no authority to transfer);
	//   2. that observation must still be PENDING (a terminal observation is
	//      not a lost result, and re-observing it would be a second claim
	//      about an invocation that already produced its verdict);
	//   3. the execution authority supplied must be the VERY manager the
	//      producer started the invocation on (a different manager that
	//      happens to answer for the same job id is not the authority that
	//      ran it).
	//
	// Every identity below — task, session, predicate, definition, subject,
	// harness, invocation — is then taken from the producer's record, never
	// from the caller's object, so mutating an exposed observation cannot
	// redirect the resumption.
	const record = readProducerInvocationRecord(input.evidence)
	if (record === undefined) {
		return refusedResumption("observation_not_produced_by_trusted_producer")
	}
	if (record.outcome !== "pending") {
		return refusedResumption("observation_is_not_pending")
	}
	if (record.manager === undefined || record.manager !== input.manager) {
		return refusedResumption("invocation_not_owned_by_supplied_manager")
	}
	const invocationId = record.invocationId
	if (typeof invocationId !== "string" || invocationId.length === 0) {
		return refusedResumption("invocation_identity_missing")
	}

	/** The producer-owned identity of the resumed observation. */
	const identity = {
		taskId: record.taskId,
		sessionId: record.sessionId,
		predicateId: record.predicateId,
		predicateDefinitionDigest: record.predicateDefinitionDigest,
		subjectIdentity: record.subjectIdentity,
		harnessDigest: record.harnessDigest,
		invocationId,
		producerIdentity: TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY,
	} as const

	let terminal: { state: string; exitCode: number | undefined; stdout: string } | null = null
	try {
		const status = await input.manager.status({ jobId: invocationId, waitMs: input.waitBudgetMs })
		if (status.ok) {
			terminal = {
				state: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
				stdout: String(status.snapshot.stdout ?? ""),
			}
		}
	} catch {
		terminal = null
	}

	if (terminal === null) {
		// The invocation's terminal record could not be observed. That is
		// `unavailable`, never a pass, and it keeps the SAME invocation
		// identity so the route stays identifiable.
		return {
			...identity,
			evidenceId: `${identity.predicateId}:${identity.taskId}:${invocationId}`,
			outcome: "unavailable",
			terminalState: "terminal_observation_unavailable",
			exitCode: undefined,
		}
	}

	const outcome: TWLExecutablePredicateOutcome = classifyObservedExecution(terminal.state, terminal.exitCode)
	if (outcome === "fail") {
		Logger.warn(
			`[TWL] the resumed authorized executable qualification predicate did not pass (state=${terminal.state}, exitCode=${terminal.exitCode}): ${terminal.stdout.slice(0, 2000)}`,
		)
	}

	const observation: TWLExecutableQualificationEvidence = {
		...identity,
		evidenceId: `${identity.predicateId}:${identity.taskId}:${invocationId}`,
		outcome,
		exitCode: terminal.exitCode,
		terminalState: terminal.state,
	}
	// The resumed observation is authoritative for the SAME invocation and the
	// SAME producer-recorded subject. Its own outcome decides whether it may be
	// resumed again (only a still-running observation may).
	mintProducerCapability(observation, { ...record, outcome })
	// A terminal observation ends the invocation, so the snapshot it was
	// running against is released here.
	if (outcome !== "pending") releaseDeferredSnapshot(invocationId)
	return observation
}

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01, W0):
 * A REFUSED RESUMPTION.
 *
 * It carries NO identity from the caller's object — not the task, not the
 * session, not the predicate, not the subject and not the invocation — because
 * a refused resumption is not the result of anything. It is `unavailable` and
 * it is deliberately NOT minted, so the consumer can never grant credit for
 * it.
 */
function refusedResumption(cause: string): TWLExecutableQualificationEvidence {
	Logger.warn(`[TWL] the executable qualification resumption was refused: ${cause}`)
	return {
		evidenceId: `unavailable:resumption_refused:${cause}`,
		taskId: "",
		sessionId: "",
		predicateId: "",
		predicateDefinitionDigest: "",
		subjectIdentity: { subjectDigest: "", oracleDigest: "" },
		harnessDigest: "",
		invocationId: "",
		producerIdentity: TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY,
		outcome: "unavailable",
		exitCode: undefined,
		terminalState: cause,
	}
}

/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
 * W3): CLASSIFY THE OBSERVED EXECUTION.
 *
 * It maps the HOST-OBSERVED job state and exit status onto the observed
 * execution class. The model cannot influence either input.
 *
 * The mapping is deliberately faithful to the incumbent `CommandJobManager`
 * state vocabulary:
 *
 *   - `exited` + exit 0   -> `pass`: the assertions ran and the subject
 *     satisfied the oracle.
 *   - `exited` + non-zero -> `fail`: the assertions ran and the subject did
 *     NOT satisfy the oracle. This is the class that legitimately permits a
 *     productive repair.
 *   - `running`            -> `pending`: there is no terminal result yet.
 *   - `spawn_failed`       -> `unavailable`: the authorized execution could
 *     not be started at all.
 *   - `deadline_exceeded`  -> `unavailable`: the host terminated the
 *     invocation before it produced a verdict.
 *   - `cancelled`          -> `unavailable`: the invocation was cancelled, so
 *     it produced no verdict about the subject.
 *   - `containment_failed` -> `unavailable`: the manager could not prove the
 *     owned process group was reaped, so the observed exit status is not a
 *     trustworthy verdict about the subject.
 *
 * The last four are the states the predecessor silently reported as
 * "predicate failure". Reporting them as `unavailable` keeps the recovery
 * decision honest: an unavailable execution is NOT an invitation to repair
 * the subject.
 */
export function classifyObservedExecution(state: string, exitCode: number | undefined): TWLExecutablePredicateOutcome {
	switch (state) {
		case "exited":
			return exitCode === 0 ? "pass" : "fail"
		case "running":
			return "pending"
		default:
			// `spawn_failed`, `deadline_exceeded`, `cancelled`,
			// `containment_failed`, and any state this host does not know:
			// no trustworthy verdict about the subject was produced.
			return "unavailable"
	}
}

/**
 * An `unavailable` observation.
 *
 * It carries NO subject identity, because no subject was evaluated. An
 * unavailable observation can never satisfy a qualification requirement.
 */
function unavailableEvidence(input: TWLExecutableProducerInput, cause: string): TWLExecutableQualificationEvidence {
	Logger.warn(`[TWL] the authorized executable qualification predicate is unavailable: ${cause}`)
	return {
		evidenceId: `${input.predicate.predicateId}:${input.taskId}:unavailable:${cause}`,
		taskId: input.taskId,
		sessionId: input.sessionId,
		predicateId: input.predicate.predicateId,
		predicateDefinitionDigest: input.predicate.definitionDigest,
		subjectIdentity: { subjectDigest: "", oracleDigest: "" },
		harnessDigest: "",
		invocationId: "",
		producerIdentity: TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY,
		outcome: "unavailable",
		exitCode: undefined,
		terminalState: cause,
	}
}
