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
import {
	computeSubjectIdentity,
	resolveExecutableQualificationEvaluationRoot,
	TWL_EXECUTABLE_PREDICATE_ARGV,
	TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
	TWL_EXECUTABLE_PREDICATE_ID,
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
 */
export function admitAuthorizedExecutablePredicate(taskId: string): TWLAuthorizedExecutablePredicate {
	return {
		predicateId: TWL_EXECUTABLE_PREDICATE_ID,
		definitionDigest: TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
		taskId,
		argv: TWL_EXECUTABLE_PREDICATE_ARGV,
	}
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
	const evaluationRoot = resolveExecutableQualificationEvaluationRoot(input.workspaceRoot)
	const subjectIdentity = computeSubjectIdentity(evaluationRoot)
	if (subjectIdentity === null) {
		// The subject or the oracle is unreadable: the predicate CANNOT be
		// evaluated. That is `unavailable`, never a pass.
		return unavailableEvidence(input, "subject_or_oracle_unreadable")
	}
	const [executable, ...args] = input.predicate.argv
	if (typeof executable !== "string" || executable.length === 0) {
		return unavailableEvidence(input, "predicate_argv_empty")
	}

	let jobId: string
	try {
		const started = await input.manager.start(
			{
				// A STRUCTURED command: the executable and the argv are passed
				// directly, with NO shell parsing and NO expansion.
				command: { command: executable, args },
				// The invocation runs in the SAME root the subject identity was
				// computed from, so the argv's relative paths resolve against
				// exactly the bytes that were hashed.
				cwd: evaluationRoot,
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
		return unavailableEvidence(input, "invocation_start_failed")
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
		return { ...unavailableEvidence(input, "terminal_observation_unavailable"), invocationId: jobId }
	}

	// The outcome is derived from the HOST-OBSERVED terminal state and exit
	// status. The model cannot influence either.
	const outcome: TWLExecutablePredicateOutcome = terminal.state === "exited" && terminal.exitCode === 0 ? "pass" : "fail"

	if (outcome === "fail") {
		// The observed output is logged (not returned to the model) so a
		// failing evaluation is diagnosable from the HOST side without
		// becoming model-facing evidence.
		Logger.warn(
			`[TWL] the authorized executable qualification predicate did not pass (state=${terminal.state}, exitCode=${terminal.exitCode}): ${terminal.stdout.slice(0, 2000)}`,
		)
	}

	return {
		evidenceId: `${input.predicate.predicateId}:${input.taskId}:${jobId}`,
		taskId: input.taskId,
		sessionId: input.sessionId,
		predicateId: input.predicate.predicateId,
		predicateDefinitionDigest: input.predicate.definitionDigest,
		subjectIdentity,
		invocationId: jobId,
		producerIdentity: TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY,
		outcome,
		exitCode: terminal.exitCode,
		terminalState: terminal.state,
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
		invocationId: "",
		producerIdentity: TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY,
		outcome: "unavailable",
		exitCode: undefined,
		terminalState: cause,
	}
}
