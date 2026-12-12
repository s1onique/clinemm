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
	digestFileBytes,
	resolveExecutableQualificationEvaluationRoot,
	TWL_EXECUTABLE_PREDICATE_ARGV,
	TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
	TWL_EXECUTABLE_PREDICATE_HARNESS_PATH,
	TWL_EXECUTABLE_PREDICATE_ID,
	TWL_TRUSTED_EXPECTATIONS,
	type TWLExecutablePredicateOutcome,
	type TWLExecutableSubjectIdentity,
} from "./executable-qualification-predicate"

/**
 * Join a workspace root with a repository-relative path.
 *
 * The predicate's relative paths are named in `executable-qualification-predicate.ts`;
 * this mirrors that module's own joining rule so the producer reads exactly
 * the file the argv names.
 */
function joinPath(root: string, relative: string): string {
	const normalizedRoot = root.replace(/\/+$/, "")
	return `${normalizedRoot}/${relative}`
}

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
 * Mint the producer capability for an observation the trusted producer
 * actually produced.
 *
 * It is module-private on purpose: only the producer can mint one.
 */
function mintProducerCapability(evidence: TWLExecutableQualificationEvidence): void {
	TWL_PRODUCER_CAPABILITIES.add(evidence)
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
	const subjectIdentity = computeSubjectIdentity(evaluationRoot)
	if (subjectIdentity === null) {
		// The subject or the oracle is unreadable: the predicate CANNOT be
		// evaluated. That is `unavailable`, never a pass.
		return unavailableEvidence(input, "subject_or_oracle_unreadable")
	}
	// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
	// W2): the HARNESS the invocation actually executed is part of the
	// observation, so the consumer can distinguish an observation produced by
	// the authorized harness from one produced by a substituted harness.
	const harnessDigest = digestFileBytes(joinPath(evaluationRoot, TWL_EXECUTABLE_PREDICATE_HARNESS_PATH))
	if (harnessDigest === null) {
		// The harness is unreadable: the authorized assertions could not have
		// run, so the predicate is `unavailable` — never a pass.
		return unavailableEvidence(input, "harness_unreadable")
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
	if (TWL_TRUSTED_EXPECTATIONS === undefined) {
		return unavailableEvidence(input, "expectation_not_authorized")
	}
	if (subjectIdentity.oracleDigest !== TWL_TRUSTED_EXPECTATIONS.oracleDigest) {
		return unavailableEvidence(input, "expectation_not_authorized")
	}
	if (harnessDigest !== TWL_TRUSTED_EXPECTATIONS.harnessDigest) {
		return unavailableEvidence(input, "expectation_not_authorized")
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
	mintProducerCapability(observation)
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
	const base = input.evidence
	const invocationId = base.invocationId
	// An observation with no invocation is not the result of anything and
	// cannot be resumed.
	if (typeof invocationId !== "string" || invocationId.length === 0) return base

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
			...base,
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
		...base,
		evidenceId: `${base.predicateId}:${base.taskId}:${invocationId}`,
		outcome,
		exitCode: terminal.exitCode,
		terminalState: terminal.state,
	}
	mintProducerCapability(observation)
	return observation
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
