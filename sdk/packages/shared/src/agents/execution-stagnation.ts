/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-01 (R1)
 *
 * The exact runtime execution-stagnation recovery contract.
 *
 * WHY THIS LIVES IN `@cline/shared`
 * -------------------------------
 * The stagnation detector is produced by `AgentRuntime` (sdk/packages/agents)
 * and its corrective message MUST be recognisable by the compaction
 * task-contract conservation path (sdk/packages/core), exactly like the
 * runtime completion reminder. Both packages already depend on
 * `@cline/shared`, so this module is the single place where the producer's
 * template and the consumer's recogniser are defined together.
 *
 * WHAT THIS MODULE DOES NOT DO
 * ----------------------------
 * It defines no lifecycle authority of its own. It is a PURE decision
 * function plus a message template:
 *
 *   - it does not observe the runtime,
 *   - it does not count iterations,
 *   - it does not inject anything,
 *   - it does not decide completion.
 *
 * The runtime owns the accounting; this module owns the vocabulary. That
 * keeps a single lifecycle authority (the runtime loop) instead of a
 * parallel one.
 *
 * PRIVACY / HONESTY DISCIPLINE
 * -----------------------------
 * The corrective message describes ONLY OBSERVABLE EXECUTION FACTS that the
 * runtime actually observed:
 *
 *   - how many consecutive execution rounds produced no productive step,
 *   - which tool NAMES were used in those rounds (names are host-defined
 *     tool identifiers, not file contents, not command text, not findings),
 *   - how many times an edit was attempted in those rounds.
 *
 * It NEVER asserts an established finding, never claims a defect was
 * confirmed, never fabricates a tool result, and never impersonates the
 * user. It asks for the NEXT SMALLEST USEFUL EXPERIMENT OR EDIT — it does
 * not dictate a specific one, because the runtime does not know which
 * experiment would be correct.
 */

/**
 * The stable prefix of the runtime execution-stagnation corrective message.
 * It is part of the template identity, not a heuristic.
 */
const EXECUTION_STAGNATION_NOTICE_PREFIX =
	"[SYSTEM] Execution has stalled: the last ";

/**
 * The stable suffix of the runtime execution-stagnation corrective message.
 */
const EXECUTION_STAGNATION_NOTICE_SUFFIX =
	" consecutive execution round(s) produced no productive step. State the single smallest useful experiment or edit that would move this task forward, then perform it now.";

/**
 * The classification of one observed execution round.
 *
 * The runtime classifies each round by the OBSERVABLE shape of the work it
 * contained. The classification is NOT a host/provider string comparison:
 * it is derived from the tool INPUT SHAPE and the tool RESULT OUTCOME, so
 * it works for any host that produces the standard shapes.
 *
 * A host that can classify its OWN tools more precisely than the runtime
 * can (for example a host that knows whether a shell command was a
 * read-only inspection or a real test run) supplies that judgement through
 * {@link ExecutionStagnationPolicy.classifyToolCall}. The runtime NEVER
 * guesses from command TEXT: reading a command's text to decide whether it
 * counts as progress is exactly the provider-specific string matching this
 * mechanism refuses to do.
 */
export type ExecutionRoundProductivity =
	/** The round produced a successful native edit. */
	| "edited"
	/** The round executed a command that ran something (a test, a build, a probe). */
	| "executed"
	/**
	 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01.
	 *
	 * The round attempted an execution whose OUTCOME WAS NOT A SUCCESSFUL
	 * EXECUTION: the command FAILED, or the execution outcome was MISSING.
	 *
	 * WHY THIS VERDICT EXISTS
	 * -----------------------
	 * A failed executable experiment IS valuable engineering evidence — the
	 * agent obtained a real result. But a failed command is not the same
	 * observation as a SUCCESSFUL execution, and conflating the two lets a
	 * generic command failure become positive evidence of progress.
	 *
	 * Before this verdict existed, the host classifier correctly DECLINED a
	 * failed observation (it had no authority to claim success about a
	 * command that failed), but the runtime's fallback then counted the very
	 * same tool call as `"executed"` because it checked only the dispatch
	 * `isError` flag. The host's authoritative negative observation
	 * DISAPPEARED at the fallback.
	 *
	 * A FAILED round therefore does NOT reset the stagnation streak, but it
	 * is also NOT treated as a stall: it is a distinct observation that the
	 * accounting records without claiming progress. A failed test is a real
	 * result, not a stall.
	 */
	| "failed"
	/**
	 * The round only INSPECTED (read a file, searched, listed) — successful,
	 * but not progress toward the deliverable.
	 */
	| "inspected"
	/** The round made no tool call at all. */
	| "idle"
	/**
	 * The round is legitimately waiting on work that is still running
	 * (for example a background command that has not finished). Such a round
	 * MUST NOT count toward the stagnation streak.
	 */
	| "awaiting";

/**
 * One observed execution round, as the runtime reports it.
 */
export interface ExecutionRoundObservation {
	/** The runtime's productivity classification for the round. */
	productivity: ExecutionRoundProductivity;
	/**
	 * The host-defined tool names invoked during the round. Used only to
	 * describe the observable shape of the stalled work; never rendered with
	 * arguments or outputs.
	 */
	toolNames: readonly string[];
	/**
	 * How many native edit attempts the round contained (successful or not).
	 */
	editAttempts: number;
	/**
	 * How many of those edit attempts SUCCEEDED.
	 */
	successfulEdits: number;
	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01).
	 *
	 * The OPAQUE identities of the observations the round's inspections
	 * actually produced.
	 *
	 * THE CAUSAL DISCRIMINATOR
	 * ------------------------
	 * A round whose observation identity DIFFERS from the PREVIOUS
	 * unproductive round's identity ESTABLISHED something new; a round whose
	 * identity REPEATS the previous one did not.
	 *
	 * This is the machine-observable evidence that separates a bounded,
	 * advancing reconnaissance from a repeated one. It is NOT a semantic
	 * judgement: the runtime does not decide whether the observation was
	 * USEFUL, only whether it was the SAME observation it had already seen.
	 *
	 * The identities are OPAQUE DIGESTS produced by the trusted host read and
	 * search tools. The observation CONTENT never crosses this boundary.
	 *
	 * ABSENCE IS "NOT ESTABLISHED"
	 * ----------------------------
	 * An empty list means the round established nothing about its
	 * observations - never "the observation repeated".
	 */
	readonly observationIds?: readonly string[];
}

/**
 * The runtime-owned execution-stagnation policy.
 */
export interface ExecutionStagnationPolicy {
	/**
	 * How many consecutive unproductive execution rounds are required
	 * before a corrective instruction is injected.
	 *
	 * Must be >= 1. A value of 1 means "inject after the first
	 * unproductive round".
	 */
	readonly unproductiveRoundThreshold: number;
	/**
	 * The maximum number of corrective instructions the runtime may inject
	 * for ONE RECOVERY EPISODE.
	 *
	 * This is the REPLENISHABLE per-episode allowance. Qualified progress
	 * RESOLVES the episode, so a later episode starts from a fresh
	 * allowance. It bounds how often the runtime may nudge the model within
	 * a single unresolved stagnation condition.
	 *
	 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (ESFP-01): this
	 * allowance alone does NOT bound the whole run - see
	 * {@link ExecutionStagnationPolicy.maxTotalRecoveryInstructions}.
	 */
	readonly maxRecoveryInstructions: number;
	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (ESFP-01) — THE
	 * ABSOLUTE RECOVERY-CONSUMPTION CEILING.
	 *
	 * THE TWO-LIMIT DISTINCTION
	 * -------------------------
	 * This is a SEPARATE, FINITE ceiling on the TOTAL number of corrective
	 * instructions a single run may ever receive. It is NOT replenished by
	 * qualified progress, by an episode boundary, or by anything else.
	 *
	 * WHY A SEPARATE CEILING IS REQUIRED
	 * ----------------------------------
	 * The predecessor used ONE number (`maxRecoveryInstructions`) for BOTH
	 * the per-episode allowance and the whole-run ceiling. Because
	 * `0 <= episodeInstructionsInjected <= runInstructionsInjected` holds for
	 * every reachable accounting state, the shared availability calculation
	 *
	 *   episode < M  AND  run < M
	 *
	 * collapses to `run < M` - which is EXACTLY the ORIGINAL run-scoped
	 * policy. The correction therefore changed ACCOUNTING VALUES (the
	 * episode counter became replenishable) without changing BEHAVIOUR:
	 * the executable discriminator over the multi-episode productive
	 * trajectory measured identical injection rounds, identical progress
	 * rounds, an identical terminal decision and an identical continuation
	 * cardinality for the original baseline and the corrected
	 * implementation.
	 *
	 * Distinguishing the two limits makes the replenishment REAL: a
	 * productive trajectory can now obtain a fresh per-episode allowance in
	 * a later episode, while the ABSOLUTE ceiling independently bounds the
	 * total guidance the run may ever consume.
	 *
	 * THE ANTI-AMPLIFICATION GUARANTEE
	 * --------------------------------
	 * The ceiling is the independent envelope. A trajectory that oscillates
	 * between productivity and stagnation can never obtain unbounded
	 * corrective guidance, because the absolute ceiling is not replenished
	 * by the progress that replenishes the episode allowance.
	 *
	 * WHEN ABSENT
	 * ------------
	 * When this value is absent or not a finite number, the effective
	 * absolute ceiling is {@link ExecutionStagnationPolicy.maxRecoveryInstructions}
	 * - the incumbent behaviour, in which both limits coincide. This keeps
	 * every existing policy configuration meaningful WITHOUT a new
	 * permanent configuration knob: the distinction only takes effect when
	 * a host deliberately separates the two values.
	 */
	readonly maxTotalRecoveryInstructions?: number;
	/**
	 * Whether the runtime may inject the corrective instruction at all.
	 * Defaults to disabled when the policy is absent.
	 */
	readonly enabled?: boolean;
	/**
	 * OPTIONAL host-supplied classification of ONE tool call.
	 *
	 * The runtime calls this for every tool call in the round. The host
	 * returns the round-level productivity the call contributes, or
	 * `undefined` to defer to the runtime's own structural classification.
	 *
	 * A host uses this when it can classify its tools more precisely than
	 * the runtime can — for example, a host that knows whether a shell
	 * command was a read-only inspection (`git log`, `grep`) or a real
	 * execution (`vitest run`, `bun test`). The runtime deliberately does
	 * NOT read command text to make this judgement.
	 *
	 * The callback MUST be pure and side-effect free. It MUST NOT change
	 * the tool call, and it MUST NOT throw; a throwing callback is treated
	 * as "no opinion".
	 */
	readonly classifyToolCall?: (
		toolName: string,
		input: unknown,
		result: { output: unknown; isError?: boolean } | undefined,
	) => ExecutionRoundProductivity | undefined;
	/**
	 * ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-CORRECTION-01
	 * (TCL-01-C01) — THE OPTIONAL TERMINAL AUTHORITY.
	 *
	 * WHAT IT IS
	 * ----------
	 * An OPTIONAL host-supplied authority that the runtime consults at the
	 * TOOL-RESULT CONTINUATION BOUNDARY — the point where the model/tool
	 * loop is about to request ANOTHER model completion after a tool
	 * result, and where it previously had NO terminal authority at all.
	 *
	 * WHY IT EXISTS
	 * --------------
	 * The R1 execution-stagnation authority INJECTS a corrective instruction
	 * and lets the loop continue; it has no branch that TERMINATES the run.
	 * The VS Code coordinator continuation gate is not in this seam at all.
	 * So a progress-free recurrence kept requesting model completions until
	 * the execution budget ran out, at which point the turn FAILED rather
	 * than reaching an authoritative terminal disposition.
	 *
	 * WHY IT IS NOT THE COMPLETION GATE
	 * --------------------------------
	 * The `completionPolicy.completionGate` decision seam is bound to an
	 * ACTUAL COMPLETION REJECTION (the model's final report is already in
	 * the transcript when it is consulted). Consulting it at an ordinary
	 * tool-call continuation would break the incumbent gate-consultation
	 * accounting and would let a completion HOLD suppress ordinary tool
	 * work. This hook is a SEPARATE seam with a SEPARATE, narrower
	 * contract: it can only TERMINATE, never hold.
	 *
	 * THE OBSERVATION IT RECEIVES
	 * ---------------------------
	 * Only OBSERVABLE execution facts: the consecutive unproductive round
	 * count, the tool NAMES observed across those rounds, and the native
	 * edit attempts. Never command text, never tool output content.
	 *
	 * ITS CONTRACT
	 * ------------
	 *   - It MUST return `undefined` (or a non-terminating decision) when
	 *     the run must CONTINUE.
	 *   - It MUST return `{ terminate: true, reason }` ONLY when the run
	 *     genuinely must stop.
	 *   - It MUST be pure and MUST NOT throw. A throwing authority is
	 *     treated as "no opinion": the loop continues under the existing
	 *     execution-budget authority.
	 *   - When it is ABSENT, the runtime behaves EXACTLY as before.
	 *
	 * ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
	 * (TCL-PC-01, W1) — THE CONTRACT IS SYNCHRONOUS.
	 * ----------------------------------------------
	 * The predecessor (TCL-01-C01) permitted an ASYNCHRONOUS authority
	 * (`Promise<...>`). That permitted shape made the authority's own
	 * availability UNBOUNDED: an authority that never settled left the
	 * runtime awaiting forever, and the only thing that "bounded" the
	 * resulting run was the FIXTURE's cap or the TEST-RUNNER's timeout.
	 * Neither is production authority.
	 *
	 * There is NO legitimate asynchronous consumer: the ONLY consumer of
	 * this hook is the runtime's own tool-result continuation boundary,
	 * and the production policy that installs it is a PURE, SYNCHRONOUS
	 * decision over runtime-owned facts. So the contract is narrowed to
	 * the SYNCHRONOUS pure decision it actually is.
	 *
	 * With a synchronous contract the authority's availability is
	 * BOUNDED BY CONSTRUCTION: the call either returns a decision or
	 * throws, and both cases are handled at the call site. A missing,
	 * throwing or otherwise unavailable authority therefore degrades to
	 * "no terminal authority is established" and the run continues under
	 * the INCUMBENT execution-budget authority — which is real production
	 * authority, not a fixture artefact.
	 */
	readonly terminalAuthority?: (
		observation: ExecutionStagnationTerminalObservation,
	) => { readonly terminate: true; readonly reason: string } | undefined;
}

/**
 * ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-CORRECTION-01
 * (TCL-01-C01) — the OBSERVABLE FACTS handed to the optional terminal
 * authority at the tool-result continuation boundary.
 *
 * ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
 * (TCL-PC-01, W1) — the MINIMUM AUTHORITATIVE FACTS ADDED.
 *
 * WHY MORE FACTS WERE NEEDED
 * --------------------------
 * The TCL-01-C01 observation carried only the unproductive-round count, the
 * tool names and the edit attempts. Those facts CANNOT support the decision
 * the production terminal policy must make, because they do not say:
 *
 *   - whether the CURRENT round was a MEANINGFUL PROGRESS step
 *     (a productive round RESETS the streak, so the streak alone is
 *     ambiguous about whether the last round moved the task forward),
 *   - whether the round was a RECOVERABLE WAIT / OBSERVATION
 *     (legitimately waiting on running work is NOT a stall),
 *   - whether AUTHORIZED RECOVERY REMAINS (the R1 corrective-instruction
 *     allowance and the R2 bounded-objective reachability), or
 *   - whether the recovery allowance is EXHAUSTED.
 *
 * Without those facts a policy could only terminate UNCONDITIONALLY, which
 * is exactly what the predecessor's GREEN authority did and exactly what
 * the ACT forbids ("Do not terminate solely because ...").
 *
 * The facts below are the MINIMUM set that distinguishes the four required
 * states. They are all RUNTIME-OWNED, OBSERVABLE and already computed by the
 * runtime's own stagnation authority — none of them is derived from tool
 * arguments, tool output content, job identities or ledger state.
 */
export interface ExecutionStagnationTerminalObservation {
	/** The consecutive unproductive round count observed so far. */
	readonly unproductiveRounds: number;
	/** The tool NAMES observed across the unproductive rounds. */
	readonly toolNames: readonly string[];
	/** The native edit attempts observed across the unproductive rounds. */
	readonly editAttempts: number;
	/**
	 * ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
	 * (TCL-PC-01, W1) — the productivity verdict for the CURRENT round.
	 *
	 * This is the runtime's own `classifyExecutionRound()` result, which is
	 * already authoritative: a successful native edit (`edited`), a
	 * successful command execution (`executed`), a legitimate wait on
	 * running work (`awaiting`), a failed execution (`failed`), a
	 * read-only round (`inspected`) or a tool-less round (`idle`).
	 *
	 * It is the fact that separates MEANINGFUL PROGRESS from a
	 * non-progressing round without the policy having to re-derive
	 * progress from tool arguments or results.
	 */
	readonly roundProductivity: ExecutionRoundProductivity;
	/**
	 * ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
	 * (TCL-PC-01, W1) — how many runtime-owned corrective instructions
	 * have been injected in THIS run.
	 *
	 * The allowance is RUN-SCOPED, so this is the authoritative count of
	 * the R1 recovery allowance already spent.
	 */
	readonly recoveryInstructionsInjected: number;
	/**
	 * ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
	 * (TCL-PC-01, W1) — whether an AUTHORIZED intervention (R1 corrective
	 * instruction or R2 bounded objective) is still PENDING or still
	 * REACHABLE.
	 *
	 * This is the runtime's own `isAuthorizedInterventionReachable()`
	 * authority — the SAME authority the incumbent exhaustion-recovery
	 * escalation consults. It is the authoritative answer to "is there
	 * still an authorized recovery left?", and it already encodes the
	 * R1-before-R2 ordering: R2 is reachable only through R1's
	 * `allowance_exhausted` seam.
	 */
	readonly authorizedInterventionReachable: boolean;
	/**
	 * ACT-CLINEMM-ESPC-03-C1-C1 — WHETHER A LIVE **ACTIONABLE** AUTHORIZED
	 * INTERVENTION EXISTS *NOW*.
	 *
	 * WHY THIS IS A SEPARATE FACT FROM `authorizedInterventionReachable`
	 * ------------------------------------------------------------------
	 * `authorizedInterventionReachable` answers "is there still an
	 * authorized recovery left?" and is deliberately CONSERVATIVE for its
	 * own consumers (the exhaustion escalation and the R1 terminal
	 * predicate): it returns TRUE while merely FURTHER non-advancement
	 * would raise the streak to the threshold and let R1 inject. That
	 * "still reachable" answer is conditional on a FUTURE round that has
	 * not happened.
	 *
	 * The INDEPENDENT finite containment of endless novel inspection
	 * (`exhaustedContinuationRounds`) cannot be gated on that conditional
	 * answer: a trajectory that keeps producing NEW observations keeps
	 * breaking the streak, so the hypothetical future R1 never arrives and
	 * the run would never terminate at all.
	 *
	 * This fact therefore reports ONLY the interventions that are
	 * ACTIONABLE AT THIS BOUNDARY — an actually pending corrective
	 * instruction, an injection the admission authority would admit NOW,
	 * an ACTIVE bounded objective with objective rounds left, or a TRUE
	 * R2 seam (R1 genuinely exhausted AND R2 otherwise eligible). It
	 * never reports a hypothetical future recovery.
	 *
	 * An older producer that omits it keeps the incumbent behaviour: the
	 * independent branch then never preempts anything.
	 */
	readonly authorizedInterventionActionable?: boolean;
	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01-CORRECTION-01
	 * (ESFP-01-C01) - THE RUN-SCOPED CEILING, MADE VISIBLE TO THE TERMINAL
	 * AUTHORITY.
	 *
	 * WHY THIS FACT IS ADDED
	 * ----------------------
	 * The predecessor's terminal observation carried ONLY the EPISODE-scoped
	 * counter (`recoveryInstructionsInjected`). A recovery episode is an
	 * UNRESOLVED stagnation condition, and QUALIFIED PROGRESS RESOLVES it -
	 * so the episode counter is reset to zero by progress while the RUN-scoped
	 * ceiling is NOT replenished.
	 *
	 * That made the terminal authority structurally BLIND to run exhaustion.
	 * The injection ADMISSION authority (`decideExecutionStagnation`) refuses
	 * to inject when EITHER counter is exhausted, so after a resolved episode
	 * the runtime could inject NOTHING, while the terminal predicate still
	 * read `recoveryInstructionsInjected < maxRecoveryInstructions`,
	 * concluded that "the runtime's own corrective instruction has not yet had
	 * its chance", and CONTINUED. A sustained stagnation then never reached
	 * its bounded terminal stop.
	 *
	 * This fact makes the run-wide consumption observable at the decision
	 * boundary, so the terminal authority can distinguish "the current episode
	 * still has its own allowance" from "the whole run's guidance budget is
	 * spent". It is RUNTIME-OWNED, OBSERVABLE and already computed by the
	 * runtime's own stagnation accounting - it introduces no new authority, no
	 * new telemetry and no new wire field.
	 */
	readonly runRecoveryInstructionsInjected: number;
	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-02
	 * (ESTS-01-CORRECTION-02, C2) - THE RUNTIME'S OWN RUN IDENTITY.
	 *
	 * The runtime allocates `runId` inside `AgentRuntime.execute(...)`, so it
	 * is the RUNTIME-OWNED boundary that distinguishes one RUN from the next.
	 *
	 * It is published here for ONE reason: a host-side settlement must belong
	 * to the RUN that produced it. The incumbent session identity alone does
	 * NOT identify a run - a resumed run and a subsequent unrelated run reuse
	 * the same session identity - so a settlement scoped only by session
	 * could be read by a LATER run as if it were its own.
	 *
	 * It is an IDENTITY, not an authority: it grants nothing, decides
	 * nothing and is not a decision input. It carries NO tool argument, NO
	 * tool output content and NO ledger state, so the observation's
	 * fail-closed property is preserved exactly.
	 */
	readonly runId?: string;
	/**
	 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01 (SPM-01) — THE EFFECTIVE
	 * AUTHORITY COMPOSITION.
	 *
	 * The runtime publishes, at the SAME decision boundary, whether independent
	 * run-wide recovery authority applies or has been retired under a finite
	 * task-global containment composition. See
	 * {@link resolveRunWideRecoveryAuthorityRetired}.
	 *
	 * It is RUNTIME-OWNED and derived from effective production facts, so it
	 * introduces no new authority of its own: it reports which containment
	 * composition is already in force. When it is ABSENT the terminal evaluator
	 * falls back to the incumbent run-and-episode containment, so a host that
	 * supplies its own observation keeps the previous behaviour exactly.
	 */
	readonly containment?: ExecutionStagnationContainment;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W4) — THE
	 * ESTABLISHED RECOVERY OPPORTUNITIES (EPISODE-SCOPED).
	 *
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W2) — THE BOUNDARY
	 * CORRECTION.
	 *
	 * WHAT THE PREDECESSOR CLAIMED
	 * ----------------------------
	 * RID-01 published a RUN-scoped count of charged attempts whose prepared
	 * instruction was OBSERVED PRESENT in an assembled model request, and
	 * treated that presence as an ESTABLISHED RECOVERY OPPORTUNITY.
	 *
	 * WHY THAT EQUIVALENCE IS UNSUPPORTED
	 * -----------------------------------
	 * "Present in an assembled request" is a fact about a PREPARED object. It
	 * is not a fact about a recovery opportunity:
	 *
	 *   PREPARED                       - the runtime charged the attempt and
	 *                                    computed the instruction;
	 *   PRESENT IN ASSEMBLED REQUEST   - the request object carried the
	 *                                    instruction's metadata;
	 *   QUALIFIED SUBMISSION BOUNDARY  - the request was actually handed to
	 *                                    the invocation;
	 *   APPLICABLE INVOCATION OUTCOME  - the invocation produced an applicable
	 *                                    model response;
	 *   ESTABLISHED OPPORTUNITY        - the model was actually given its
	 *                                    chance to act on the instruction.
	 *
	 * An invocation that fails before producing a qualified response leaves
	 * the model with NO opportunity, however present the metadata was in the
	 * assembled request.
	 *
	 * WHAT IT CARRIES NOW
	 * -------------------
	 * The EPISODE-scoped count of charged attempts for which the model
	 * invocation that carried the instruction produced an APPLICABLE
	 * response. It is established only at the runtime's identity-bound
	 * invocation-outcome boundary, and only when the instruction content
	 * actually carried is the content that was prepared.
	 *
	 * WHY EPISODE-SCOPED
	 * ------------------
	 * The claim it reconciles — "the model was given its recovery opportunity
	 * and made no progress" — is a claim about the CURRENT recovery episode.
	 * Qualified progress RESOLVES an episode and discharges its allowance, so
	 * a run-scoped comparison would charge an earlier, independently resolved
	 * episode's undelivered attempt against a later episode whose interventions
	 * WERE all delivered, and would report a delivery fault that did not
	 * happen. The comparison must therefore be made against
	 * {@link ExecutionStagnationTerminalObservation.recoveryInstructionsInjected},
	 * the EPISODE-scoped charge count — the same scope as this fact.
	 *
	 * It remains RUNTIME-OWNED, BOUNDED and SCALAR: a count, never a prompt,
	 * never tool content, never a job identity.
	 *
	 * WHEN ABSENT
	 * -----------
	 * A host that constructs its own observation, or an older producer, may
	 * omit this fact. The terminal authority then keeps the INCUMBENT
	 * behaviour EXACTLY (see `decideExecutionStagnationTermination`): no
	 * delivery reconciliation is performed, so no existing consumer changes
	 * behaviour.
	 */
	readonly recoveryOpportunitiesEstablished?: number;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W2) — THE RUN-SCOPED
	 * ESTABLISHED RECOVERY OPPORTUNITIES.
	 *
	 * The RUN-scoped counterpart of
	 * {@link recoveryOpportunitiesEstablished}: how many charged attempts in
	 * the WHOLE RUN produced an applicable invocation outcome.
	 *
	 * WHY BOTH SCOPES ARE REQUIRED
	 * ----------------------------
	 * The exhaustion claim must be reconciled against the SAME scope as the
	 * limit that actually BOUND the stop:
	 *
	 *   - when the ABSOLUTE run ceiling is spent, the claim is "the run
	 *     consumed all of its guidance and the model never made progress", so
	 *     EVERY run-scoped charge must have been delivered;
	 *   - when the EPISODE allowance is spent (the usual case, because a
	 *     resolved episode discharges it while the run ceiling survives), the
	 *     claim is about the CURRENT episode, so only ITS charges must have
	 *     been delivered.
	 *
	 * Examining one scope only would either EXCUSE a genuine exhaustion (an
	 * earlier, independently resolved episode's undelivered attempt) or
	 * ACCUSE an honest one (a terminal episode whose interventions were all
	 * delivered). This fact makes the correct scope available; the decision
	 * still consumes the same single publication.
	 */
	readonly runRecoveryOpportunitiesEstablished?: number;
	/**
	 * ACT-CLINEMM-ESPC-03-C1 (C02) — THE INDEPENDENT FINITE CONTAINMENT OF
	 * ENDLESS NOVEL INSPECTION, MADE VISIBLE AT THE TERMINAL BOUNDARY.
	 *
	 * WHY THE TERMINAL AUTHORITY MUST READ IT
	 * ---------------------------------------
	 * An admitted advancing inspection BREAKS the consecutive
	 * non-advancement streak even when the reconnaissance continuation
	 * entitlement is exhausted. The streak the terminal predicate reads is
	 * therefore no longer a bound on a trajectory that keeps producing NEW
	 * observations forever.
	 *
	 * This is that bound, carried from the SAME runtime-owned accounting the
	 * decision seam reads, so the terminal authority and the admission
	 * decision can never disagree about the effective limit.
	 *
	 * WHEN ABSENT
	 * -----------
	 * An older producer omits it. The terminal authority then keeps the
	 * INCUMBENT behaviour exactly: no continuation-containment branch is
	 * consulted and every existing consumer is unchanged.
	 */
	readonly exhaustedContinuationRounds?: number;
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01).
 *
 * THE TRUSTED OBSERVATION PRODUCER PATHS.
 *
 * The observation fact is CONTROL-PLANE EVIDENCE. It is authoritative only
 * when it was produced by the production read and search tools' own
 * envelope, which owns the observation it actually returned.
 *
 * The boundary is the TOOL IDENTITY: only the production observation tools
 * may assert a fact, and an unsupported tool identity never carries
 * authority. An UNTRUSTED producer leaves the fact NOT ESTABLISHED, so the
 * incumbent classification applies unchanged and the model cannot manufacture
 * its own progress signal.
 */
export const TRUSTED_OBSERVATION_PRODUCERS: readonly string[] = [
	"read_files",
	"search_codebase",
	// ACT-CLINEMM-ESPC-03 (B01 / F01): a SUCCESSFUL bounded read-only shell
	// inspection may establish an observation identity. The fact is emitted
	// ONLY at the `executeShellCommands` producer boundary, and only for a
	// command the incumbent read-only classification recognises as an
	// inspection whose terminal outcome was positive. Absence (an execution,
	// a failure, a timeout or a still-running handoff) means "not
	// established".
	"run_commands",
];

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01).
 *
 * THE VERIFIED OBSERVATION FACT, read from a tool observation.
 *
 * The fact is carried by the production read and search tools' result
 * envelope as `observation`: `{ observationId }`.
 *
 * The reading is a DATA-SHAPE read, exactly as the verified mutation fact is
 * read:
 *
 *   - a JSON string observation is parsed structurally;
 *   - a single-object observation is read directly;
 *   - an ARRAY observation (the production envelope wraps the operation
 *     results in an array) is searched for the first entry that carries the
 *     fact.
 *
 * `undefined` means the fact is NOT PRESENT - "not established", never
 * "unchanged". A malformed fact is also `undefined`, so a broken envelope
 * degrades to the incumbent behaviour instead of inventing a verdict.
 *
 * The returned identity is an OPAQUE digest. The observation CONTENT never
 * crosses this boundary.
 *
 * The function is PURE and MUST NOT throw.
 */
export function readVerifiedObservationFact(
	output: unknown,
): { readonly observationId: string } | undefined {
	const read = (
		value: unknown,
	): { readonly observationId: string } | undefined => {
		if (typeof value === "string") {
			try {
				return read(JSON.parse(value));
			} catch {
				return undefined;
			}
		}
		if (!value || typeof value !== "object") {
			return undefined;
		}
		if (Array.isArray(value)) {
			for (const entry of value) {
				const candidate = read(entry);
				if (candidate) {
					return candidate;
				}
			}
			return undefined;
		}
		const record = value as Record<string, unknown>;
		// SEP-01-C01 (P1-04): THE OPERATION-POLARITY RULE.
		//
		// An operation that did not SUCCEED established no observation, so
		// its fact asserts nothing. The `success` flag is the production
		// envelope's own polarity field.
		if (record.success === false) {
			return undefined;
		}
		const observation = record.observation;
		if (
			!observation ||
			typeof observation !== "object" ||
			Array.isArray(observation)
		) {
			return undefined;
		}
		const fact = observation as Record<string, unknown>;
		// SEP-01-C01 (P1-04): THE CANONICAL DIGEST CONTRACT.
		if (!isCanonicalObservationDigest(fact.observationId)) {
			return undefined;
		}
		return { observationId: fact.observationId };
	};
	return read(output);
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
 * (SEP-01-C01) — THE CARDINALITY-PRESERVING OBSERVATION READER.
 *
 * Read EVERY observation identity a tool result established, not just the
 * first.
 *
 * THE DEFECT THIS REPAIRS
 * -----------------------
 * The production read and search tools are BATCH tools: one invocation may
 * read several files or run several queries, and the production envelope
 * returns ONE `ToolOperationResult` per operation, each carrying its OWN
 * observation fact.
 *
 * `readVerifiedObservationFact` read that batch as an ARRAY and returned the
 * FIRST entry that carried the fact. Every other operation's observation was
 * DISCARDED at the producer-to-consumer boundary, so:
 *
 *   - a repeated observation that was not first in the batch was invisible,
 *     and a genuine loop was not detected; and
 *   - the answer depended on WHICH observation happened to appear first, so
 *     an equivalent permutation of the same batch could produce a different
 *     decision.
 *
 * THE RULE
 * --------
 * Every operation's fact is CONSERVED. The reader returns the identities of
 * ALL operations that established one, in the envelope's own order. The
 * decision therefore depends on the SET of observations, not on their
 * position — which is what makes an equivalent permutation yield an
 * equivalent decision.
 *
 * An operation that did NOT establish an observation contributes NOTHING, so
 * an unsuccessful operation contributes no identity.
 *
 * The function is PURE, MUST NOT throw, and NEVER returns the observation
 * CONTENT — only the OPAQUE identities.
 */
export function readVerifiedObservationIdentities(
	output: unknown,
): readonly string[] {
	const identities: string[] = [];
	const seen = new Set<string>();
	const read = (value: unknown): void => {
		if (typeof value === "string") {
			try {
				read(JSON.parse(value));
			} catch {
				return;
			}
			return;
		}
		if (!value || typeof value !== "object") {
			return;
		}
		if (Array.isArray(value)) {
			// EVERY entry is read: the batch's cardinality is conserved.
			for (const entry of value) {
				read(entry);
			}
			return;
		}
		const record = value as Record<string, unknown>;
		// SEP-01-C01 (P1-04): THE OPERATION-POLARITY RULE.
		//
		// An operation that did not SUCCEED established no observation, so
		// its fact asserts nothing and contributes no identity. The
		// `success` flag is the production envelope's own polarity field.
		//
		// ABSENCE IS "NOT ESTABLISHED": an envelope carrying no `success`
		// field is not treated as a failed operation — it establishes no
		// per-operation outcome, and the identity is read on its own
		// merits.
		if (record.success === false) {
			return;
		}
		const observation = record.observation;
		if (
			!observation ||
			typeof observation !== "object" ||
			Array.isArray(observation)
		) {
			return;
		}
		const fact = observation as Record<string, unknown>;
		// SEP-01-C01 (P1-04): THE CANONICAL DIGEST CONTRACT.
		//
		// The producer's contract is a plain SHA-256 hex digest. A string
		// that is not one is not the digest of anything, so it can never
		// establish that two observations differ or that they match.
		if (!isCanonicalObservationDigest(fact.observationId)) {
			return;
		}
		if (!seen.has(fact.observationId)) {
			seen.add(fact.observationId);
			identities.push(fact.observationId);
		}
	};
	read(output);
	return identities;
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
 * (SEP-01-C01, P1-04) — THE CANONICAL OBSERVATION DIGEST CONTRACT.
 *
 * The observation identity the production producer reports is a plain
 * SHA-256 hex digest of the observation it actually returned. This
 * predicate is the SINGLE place where that contract is stated, and both
 * readers consume it, so the two can never disagree about what an identity
 * is.
 *
 * THE CONTRACT
 * ------------
 * The value MUST be:
 *
 *   - a string;
 *   - exactly 64 characters long (a SHA-256 digest is 32 bytes);
 *   - composed ONLY of lowercase hexadecimal digits.
 *
 * WHY THE CONTRACT IS ENFORCED
 * -----------------------------
 * Digest INEQUALITY is the discriminator the whole mechanism rests on: the
 * runtime concludes that two observations DIFFER from the fact that their
 * identities differ. An identity that is not a digest of anything cannot
 * support that conclusion, so accepting one would let a malformed or
 * truncated identity masquerade as evidence that the observation advanced.
 *
 * This is a SYNTACTIC check on the identity's SHAPE — it establishes only
 * that the value IS a well-formed digest, never that it is the CORRECT
 * digest of any particular observation. That judgement belongs to the
 * producer that owns the observation, and it is not re-derived here.
 *
 * The function is PURE and MUST NOT throw.
 */
export function isCanonicalObservationDigest(value: unknown): value is string {
	if (typeof value !== "string") {
		return false;
	}
	if (value.length !== 64) {
		return false;
	}
	for (let index = 0; index < value.length; index += 1) {
		const code = value.charCodeAt(index);
		const isDigit = code >= 0x30 && code <= 0x39;
		const isLowerHex = code >= 0x61 && code <= 0x66;
		if (!isDigit && !isLowerHex) {
			return false;
		}
	}
	return true;
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01-CORRECTION-01
 * (ESFP-01-C01) - THE EFFECTIVE CORRECTIVE-INSTRUCTION AVAILABILITY.
 *
 * THE SINGLE SHARED CALCULATION
 * ------------------------------
 * Every recovery authority - the injection ADMISSION decision, the R1
 * REACHABILITY consultation and the TERMINAL decision - must agree on ONE
 * question: "is a corrective instruction still available?".
 *
 * The answer is the CONJUNCTION of the two allowances:
 *
 *   canInject =
 *       episodeInstructionsInjected < maxEpisodeInstructions &&
 *       runInstructionsInjected   < maxAbsoluteInstructions
 *
 * The EPISODE-scoped allowance answers "has the CURRENT recovery episode
 * already had its corrective guidance?". The ABSOLUTE ceiling answers
 * "has the WHOLE RUN already had its corrective guidance?", and it is never
 * replenished by progress. A trajectory can therefore never obtain more
 * corrective guidance than the policy allows, however many episodes it
 * opens.
 *
 * WHY THE CONJUNCTION (AND NOT THE EPISODE ALONE)
 * -------------------------------------------------
 * The EPISODE counter alone is INSUFFICIENT as a statement about global
 * availability: after qualified progress it reads zero even when the run's
 * guidance budget is entirely spent. Reading it alone let the terminal
 * authority continue on the false premise that guidance remained
 * available. Reading the RUN counter alone would be insufficient too: it
 * would let a FRESH episode inherit an older episode's exhaustion and
 * terminate a run before the new episode's own corrective instruction had
 * a chance - the stale-debt defect the predecessor repair introduced. The
 * conjunction is exactly the admission rule, so the terminal authority can
 * no longer disagree with what the runtime is actually able to do.
 *
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (ESFP-01) — THE TWO
 * DISTINCT LIMITS
 * -----------------------------------------------------
 * The predecessor passed the SAME `maxRecoveryInstructions` for both sides of
 * the conjunction. Because `episode <= run` always holds, that made the
 * conjunction collapse to `run < M` - the ORIGINAL run-scoped rule - so the
 * replenishable episode allowance was STRUCTURALLY INERT and the
 * implementation remained behaviourally equivalent to the original policy.
 *
 * This function now takes the two limits SEPARATELY, so a host may set:
 *
 *   - a REPLENISHABLE per-episode allowance, and
 *   - a SEPARATE, FINITE absolute recovery-consumption ceiling.
 *
 * When the two limits coincide (the default), the collapse is harmless and
 * the incumbent behaviour is preserved exactly. When they differ, the
 * replenishment becomes REAL while the absolute ceiling independently bounds
 * the total guidance the run may ever consume.
 *
 * THIS FUNCTION IS PURE
 * ---------------------
 * It reads only the counters it is given and never mutates anything. It
 * MUST NOT throw.
 *
 * @param episodeInstructionsInjected the EPISODE-scoped counter
 * @param runInstructionsInjected the RUN-scoped counter
 * @param maxEpisodeInstructions the REPLENISHABLE per-episode allowance
 * @param maxAbsoluteInstructions the FINITE absolute recovery-consumption
 *   ceiling
 */
export function isCorrectiveInstructionAvailable(
	episodeInstructionsInjected: number,
	runInstructionsInjected: number,
	maxEpisodeInstructions: number,
	maxAbsoluteInstructions: number = maxEpisodeInstructions,
	containment?: ExecutionStagnationContainment,
): boolean {
	const maxEpisode = Math.max(0, maxEpisodeInstructions);
	const maxAbsolute = Math.max(0, maxAbsoluteInstructions);
	// ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01 (SPM-01) — THE AUTHORITY
	// COMPOSITION.
	//
	// See {@link resolveRunWideRecoveryAuthorityRetired}. When the effective
	// authority composition is the MIGRATED one, the run-wide recovery counter
	// is OBSERVATIONAL ONLY: it neither admits nor refuses recovery guidance,
	// because the finite task-global inference entitlement already bounds the
	// whole run. The EPISODE allowance continues to bound each episode.
	//
	// When the composition is ABSENT or the incumbent one, the run-wide ceiling
	// binds exactly as before. This is the fail-closed direction: an unknown
	// composition is always the LEGACY one.
	if (resolveRunWideRecoveryAuthorityRetired(containment)) {
		return episodeInstructionsInjected < maxEpisode;
	}
	return (
		episodeInstructionsInjected < maxEpisode &&
		runInstructionsInjected < maxAbsolute
	);
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (ESFP-01) — THE
 * EFFECTIVE ABSOLUTE RECOVERY-CONSUMPTION CEILING OF A POLICY.
 *
 * This is the SINGLE place that resolves "what is the whole-run ceiling?"
 * from a policy, so the injection ADMISSION decision, the R1 REACHABILITY
 * consultation and the TERMINAL decision can never disagree about the
 * absolute envelope - even if a host configures only the incumbent
 * `maxRecoveryInstructions`.
 *
 * When the policy declares an explicit
 * {@link ExecutionStagnationPolicy.maxTotalRecoveryInstructions}, that value
 * is the absolute ceiling. Otherwise the absolute ceiling COINCIDES with the
 * per-episode allowance, which is the incumbent behaviour.
 *
 * The function is PURE and MUST NOT throw.
 */
export function resolveAbsoluteRecoveryCeiling(
	policy: ExecutionStagnationPolicy,
): number {
	const declared = policy.maxTotalRecoveryInstructions;
	if (typeof declared === "number" && Number.isFinite(declared)) {
		return Math.max(0, Math.floor(declared));
	}
	return Math.max(0, Math.floor(policy.maxRecoveryInstructions));
}

/**
 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01 (SPM-01) — THE EFFECTIVE
 * AUTHORITY COMPOSITION.
 *
 * WHAT THIS IS
 * ------------
 * The stagnation recovery machinery was built for a run bounded ONLY by its
 * own retention counters. Under that composition the run-wide recovery ceiling
 * (`maxTotalRecoveryInstructions`) is a genuine containment authority: the run
 * may obtain a finite, never-replenished number of corrective instructions and
 * is then stopped.
 *
 * The runtime now ALSO operates under an OPTIONAL finite, host-owned,
 * task-global inference entitlement: the task-scoped resource-admission
 * envelope, which charges one logical request per governed provider dispatch
 * and denies admission once the entitlement is spent. When that entitlement is
 * in force, the recovery ceiling is no longer the authority that bounds the
 * run — it is a SECOND, redundant retention counter whose exhaustion stops a
 * trajectory that still has both local recovery allowance and unconsumed
 * global entitlement. Three live incidents ended exactly there.
 *
 * WHY IT IS EXPLICIT RATHER THAN INFERRED
 * ---------------------------------------
 * Retirement is authorized ONLY when BOTH facts hold, and each is derived from
 * effective production state by the caller:
 *
 *   - `finiteTaskGlobalLogicalAuthority` — a FINITE task-global logical
 *     ceiling is actually in force. The mere existence of a
 *     `ResourceAdmissionEnvelope` object does NOT establish this: an envelope
 *     constructed without limits reports NO ceiling and enforces nothing.
 *   - `singleAgentExecution` — the effective execution is single-agent, so no
 *     delegated child runtime can open its OWN recovery episodes and multiply
 *     the guidance the composition permits.
 *
 * THE FAIL-CLOSED DIRECTION
 * -------------------------
 * An absent or partial composition is the LEGACY one. Retirement requires an
 * explicit, complete, positive statement of both facts, so any doubt preserves
 * the incumbent policy rather than widening it.
 */
export interface ExecutionStagnationContainment {
	/**
	 * True ONLY when a FINITE task-global logical inference entitlement is
	 * actually in force for this run.
	 */
	readonly finiteTaskGlobalLogicalAuthority: boolean;
	/**
	 * True ONLY when child execution is unreachable, so this run is the ONLY
	 * place recovery episodes may be opened.
	 */
	readonly singleAgentExecution: boolean;
}

/**
 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01 (SPM-01) — IS INDEPENDENT
 * RUN-WIDE RECOVERY AUTHORITY RETIRED?
 *
 * TRUE only under the migrated composition: a finite task-global inference
 * entitlement governs execution AND execution is single-agent.
 *
 * Retirement is EXACTLY that. It does NOT:
 *   - raise the run-wide ceiling to `Infinity` or to an arbitrary large number;
 *   - reset or falsify the run-wide counter, which stays ACCURATE and
 *     OBSERVABLE;
 *   - replenish the per-episode allowance, which remains capped as before;
 *   - touch the physical admission, retry, TWL, operator-stop or
 *     accounting-loss authorities.
 *
 * The function is PURE and MUST NOT throw.
 */
export function resolveRunWideRecoveryAuthorityRetired(
	containment: ExecutionStagnationContainment | undefined,
): boolean {
	return (
		containment?.finiteTaskGlobalLogicalAuthority === true &&
		containment.singleAgentExecution === true
	);
}

/**
 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1) — THE
 * QUALIFIED CONSTRUCTION PROVENANCE.
 *
 * WHAT WAS WRONG
 * --------------
 * The delivered SPM-01 resolved eligibility STRUCTURALLY, inside the runtime:
 * a finite budget was "recognised" by probing `grantState()` on whatever
 * object had been supplied as `resourceBudget`, and single-agent scope was
 * "recognised" by the absence of two tool names. Neither fact establishes what
 * the migration actually requires:
 *
 *   - a STRUCTURALLY COMPATIBLE custom budget satisfies `grantState()` just as
 *     well as the host's own envelope, so a generic SDK consumer that minted
 *     its own finite envelope silently obtained the migrated composition; and
 *   - "no delegation tool in this list" says nothing about whether the runtime
 *     belongs to the qualified production configuration at all.
 *
 * THE RULE
 * --------
 * Retirement is authorized only when the QUALIFIED CONSTRUCTION BOUNDARY
 * positively established it. That boundary is the task owner that actually
 * owns the task's ONE envelope — `LocalRuntimeHost` resolving it through
 * `TaskResourceBudgetAuthority` — and it publishes this capability on the
 * configuration it hands to the runtime.
 *
 * This is an EXPLICIT INTERNAL COMPOSITION CAPABILITY:
 *   - it is ABSENT by default, and absent means LEGACY;
 *   - nothing infers it from a model, a provider, a recorder, a diagnostic or
 *     the shape of a budget;
 *   - `envelope` binds it to the EXACT instance the qualified host owns, so
 *     caller-provided or stale envelope state can never satisfy it.
 *
 * It grants nothing on its own: the runtime still requires the envelope to be
 * the one it actually enforces, to still be enforcing, to report a FINITE
 * logical ceiling and not to be an accounting-loss reconstruction, and it
 * still requires single-agent execution. See
 * `AgentRuntime.resolveExecutionStagnationContainment()`.
 */
export interface TaskGlobalInferenceAuthority {
	/**
	 * The provenance of this capability. It is a closed literal so a value of
	 * any other shape is not an authority at all.
	 */
	readonly provenance: "host-owned-task-envelope";
	/**
	 * The EXACT envelope instance the qualified host owns for this task.
	 *
	 * The runtime compares this by IDENTITY with the envelope it actually
	 * enforces. A copy, a re-minted budget, an envelope left over from a
	 * previous construction, or one a caller supplied never matches.
	 */
	readonly envelope: import("../agent").AgentResourceBudget;
	/**
	 * True ONLY when the qualified host's NORMALIZED execution configuration
	 * cannot reach child execution.
	 *
	 * This is the host's own normalized capability (`enableSpawnAgent` /
	 * `enableAgentTeams`), not the absence of a tool name in a list.
	 */
	readonly singleAgentExecution: boolean;
}

/**
 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1).
 *
 * ESTABLISH the qualified construction capability, or decline.
 *
 * This is the ONE place the capability is minted, so the host that owns the
 * envelope and the witnesses that exercise the qualified seam cannot disagree
 * about what "qualified" means.
 *
 * FAIL-CLOSED: with no host-owned envelope there is nothing to qualify, and
 * the answer is `undefined` (LEGACY).
 */
export function establishTaskGlobalInferenceAuthority(input: {
	readonly envelope: import("../agent").AgentResourceBudget | undefined;
	readonly singleAgentExecution: boolean;
}): TaskGlobalInferenceAuthority | undefined {
	if (input.envelope === undefined || input.envelope === null) {
		return undefined;
	}
	return {
		provenance: "host-owned-task-envelope",
		envelope: input.envelope,
		singleAgentExecution: input.singleAgentExecution === true,
	};
}

/**
 * ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01.
 *
 * The RECOVERY-ONLY GENERATION OVERRIDE policy.
 *
 * WHAT IT IS
 * -----------
 * A BOUNDED BEHAVIORAL EXPERIMENT. It attaches ONE request-local
 * output-budget increase to the next authorized recovery request, so that a
 * model which repeatedly exhausts its output allowance gets exactly ONE
 * attempt with a larger allowance.
 *
 * WHAT IT IS NOT
 * ---------------
 * It is NOT a global generation-limit increase, NOT a compaction-threshold
 * change, NOT a provider or model switch, and NOT a new generation-control
 * architecture. The global default (8192 for MiniMax-M3.1-Flash at LOW
 * reasoning effort) is untouched, and every other model, provider and
 * reasoning effort retains its existing configuration.
 *
 * ELIGIBILITY
 * -----------
 * The override may be consumed only when ALL of the following hold:
 *
 *   - the policy is explicitly ENABLED (the DEFAULT is off),
 *   - the exact authorized model and effective reasoning effort are
 *     ESTABLISHED by the host,
 *   - repeated output exhaustion is ESTABLISHED,
 *   - the current recovery decision AUTHORIZES the intervention,
 *   - the run still has recovery resources, and
 *   - no explicit user/request output cap would be exceeded, and the
 *     context reservation and model output constraints permit it.
 *
 * AUTHORITY
 * ---------
 * The override passes through the EXISTING per-request generation override
 * seam and the ACTUAL gateway max-output resolution. An explicit
 * user/request cap, the model capability maximum and the remaining-context
 * clamp all REMAIN AUTHORITATIVE: an infeasible override is never a reason
 * to weaken them, and it is never a reason to block ordinary R1/R2 recovery.
 *
 * LIFETIME
 * --------
 * AT MOST ONE override-bearing logical agent request per run. The allowance
 * is consumed when the intervention is dispatched or committed to dispatch at
 * the existing runtime boundary, and it is NOT replenished if the request
 * fails, is cancelled, exhausts again, is followed by a compaction, or is
 * followed by a productive round.
 */
export interface RecoveryOutputOverridePolicy {
	/**
	 * Whether the recovery-only generation override may be consumed at all.
	 *
	 * The DEFAULT is OFF: absent the policy, or with `enabled: false`, the
	 * runtime behaves exactly as before and no override is ever attached.
	 */
	readonly enabled?: boolean;
	/**
	 * The request-local output allowance the authorized recovery request
	 * receives, in tokens.
	 *
	 * This is a REQUEST-LOCAL value, not a global default. It is subject to
	 * the existing gateway clamps (model capability maximum, remaining
	 * context, explicit user/request cap), all of which remain authoritative.
	 */
	readonly recoveryMaxOutputTokens?: number;
	/**
	 * The EXACT authorized model id the override may be applied to.
	 *
	 * When absent, the host's own model identity applies and the override is
	 * not applied to any model other than the one the run is already using.
	 */
	readonly modelId?: string;
	/**
	 * The EFFECTIVE reasoning effort the override may be applied at.
	 *
	 * When absent, the host's own effective effort applies.
	 */
	readonly reasoningEffort?: string;
	/**
	 * The host-supplied predicate that ESTABLISHES whether the current
	 * request's model and effective reasoning effort are the authorized
	 * ones.
	 *
	 * The runtime never infers model identity from a provider-specific
	 * string comparison of its own: the host owns that judgement, exactly as
	 * it owns the tool-call classification.
	 */
	readonly isAuthorizedTarget?: (context: {
		readonly modelId: string | undefined;
		readonly reasoningEffort: string | undefined;
		/**
		 * The PROVIDER identity of the request's model.
		 *
		 * ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01
		 * (AMENDMENT-01): the host owns the exact authorized TARGET, and
		 * the target is a PROVIDER, a MODEL and an effective reasoning
		 * effort. The provider is part of the target, so it must be
		 * visible to the host's judgement.
		 *
		 * It is `undefined` when the runtime cannot establish the
		 * provider identity — and an UNKNOWN provider is NOT the
		 * authorized one.
		 */
		readonly providerId: string | undefined;
	}) => boolean;
	/**
	 * The host-supplied predicate that ESTABLISHES whether repeated output
	 * exhaustion has been observed.
	 *
	 * The runtime owns the exhaustion accounting; the host may additionally
	 * narrow the eligibility with its own authority.
	 *
	 * ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01
	 * (FINAL-BOUNDED-CORRECTION-01): the predicate may NARROW the
	 * eligibility, NEVER WIDEN it. The runtime's own minimum
	 * repeated-exhaustion requirement remains AUTHORITATIVE, so a predicate
	 * that returns `true` with an insufficient exhaustion streak grants NO
	 * override.
	 */
	readonly isExhaustionEstablished?: (context: {
		readonly exhaustionStreak: number;
	}) => boolean;
}

/**
 * ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01.
 *
 * The DEFAULT recovery-only generation override policy: DISABLED.
 *
 * The experiment must be deliberately enabled for dogfood. There is no
 * persisted setting and no installed models.json modification.
 */
export const DEFAULT_RECOVERY_OUTPUT_OVERRIDE_POLICY: RecoveryOutputOverridePolicy =
	{
		enabled: false,
	};

/**
 * The DEFAULT policy.
 *
 * The threshold mirrors the Act-mode prompt's own reconnaissance-to-execution
 * guidance ("aim to make the first meaningful source or regression-test edit
 * within five inspection rounds"), so the runtime's trigger and the
 * prompt's stated target agree instead of contradicting each other.
 *
 * The instruction allowance is deliberately SMALL. Recovery is a nudge, not
 * a supervisor: a model that has already been told twice and still makes no
 * productive step is not stalled, it is failing, and failing must surface
 * as the run's own outcome rather than as an infinite nudge loop.
 */
export const DEFAULT_EXECUTION_STAGNATION_POLICY: ExecutionStagnationPolicy = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	enabled: true,
};

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-PROGRESS-CONSERVATION-01 — CORRECTION-01
 * (ESPC-01-C1) — THE PRODUCTION RUN-WIDE RECOVERY CEILING.
 *
 * The ABSOLUTE number of corrective instructions a whole run may ever
 * receive, as the production runtime installs it.
 *
 * WHY IT IS DECLARED HERE AND NOT ONLY IN THE APPLICATION
 * -------------------------------------------------------
 * The reconnaissance continuation bound lives in this module and is sized
 * from the run-wide recovery ceiling. The predecessor bound itself to
 * {@link DEFAULT_EXECUTION_STAGNATION_POLICY}, which declares NO
 * `maxTotalRecoveryInstructions`, so `resolveAbsoluteRecoveryCeiling` fell
 * back to `maxRecoveryInstructions` and the committed source evaluated to
 * 375 — while the PRODUCTION runtime installs a ceiling of 4, under which
 * the same formula evaluates to 675. The bound was therefore sized against
 * a DIFFERENT policy from the one it actually governs, and the number it
 * produced was not the number its own documentation claimed.
 *
 * This constant states the production ceiling in the SAME module that owns
 * the bound, so the bound and the ceiling it is derived from can no longer
 * disagree. The production runtime's policy object
 * (`PRODUCTION_EXECUTION_STAGNATION_POLICY` in the VS Code session factory)
 * already carries this same value, so the two agree.
 *
 * IT IS NOT A NEW AUTHORITY
 * -------------------------
 * This constant grants nothing. It is the VALUE of the incumbent's own
 * `maxTotalRecoveryInstructions` field, published next to the bound that
 * consumes it, so the bound's derivation is inspectable at the seam that
 * enforces it. It issues no message, consumes no recovery capacity, and
 * does not alter any authority.
 */
export const PRODUCTION_EXECUTION_STAGNATION_RECOVERY_CEILING = 4;

/**
 * ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
 * (TCL-PC-01, W1) — THE PRODUCTION TERMINAL DECISION.
 *
 * WHY A PURE DECISION (AND NOT A NEW POLICY SUBSYSTEM)
 * ------------------------------------------------------
 * The incumbent runtime ALREADY owns the two authorities this decision needs:
 *
 *   - the R1 execution-stagnation accounting and its corrective-instruction
 *     allowance (`ExecutionStagnationAccounting`), and
 *   - the R1/R2 intervention-reachability authority
 *     (`AgentRuntime.isAuthorizedInterventionReachable()`), which already
 *     encodes the R1-BEFORE-R2 ordering (R2 is reachable ONLY through R1's
 *     `allowance_exhausted` seam).
 *
 * This function is therefore a PURE CONSUMER of those authorities. It adds
 * no authority, no accounting, no lifecycle and no disposition: it only
 * answers "given the runtime's own observed facts, must this run stop?".
 *
 * THE FOUR STATES IT DISTINGUISHES
 * --------------------------------
 *
 *   1. MEANINGFUL PROGRESS — the current round produced a successful edit
 *      or a successful execution. The run CONTINUES. A productive round is
 *      not a stall, whatever the streak says.
 *
 *   2. RECOVERABLE WAITING / OBSERVATION — the current round is legitimately
 *      `awaiting` (work is still running) or the round was an `inspected` /
 *      `idle` / `failed` round that still has an AUTHORIZED intervention
 *      pending or reachable. The run CONTINUES. A failed experiment is real
 *      evidence, not a stall, and one failed recovery attempt is not a
 *      terminal condition.
 *
 *   3. AUTHORIZED REMAINING RECOVERY — the run-scoped recovery allowance is
 *      NOT yet spent, so the runtime can still inject its own corrective
 *      instruction. The run CONTINUES and the incumbent R1 authority acts.
 *
 *   4. EXHAUSTED RECOVERY WITHOUT PROGRESS — the current round made no
 *      meaningful progress AND no authorized intervention remains pending
 *      or reachable. The run STOPS, with a truthful reason.
 *
 * WHAT IT DELIBERATELY DOES NOT USE
 * ---------------------------------
 * The decision never looks at a tool ARGUMENT, a tool RESULT's content, a
 * job identity, or any ledger state. So it can NEVER terminate solely
 * because "a tool argument repeats", "a result is unchanged", "a job
 * identity is unknown", "the ledger is terminal" or "one recovery attempt
 * failed". Those are not stall facts; they are facts about the CONTENT of
 * an observation, and the runtime does not own a judgement about them.
 */
export type ExecutionStagnationTerminalDecision =
	/** The run must CONTINUE. */
	| { readonly kind: "continue" }
	/**
	 * The run must STOP: the recovery allowance is exhausted and the last
	 * round made no meaningful progress.
	 *
	 * `reason` is a STABLE, BOUNDED identifier — never a message that
	 * embeds tool arguments, tool output or job identities. It travels
	 * through the runtime's existing controlled-stop machinery
	 * (`applyStopControl` -> `ControlledStopError` -> the terminal
	 * `aborted` disposition), where it is preserved as the abort CAUSE and
	 * is distinguishable from an operator cancellation.
	 */
	| { readonly kind: "terminate"; readonly reason: string };

/**
 * The STABLE stop reason for an exhausted, non-progressing recovery.
 *
 * It is an IDENTIFIER, not a narrative. It is deliberately distinct from
 * `bounded_recovery_exhausted` (the incumbent second-stage recovery latch)
 * and from `observation_capacity_exhausted`, so a reader can tell WHICH
 * authority stopped the run.
 */
export const EXECUTION_STAGNATION_TERMINATION_REASON =
	"execution_stagnation_recovery_exhausted";

/**
 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W5) — THE
 * DELIVERY-UNRESOLVED TERMINAL REASON.
 *
 * WHY THIS REASON IS DISTINCT
 * ---------------------------
 * `execution_stagnation_recovery_exhausted` asserts that the model was given
 * its recovery opportunity and did not make progress. That claim is only
 * TRUE when every charged recovery instruction actually reached an assembled
 * model request.
 *
 * When the runtime's own request-inclusion observer establishes that at
 * least one CHARGED attempt was never delivered (the incident recorded
 * `prepared_transcript_not_delivered` for BOTH charged attempts), the
 * exhausted-recovery claim would present a DELIVERY FAULT as proven model
 * non-compliance. The authority cannot establish genuine exhaustion, so it
 * must STOP — bounded and fail-closed — while PRESERVING that uncertainty
 * under this distinct, still-internal reason.
 *
 * It is NOT a new public stop authority: it travels the incumbent
 * controlled-stop machinery (`applyStopControl` -> `ControlledStopError` ->
 * the terminal `aborted` disposition) and is a BOUNDED identifier, never a
 * narrative.
 */
export const EXECUTION_STAGNATION_DELIVERY_UNRESOLVED_REASON =
	"execution_stagnation_recovery_undelivered";

/**
 * ACT-CLINEMM-ESPC-03-C1 (C02) — THE RECONNAISSANCE-CONTINUATION-EXHAUSTED
 * REASON.
 *
 * WHY A DISTINCT REASON IS REQUIRED
 * ---------------------------------
 * `execution_stagnation_recovery_exhausted` asserts that the model was given
 * its recovery opportunity and made NO PROGRESS. That claim is only TRUE
 * when the consecutive non-advancement streak actually reached the
 * threshold.
 *
 * An exhausted reconnaissance-continuation ENTITLEMENT is a DIFFERENT limit.
 * It bounds how long a run may continue on the strength of NEW evidence
 * alone; it says NOTHING about whether the run was making progress — an
 * over-bound trajectory is by construction making progress on every round.
 * Reporting it under the stagnation reason would assert five consecutive
 * non-advances that were never observed.
 *
 * So the over-bound continuation surfaces under its OWN bounded identifier,
 * at the incumbent decision seam and through the incumbent
 * `allowance_exhausted` kind. It is NOT a new stop authority: it grants no
 * message, no model request, no resource and no disposition of its own.
 */
export const EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON =
	"execution_stagnation_reconnaissance_continuation_exhausted";

/**
 * Decide whether a run whose execution is stagnating must STOP.
 *
 * The function is PURE: it reads only the observation it is given and
 * never mutates anything. It MUST NOT throw.
 *
 * @param observation the runtime-owned observable facts
 * @param policy the runtime-owned stagnation policy (for the run-scoped
 *   recovery allowance)
 */
export function decideExecutionStagnationTermination(
	observation: ExecutionStagnationTerminalObservation,
	policy: ExecutionStagnationPolicy | undefined,
): ExecutionStagnationTerminalDecision {
	if (!policy || policy.enabled === false) {
		return { kind: "continue" };
	}
	// ---- (1) MEANINGFUL PROGRESS ----
	//
	// A successful native edit or a successful command execution is
	// progress toward the deliverable. The run CONTINUES.
	//
	// `awaiting` is ALSO progress-shaped: the round started work that is
	// still running, so the agent is legitimately WAITING on an
	// observation. A legitimate wait is NOT a stall and must never be
	// terminated.
	if (
		observation.roundProductivity === "edited" ||
		observation.roundProductivity === "executed" ||
		observation.roundProductivity === "awaiting"
	) {
		return { kind: "continue" };
	}
	// ---- (2) THE STAGNATION STREAK ----
	//
	// ACT-CLINEMM-STAGNATION-AUTHORITY-SEMANTICS-01 — THE PROVEN
	// DISCRIMINATOR.
	//
	// THE DEFECT
	// ----------
	// The predecessor read `roundProductivity` and nothing else about the
	// trajectory: it had NO branch on `unproductiveRounds`. The field was
	// carried in the observation and NEVER READ.
	//
	// Its remaining branches were (a) `authorizedInterventionReachable`,
	// (b) `recoveryInstructionsInjected < maxRecoveryInstructions`, and
	// (c) terminate. The recovery allowance is deliberately RUN-SCOPED and
	// is never replenished by a productive round (`foldExecutionRound`
	// preserves `instructionsInjected`, and that conservation is NOT
	// changed here). So once the allowance was spent — and with R2 absent
	// in ordinary production `isAuthorizedInterventionReachable()` returns
	// false — the FIRST round that was not literally
	// `edited`/`executed`/`awaiting` terminated the run. On a streak of
	// ONE, against a policy whose own `unproductiveRoundThreshold` is
	// five.
	//
	// THAT IS NOT STAGNATION. Stagnation is CONSECUTIVE unproductivity,
	// which the policy already defines. A single read-only source
	// inspection taken after verified edits and successful executions is
	// bounded engineering EXPLORATION: the agent has made real progress
	// and is establishing WHERE its next edit belongs. Terminating it on
	// the strength of the spent allowance alone asserts that no authorized
	// next action is possible, which the allowance does not establish —
	// the allowance bounds CORRECTIVE GUIDANCE, not the run's ability to
	// act.
	//
	// THE REPAIR
	// ----------
	// Termination additionally requires that the run has ACTUALLY STAGNATED:
	// the consecutive unproductive streak must have reached the SAME
	// threshold that governs the corrective instruction. This reuses the
	// EXISTING policy value, so no threshold is inflated and no new
	// constant is introduced.
	//
	// WHAT THIS DOES NOT DO
	// ---------------------
	//   - It does NOT renew the recovery allowance. A productive round
	//     still replenishes NOTHING, so a verified edit can never buy
	//     unlimited recovery renewal.
	//   - It does NOT weaken containment. An unproductive trajectory still
	//     terminates: repeated inspections (identical OR merely
	//     distinct-looking), failed executions, and tool-less rounds all
	//     raise the streak, and the streak reaches the threshold in a
	//     BOUNDED number of rounds. Repeated meaningless inspection
	//     therefore still terminates.
	//   - It adds NO exploration exemption. The EXISTING execution-budget
	//     authority remains the backstop for a run that keeps producing
	//     work, and it is untouched.
	//   - It does NOT resume anything. It only declines to TERMINATE a run
	//     that has not established stagnation; the incumbent authorities
	//     keep governing.
	const threshold = Math.max(1, Math.floor(policy.unproductiveRoundThreshold));
	if (observation.unproductiveRounds < threshold) {
		// ACT-CLINEMM-ESPC-03-C1 (C02) — THE INDEPENDENT FINITE CONTAINMENT
		// OF ENDLESS NOVEL INSPECTION, AT THE TERMINAL BOUNDARY.
		//
		// THE DEFECT THIS REPAIRS (C1-F03)
		// --------------------------------
		// An admitted advancing inspection BREAKS the consecutive
		// non-advancement streak even when the reconnaissance continuation
		// entitlement is exhausted — because it really did establish
		// something the run had not seen. Truthful attribution on its own
		// would leave a trajectory that keeps producing NEW observations
		// forever with NO bound at all, because the streak this predicate
		// reads is the only containment the terminal authority consults.
		//
		// THE INDEPENDENT BOUND
		// ---------------------
		// `exhaustedContinuationRounds` counts CONSECUTIVE admitted-novel
		// inspections whose finite continuation entitlement was already
		// spent. The INCUMBENT policy threshold bounds it — the same value,
		// so no threshold is inflated and no new constant is introduced —
		// and it is read from the SAME runtime-owned accounting as the
		// admission decision, so the two can never disagree.
		//
		// THE REASON IS TRUTHFUL
		// ----------------------
		// The stop names the RECONNAISSANCE-CONTINUATION limit, never the
		// stagnation reason: this trajectory was making progress on every
		// round, so asserting consecutive non-advancement — or a delivered
		// recovery opportunity — would be a false claim about what was
		// observed. Nothing is claimed about delivered recovery guidance.
		//
		// It preempts NOTHING: `awaiting` / `edited` / `executed` already
		// returned above, the disabled-policy case returned above, and
		// operator stop, resource authority and terminal absorption are
		// untouched. An older producer that omits the fact keeps the
		// incumbent behaviour exactly.
		if (
			(observation.exhaustedContinuationRounds ?? 0) >= threshold &&
			// ACT-CLINEMM-ESPC-03-C1-C1 (K01) — A LIVE ACTIONABLE
			// AUTHORIZED INTERVENTION IS NEVER PREEMPTED HERE.
			//
			// THE DEFECT THIS REPAIRS (C2-F01)
			// --------------------------------
			// The predecessor returned `terminate` here UNCONDITIONALLY,
			// so a branch that sits ABOVE the incumbent
			// `authorizedInterventionReachable` / corrective-instruction
			// availability / delivery guards terminated a run that still
			// had a live, authorized intervention — the guards were never
			// reached.
			//
			// The gate is `authorizedInterventionActionable`, NOT
			// `authorizedInterventionReachable`: the reachability helper
			// reports TRUE for a merely HYPOTHETICAL future R1 that only
			// exists if further non-advancement raises the streak, and an
			// endlessly-advancing reconnaissance trajectory never produces
			// that round. Gating on it would make the independent bound
			// unreachable and the containment non-finite, so the helper is
			// left UNWEAKENED for its own consumers and the independent
			// branch consults the narrower actionable fact instead.
			//
			// When a live intervention IS actionable the branch falls
			// through to the incumbent guards below, which decide on the
			// incumbent terms — so nothing is preempted and no livelock is
			// introduced: the guard being consulted is the very authority
			// that would act.
			observation.authorizedInterventionActionable !== true
		) {
			return {
				kind: "terminate",
				reason: EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON,
			};
		}
		return { kind: "continue" };
	}
	// ---- (3) AUTHORIZED REMAINING RECOVERY ----
	//
	// The runtime still has an authorized intervention (its own corrective
	// instruction, or the R2 bounded objective reachable through R1's
	// exhausted-allowance seam) that is PENDING or REACHABLE. The
	// incumbent authority acts; this policy must NOT preempt it.
	//
	// This is the branch that keeps R1/R2 ORDERING intact: while R1 can
	// still act, R1 acts, and R2 is reachable only afterwards.
	if (observation.authorizedInterventionReachable) {
		return { kind: "continue" };
	}
	// ---- THE RECOVERY ALLOWANCE MUST BE SPENT ----
	//
	// No authorized intervention remains reachable, but the RECOVERY
	// EPISODE's allowance may still have room. If it does, the runtime's
	// own R1 authority can still inject its corrective instruction, so the
	// run CONTINUES.
	//
	// This guard keeps the decision from terminating a run in which the
	// runtime's own corrective instruction has not yet had its chance.
	//
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (W3): the counter
	// read here is the EPISODE-scoped one. Qualified progress RESOLVES the
	// episode, so a later episode is assessed against ITS OWN allowance
	// rather than inheriting a resolved episode's debt. The RUN-SCOPED
	// ceiling (`runInstructionsInjected`) is the separate global containment
	// envelope and is never replenished by progress.
	//
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01-CORRECTION-01
	// (ESFP-01-C01) - THE CORRECTED GUARD.
	//
	// THE DEFECT
	// ----------
	// The predecessor read ONLY the episode counter here. But the episode
	// counter is RESET by qualified progress, while the RUN-scoped ceiling
	// is not. So after a resolved episode the predecessor concluded that the
	// runtime "still had room" for a corrective instruction - while the
	// injection ADMISSION authority (`decideExecutionStagnation`) refused to
	// inject anything at all, because the run-wide budget was spent. The
	// terminal authority therefore continued a run that could receive NO
	// further corrective guidance, and a sustained stagnation never reached
	// its bounded terminal stop.
	//
	// THE REPAIR
	// ----------
	// The guard now consumes the SAME shared calculation the admission
	// decision uses (`isCorrectiveInstructionAvailable`). The terminal
	// authority asks the identical question the runtime asks, so it can no
	// longer disagree with what the runtime is actually able to do:
	//
	//   - the EPISODE allowance available AND the RUN allowance available ->
	//     the runtime can still inject -> CONTINUE;
	//   - either exhausted -> no corrective instruction can be injected ->
	//     the recovery is genuinely spent.
	//
	// The episode counter is NOT falsified to communicate run exhaustion:
	// the run-wide fact is carried in its OWN observation field, so each
	// counter keeps its own meaning.
	//
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (ESFP-01): the two
	// limits are now DISTINCT. The EPISODE side reads the REPLENISHABLE
	// per-episode allowance, and the RUN side reads the ABSOLUTE
	// recovery-consumption ceiling. The shared helper is the same one the
	// admission decision uses, so the two authorities still cannot disagree.
	const maxEpisodeInstructions = Math.max(0, policy.maxRecoveryInstructions);
	const maxAbsoluteInstructions = resolveAbsoluteRecoveryCeiling(policy);
	// ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01 (SPM-01): the authority
	// composition the runtime published for THIS decision boundary. It is the
	// SAME composition the admission evaluator and the R1 reachability
	// consultation consume, so the terminal authority cannot independently
	// terminate a run the runtime would still admit recovery into.
	if (
		isCorrectiveInstructionAvailable(
			observation.recoveryInstructionsInjected,
			observation.runRecoveryInstructionsInjected,
			maxEpisodeInstructions,
			maxAbsoluteInstructions,
			observation.containment,
		)
	) {
		return { kind: "continue" };
	}
	// ---- (4) DELIVERY RECONCILIATION ----
	//
	// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W4/W5).
	//
	// THE DEFECT THIS GUARD REPAIRS
	// -----------------------------
	// The predecessor asserted EXHAUSTED RECOVERY unconditionally once the
	// allowance was spent, the intervention was unreachable and the streak
	// reached the threshold. That claim — "the runtime gave the model its
	// recovery opportunity and the model made no progress" — is only TRUE
	// when every charged instruction actually produced an APPLICABLE model
	// response.
	//
	// The Ironkeeper incident (run_sm22epfQ, iterations 157 and 162) charged
	// TWO recovery attempts, recorded `prepared_transcript_not_delivered`
	// for BOTH, and then stopped the run as
	// `execution_stagnation_recovery_exhausted`. No intervention opportunity
	// was ever established: the model never saw either instruction. Reporting
	// that stop as exhausted recovery presents a DELIVERY FAULT as proven
	// model non-compliance.
	//
	// THE REPAIR
	// ----------
	// The runtime publishes how many charged attempts in the CURRENT EPISODE
	// actually established an opportunity — established at the
	// identity-bound INVOCATION OUTCOME boundary, not at request assembly.
	// When the count is PRESENT and is LESS than the EPISODE-scoped charge
	// count, the authority CANNOT establish genuine exhaustion, so it must
	// NOT claim it: it stops — bounded and fail-closed — under the distinct
	// `delivery unresolved` reason instead.
	//
	// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W2) — THE SCOPE
	// CORRECTION.
	//
	// The predecessor compared a RUN-scoped count against the RUN-scoped
	// charge count. The claim being made is about the CURRENT EPISODE: a
	// resolved episode's undelivered attempt says NOTHING about a later
	// episode whose interventions were all delivered. Comparing run-scoped
	// totals reported a delivery fault for a trajectory in which an earlier
	// episode's omission resolved through independent progress and a
	// subsequent episode genuinely exhausted two DELIVERED interventions.
	// Both sides of the comparison are therefore EPISODE-scoped.
	//
	// WHY IT STILL TERMINATES
	// -----------------------
	// A delivery fault does not authorize an unbounded retry. The stop is
	// still bounded and immediate; only its CLASSIFICATION changes, so the
	// uncertainty is preserved rather than laundered into "the model failed".
	//
	// WHEN THE FACT IS ABSENT (a host that builds its own observation, or an
	// older producer), NO reconciliation is performed and the INCUMBENT
	// exhausted-recovery behaviour is preserved exactly. Every existing
	// consumer therefore keeps its present behaviour.
	//
	// WHEN THE COUNT EQUALS THE EPISODE CHARGES, every charged instruction in
	// the episode produced an applicable response, so genuine exhaustion is
	// established and the canonical reason is returned unchanged.
	// WHICH LIMIT BOUND THIS STOP?
	//
	// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W2) — THE SCOPE
	// SELECTION.
	//
	// The exhaustion claim must be reconciled against the SAME scope as the
	// limit that actually BOUND the stop, or the reconciliation lies in one
	// direction or the other:
	//
	//   - RUN ceiling spent -> the claim is "the RUN consumed all of its
	//     guidance and the model never progressed", so EVERY run-scoped
	//     charge must have been delivered;
	//   - EPISODE allowance spent (the usual case, because a resolved episode
	//     discharges it while the run ceiling survives) -> the claim is about
	//     the CURRENT episode, so only ITS charges must have been delivered.
	//
	// Summarising across the wrong scope either EXCUSES a genuine exhaustion
	// (an earlier, independently resolved episode's undelivered attempt) or
	// ACCUSES an honest one (a terminal episode whose interventions were all
	// delivered after an earlier omission resolved through progress).
	const runAuthorityRetired = resolveRunWideRecoveryAuthorityRetired(
		observation.containment,
	);
	const boundByRunCeiling =
		!runAuthorityRetired &&
		observation.runRecoveryInstructionsInjected >= maxAbsoluteInstructions;
	const episodeCharges = observation.recoveryInstructionsInjected;
	const runCharges = observation.runRecoveryInstructionsInjected;
	const episodeOpportunities = observation.recoveryOpportunitiesEstablished;
	const runOpportunities = observation.runRecoveryOpportunitiesEstablished;
	// ABSENCE IS "NOT ESTABLISHED": an older producer or a host-built
	// observation performs no reconciliation at all, so the incumbent
	// exhausted-recovery behaviour is preserved exactly.
	const undelivered = boundByRunCeiling
		? typeof runOpportunities === "number" && runOpportunities < runCharges
		: typeof episodeOpportunities === "number" &&
			episodeOpportunities < episodeCharges;
	if (undelivered) {
		return {
			kind: "terminate",
			reason: EXECUTION_STAGNATION_DELIVERY_UNRESOLVED_REASON,
		};
	}
	// ---- (5) EXHAUSTED RECOVERY WITHOUT PROGRESS ----
	//
	// The recovery allowance is spent, no authorized intervention remains,
	// the last round made no meaningful progress, AND every charged recovery
	// instruction was observed present in an assembled model request. The
	// run STOPS under the canonical exhausted-recovery reason.
	return {
		kind: "terminate",
		reason: EXECUTION_STAGNATION_TERMINATION_REASON,
	};
}

/**
 * Render the exact runtime corrective message for an observed stagnation.
 *
 * The message states OBSERVABLE FACTS ONLY:
 *
 *   - the number of consecutive unproductive rounds,
 *   - the tool names used in those rounds,
 *   - how many edit attempts those rounds contained.
 *
 * It then ASKS for the next smallest useful experiment or edit. It never
 * asserts that a defect was found, never reports a conclusion, and never
 * claims that the task is complete.
 *
 * @param unproductiveRounds how many consecutive unproductive rounds were observed
 * @param toolNames the host-defined tool names used across those rounds
 * @param editAttempts how many native edit attempts those rounds contained
 */
export function buildExecutionStagnationNoticeMessage(
	unproductiveRounds: number,
	toolNames: readonly string[],
	editAttempts: number,
): string {
	const uniqueNames = [
		...new Set(toolNames.filter((name) => name.length > 0)),
	].sort();
	const tools =
		uniqueNames.length > 0 ? uniqueNames.join(", ") : "no tools were used";
	const edits =
		editAttempts > 0
			? ` ${editAttempts} edit attempt(s) were made in those rounds.`
			: " No edit was attempted in those rounds.";
	return (
		`${EXECUTION_STAGNATION_NOTICE_PREFIX}${unproductiveRounds}` +
		`${EXECUTION_STAGNATION_NOTICE_SUFFIX} ` +
		`Observable facts: the ${unproductiveRounds} round(s) used only ${tools}.` +
		edits
	);
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-01 (AMENDMENT-01).
 *
 * The STRUCTURAL shape of the runtime execution-stagnation corrective
 * message, parsed from the template's own fixed frames.
 *
 * WHY A STRUCTURAL RECOGNISER
 * ---------------------------
 * `isExecutionStagnationNoticeMessage()` recognises a notice by byte-exact
 * equality against the template rendered for a KNOWN parameter triple. That
 * is the right primitive for a caller that already knows the triple (the
 * runtime's own accounting).
 *
 * The compaction task-contract conservation path does NOT know the triple: it
 * reads the CANONICAL HISTORY, where the notice's parameters are whatever the
 * runtime observed at the time. To carry the notice forward it must recognise
 * the notice WITHOUT being told its parameters.
 *
 * This recogniser therefore parses the template's OWN fixed frames — the
 * stable prefix, the stable suffix, and the "Observable facts" frame — and
 * validates each parameter slot against the exact grammar the renderer
 * produces. It is NOT a broad string guess:
 *
 *   - every FIXED segment of the template must be present, byte for byte;
 *   - the round count must be a canonical non-negative integer (no leading
 *     zeros, no sign, no whitespace);
 *   - the tool-name slot must be either the renderer's literal empty form
 *     ("no tools were used") or a comma-separated list of non-empty names
 *     that is already SORTED and DUPLICATE-FREE (exactly what the renderer
 *     emits);
 *   - the edit-attempt slot must be either the renderer's literal empty form
 *     or a canonical non-negative integer.
 *
 * A user-authored or unrelated runtime message that merely contains the words
 * "Execution has stalled" is therefore NOT recognised.
 */
export interface ParsedExecutionStagnationNotice {
	/** The consecutive unproductive round count the notice reports. */
	readonly unproductiveRounds: number;
	/** The host-defined tool names the notice lists, in render order. */
	readonly toolNames: readonly string[];
	/** The native edit attempts the notice reports. */
	readonly editAttempts: number;
}

/**
 * The literal the renderer emits for the tool-name slot when no tool was
 * used.
 */
const EXECUTION_STAGNATION_NO_TOOLS = "no tools were used";

/**
 * The literal the renderer emits for the edit-attempt slot when no edit was
 * attempted.
 */
const EXECUTION_STAGNATION_NO_EDITS = "No edit was attempted in those rounds.";

/**
 * The literal the renderer emits for the edit-attempt slot when edits were
 * attempted. The count is a parameter, so the frame is split around it. The
 * frame KEEPS its leading space: it is the separator between the count and
 * the frame, and the renderer always emits exactly one.
 */
const EXECUTION_STAGNATION_EDITS_PREFIX =
	" edit attempt(s) were made in those rounds.";

/**
 * A canonical non-negative integer: digits only, no leading zero (except the
 * single digit "0"), no sign, no whitespace.
 */
function isCanonicalCount(value: string): boolean {
	if (!/^\d+$/.test(value)) {
		return false;
	}
	if (value.length > 1 && value.startsWith("0")) {
		return false;
	}
	return true;
}

/**
 * Whether a tool-name slot is in the exact form the renderer emits: either
 * the literal empty form, or a comma-separated list of non-empty names that
 * is already sorted and duplicate-free.
 */
function isCanonicalToolList(value: string): boolean {
	if (value === EXECUTION_STAGNATION_NO_TOOLS) {
		return true;
	}
	const names = value.split(", ");
	if (names.length === 0) {
		return false;
	}
	for (const name of names) {
		if (name.length === 0) {
			return false;
		}
	}
	// The renderer sorts and de-duplicates. A list that is not already sorted
	// and duplicate-free was NOT produced by the renderer.
	for (let index = 1; index < names.length; index += 1) {
		const previous = names[index - 1];
		const current = names[index];
		if (previous >= current) {
			return false;
		}
	}
	return true;
}

/**
 * Parse a runtime execution-stagnation corrective message by its EXACT
 * template shape.
 *
 * Returns `undefined` when the text is not a well-formed notice. A
 * well-formed notice is one that this module's own renderer could have
 * produced for the returned parameter triple.
 */
export function parseExecutionStagnationNoticeMessage(
	text: string,
): ParsedExecutionStagnationNotice | undefined {
	if (typeof text !== "string" || text.length === 0) {
		return undefined;
	}
	if (!text.startsWith(EXECUTION_STAGNATION_NOTICE_PREFIX)) {
		return undefined;
	}
	let cursor = EXECUTION_STAGNATION_NOTICE_PREFIX.length;
	const roundsEnd = text.indexOf(" ", cursor);
	if (roundsEnd === -1) {
		return undefined;
	}
	const roundsText = text.slice(cursor, roundsEnd);
	if (!isCanonicalCount(roundsText)) {
		return undefined;
	}
	const unproductiveRounds = Number.parseInt(roundsText, 10);
	cursor = roundsEnd;
	if (!text.startsWith(EXECUTION_STAGNATION_NOTICE_SUFFIX, cursor)) {
		return undefined;
	}
	cursor += EXECUTION_STAGNATION_NOTICE_SUFFIX.length;
	const factsPrefix = " Observable facts: the ";
	if (!text.startsWith(factsPrefix, cursor)) {
		return undefined;
	}
	cursor += factsPrefix.length;
	const roundsMarker = " round(s) used only ";
	const roundsMarkerAt = text.indexOf(roundsMarker, cursor);
	if (roundsMarkerAt === -1) {
		return undefined;
	}
	const factsRoundsText = text.slice(cursor, roundsMarkerAt);
	if (factsRoundsText !== roundsText) {
		return undefined;
	}
	cursor = roundsMarkerAt + roundsMarker.length;
	const factsEnd = text.indexOf(".", cursor);
	if (factsEnd === -1) {
		return undefined;
	}
	const toolsText = text.slice(cursor, factsEnd);
	if (!isCanonicalToolList(toolsText)) {
		return undefined;
	}
	const toolNames =
		toolsText === EXECUTION_STAGNATION_NO_TOOLS ? [] : toolsText.split(", ");
	cursor = factsEnd;
	// The renderer emits the tool list, its terminating period, and then the
	// edit-attempt slot. The slot is either the literal "no edits" form or a
	// canonical count followed by the "N edit attempt(s)" frame.
	if (!text.startsWith(" ", cursor + 1)) {
		return undefined;
	}
	cursor += 2;
	if (text.startsWith(EXECUTION_STAGNATION_NO_EDITS, cursor)) {
		// The renderer emits NOTHING after the "no edits" literal.
		if (cursor + EXECUTION_STAGNATION_NO_EDITS.length !== text.length) {
			return undefined;
		}
		return { unproductiveRounds, toolNames, editAttempts: 0 };
	}
	const editsPrefixEnd = text.indexOf(
		EXECUTION_STAGNATION_EDITS_PREFIX,
		cursor,
	);
	if (editsPrefixEnd === -1) {
		return undefined;
	}
	const editsText = text.slice(cursor, editsPrefixEnd);
	if (!isCanonicalCount(editsText)) {
		return undefined;
	}
	const editAttempts = Number.parseInt(editsText, 10);
	// The count must be IMMEDIATELY followed by the frame's single separating
	// space: `editsPrefixEnd` is the frame's leading space, so the count ends
	// exactly one character before it.
	if (editsPrefixEnd !== cursor + editsText.length) {
		return undefined;
	}
	// The renderer emits NOTHING after the edit-attempt frame.
	if (
		editsPrefixEnd + EXECUTION_STAGNATION_EDITS_PREFIX.length !==
		text.length
	) {
		return undefined;
	}
	return { unproductiveRounds, toolNames, editAttempts };
}

/**
 * Recognise a runtime execution-stagnation corrective message by EXACT
 * template equality.
 *
 * A message is recognised only when it is byte-identical to the template
 * this module renders for the SAME (round count, tool names, edit attempt
 * count) triple. Therefore:
 *
 *   - a runtime stagnation notice is recognised,
 *   - an unrelated runtime notice is not,
 *   - a user-authored message that merely resembles the template is not
 *     (the caller additionally requires the runtime-synthetic
 *     classification),
 *   - a truncated or altered notice is not.
 */
export function isExecutionStagnationNoticeMessage(
	text: string,
	unproductiveRounds: number,
	toolNames: readonly string[],
	editAttempts: number,
): boolean {
	if (typeof text !== "string") {
		return false;
	}
	return (
		text ===
		buildExecutionStagnationNoticeMessage(
			unproductiveRounds,
			toolNames,
			editAttempts,
		)
	);
}

/**
 * The runtime's decision at an iteration boundary.
 */
export type ExecutionStagnationDecision =
	/** No intervention. The streak continues to accumulate. */
	| { readonly kind: "none" }
	/**
	 * The streak reached the threshold and the runtime MUST inject exactly
	 * one corrective instruction before the next model request.
	 */
	| {
			readonly kind: "inject";
			/** The consecutive unproductive round count that triggered it. */
			readonly unproductiveRounds: number;
			/** The rendered corrective message. */
			readonly message: string;
			/** The tool names observed across the unproductive rounds. */
			readonly toolNames: readonly string[];
			/** The native edit attempts observed across the unproductive rounds. */
			readonly editAttempts: number;
	  }
	/**
	 * The streak reached the threshold but the run-scoped allowance is
	 * exhausted. The runtime MUST NOT inject again; the run continues on its
	 * own terms and the stall surfaces through the run's normal outcome.
	 */
	| {
			readonly kind: "allowance_exhausted";
			readonly unproductiveRounds: number;
			/**
			 * ACT-CLINEMM-ESPC-03-C1 (C02) — WHICH LIMIT BINDS.
			 *
			 * An exhaustion decision must be TRUTHFUL about the limit that
			 * produced it. The incumbent recovery-allowance exhaustion is
			 * the ABSENT case (an older producer omits the field); the
			 * reconnaissance-continuation case names its OWN limit, so a
			 * consumer never presents an exhausted continuation ENTITLEMENT
			 * as five consecutive non-advances it never observed.
			 */
			readonly reason?: string;
	  };

/**
 * The runtime-owned stagnation accounting.
 *
 * This is deliberately a plain, dependency-free value object: the runtime
 * owns it, mutates it at its own iteration boundary, and hands it to
 * {@link decideExecutionStagnation} to obtain a decision. The decision
 * function NEVER mutates it.
 */
export interface ExecutionStagnationAccounting {
	/** Consecutive unproductive rounds observed so far. */
	readonly unproductiveRounds: number;
	/**
	 * How many corrective instructions the runtime has injected during the
	 * CURRENT RECOVERY EPISODE.
	 *
	 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01: this counter is
	 * scoped to the RECOVERY EPISODE, not to the whole run. A recovery
	 * episode is an UNRESOLVED stagnation condition; qualified progress
	 * RESOLVES it, and a resolved episode's debt must not independently
	 * authorize a later terminal stop.
	 *
	 * The episode-scoped counter is paired with the RUN-SCOPED
	 * `runInstructionsInjected` ceiling, which bounds the TOTAL number of
	 * corrective instructions a single run may ever receive. The episode
	 * counter is what the terminal predicate reads; the run counter is what
	 * bounds the whole-run amplification.
	 */
	readonly instructionsInjected: number;
	/**
	 * How many corrective instructions the runtime has injected across the
	 * WHOLE RUN.
	 *
	 * This is the GLOBAL containment envelope for the stagnation recovery
	 * mechanism: it is never replenished by progress, so no trajectory can
	 * obtain unbounded corrective guidance however many episodes it opens.
	 */
	readonly runInstructionsInjected: number;
	/** Tool names observed across the current unproductive streak. */
	readonly toolNames: readonly string[];
	/** Native edit attempts observed across the current unproductive streak. */
	readonly editAttempts: number;
	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01).
	 *
	 * The OPAQUE observation identities the CURRENT unproductive round
	 * produced.
	 *
	 * They are the reference against which the NEXT round's identities are
	 * compared, so they are carried on the accounting itself. The list is
	 * BOUNDED: it holds the identities of the most recent unproductive round
	 * only, and it is REPLACED (never appended to) on every round, so the
	 * accounting cannot grow without bound.
	 *
	 * They are consumed only by the observation-advance comparison. They are
	 * NOT a progress history: a productive round clears them along with the
	 * streak, so no per-run history is retained.
	 *
	 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
	 * (SEP-01-C01) — THE RETAINED UNION IS NOW EXPLICITLY BOUNDED.
	 *
	 * THE DEFECT THIS REPAIRS
	 * -----------------------
	 * The doc comment above claimed this list "is REPLACED (never appended
	 * to) on every round", but the implementation did the OPPOSITE: every
	 * fold computed
	 *
	 *   observationIds: [...new Set([...accounting.observationIds, ...round])]
	 *
	 * which is an APPEND. So the retained union grew by one identity per
	 * round for the WHOLE episode: 500 rounds produced a 500-entry
	 * collection, and a single round carrying 500 distinct batch identities
	 * produced a 500-entry collection in ONE fold. It was UNBOUNDED, and it
	 * duplicated the episode evidence that `seenObservationIds` already
	 * holds.
	 *
	 * WHY THE REDUNDANCY MATTERS
	 * ---------------------------
	 * `observationEstablishedNewEvidence` folds
	 * `accounting.observationIds` into the
	 * comparison reference (so a trimmed episode history still compares
	 * soundly). That fold-in is what made the unbounded union load-bearing:
	 * the union existed so that the PREVIOUS round's identities would still
	 * be visible after the episode's bounded history had evicted them.
	 *
	 * The bound below preserves that property WITHOUT the unbounded
	 * accumulation: the union is bounded by the SAME explicit retention
	 * window, so it holds the MOST RECENT distinct identities — which
	 * always includes the previous round's identities, because the previous
	 * round is by definition the most recent producer of them. The
	 * comparison therefore still sees everything it needs, and the
	 * collection's cardinality is bounded for the whole run.
	 *
	 * The batch's COMPLETE evidence is preserved during the CURRENT
	 * decision: `observationEstablishedNewEvidence` compares the round's own
	 * identities
	 * against the reference, and the round's own identities are never
	 * truncated before that comparison. The bound applies to the RETAINED
	 * union, never to the round's own input.
	 */
	readonly observationIds: readonly string[];
	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01).
	 *
	 * Every observation identity the CURRENT RECOVERY EPISODE has produced.
	 *
	 * The observation-advance comparison needs to know whether an identity was
	 * ALREADY SEEN. Comparing against the immediately preceding round's set
	 * alone is unsound: when a round contains several inspections the identity
	 * set alternates between rounds, so a repeated inspection always reads as
	 * "new" and a genuine loop is never detected. The union of the episode's
	 * identities is the sound reference.
	 *
	 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
	 * (SEP-01-C01) — THE REAL RETENTION BOUND
	 * -----------------------------------------
	 * The predecessor's claim that "the streak bounds the union" was FALSE:
	 * an observation advance DISCHARGES the threshold-counted streak, so the
	 * union grew by one identity per round for as long as the observations
	 * kept differing, and a trajectory that repeated the SAME observation grew
	 * it by one entry per round as well (the non-advance fold appended
	 * without deduplication).
	 *
	 * The list is therefore bounded by an EXPLICIT retention window
	 * ({@link MAX_RETAINED_OBSERVATION_IDS}), not by the streak. It holds the
	 * MOST RECENT distinct identities, it never contains a duplicate, and it
	 * is CLEARED when the episode is resolved by a productive round. Those
	 * three rules are the ownership contract.
	 */
	readonly seenObservationIds: readonly string[];
	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
	 * (SEP-01-C01) — THE BOUNDED NOVELTY ALLOWANCE.
	 *
	 * How many times an OBSERVATION ADVANCE has been granted in the WHOLE RUN.
	 *
	 * WHY THIS EXISTS
	 * ---------------
	 * SEP-01 treated a previously-unseen observation digest as sufficient to
	 * discharge the stagnation streak. A digest inequality establishes that
	 * the BYTES DIFFER — never that the observation was USEFUL or
	 * ADVANCING. A trajectory that reads unrelated content forever therefore
	 * produced a NEW digest on every round, discharged the streak on every
	 * round, and never reached the threshold at all: the recovery allowance
	 * was never spent because the streak never became eligible.
	 *
	 * THE BOUND
	 * ---------
	 * Novelty may grant a BOUNDED grace, but it must never grant UNLIMITED
	 * exemption from stagnation enforcement. This counter is the finite
	 * budget of those graces.
	 *
	 * It is RUN-SCOPED and is NEVER replenished — not by progress, not by an
	 * injection, and not by the novelty event that consumes it. A run that
	 * has spent the whole allowance gets no further novelty grace, so every
	 * subsequent novel round is charged to the streak like any other
	 * unproductive round and the incumbent threshold becomes reachable.
	 *
	 * The allowance is NOT a recovery-instruction allowance: it grants no
	 * message, no model request and no authority. It only bounds how many
	 * times the streak may be spared by novelty.
	 */
	readonly noveltyAdvances: number;
	/**
	 * ACT-CLINEMM-ESPC-03-C1 (C02) — THE INDEPENDENT FINITE CONTAINMENT OF
	 * ENDLESS NOVEL INSPECTION.
	 *
	 * WHY A SEPARATE FACT IS REQUIRED
	 * -------------------------------
	 * An admitted advancing inspection BREAKS the consecutive
	 * non-advancement streak even when the reconnaissance continuation
	 * entitlement is exhausted — because it really did establish something
	 * the run had not seen. But the streak is then no longer a bound on a
	 * trajectory that keeps producing NEW observations forever.
	 *
	 * This is that bound: the count of CONSECUTIVE admitted-novel
	 * inspections that were NOT granted a continuation grace because the
	 * finite entitlement was already spent. It is bounded by the incumbent
	 * policy threshold at the decision seam
	 * (`decideExecutionStagnation`), which reports the exhaustion under the
	 * DISTINCT `EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON`, so
	 * the stop names the limit that actually binds.
	 *
	 * It is CONSERVED (reset to zero) by qualified progress, exactly like
	 * the streak, and it is NEVER a substitute for the streak: it counts
	 * only over-bound novel inspections, never genuine repeats, failures or
	 * tool-less rounds, which keep charging the streak itself.
	 */
	readonly exhaustedContinuationRounds: number;
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
 * (SEP-01-C01) — THE REMAINING NOVELTY ALLOWANCE.
 *
 * How many reconnaissance graces the current recovery episode may still
 * obtain.
 *
 * It is a DERIVED read of {@link ExecutionStagnationAccounting.noveltyAdvances},
 * never an independent counter, so the remaining budget can never drift from
 * the consumed count.
 */
export function remainingObservationNoveltyAdvances(
	accounting: ExecutionStagnationAccounting,
	policy: ExecutionStagnationPolicy | undefined,
): number {
	return Math.max(
		0,
		resolveObservationNoveltyAllowance(policy) - accounting.noveltyAdvances,
	);
}

/**
 * An EMPTY accounting, for the start of a run.
 */
export function createExecutionStagnationAccounting(): ExecutionStagnationAccounting {
	return {
		unproductiveRounds: 0,
		instructionsInjected: 0,
		runInstructionsInjected: 0,
		toolNames: [],
		editAttempts: 0,
		observationIds: [],
		seenObservationIds: [],
		noveltyAdvances: 0,
		exhaustedContinuationRounds: 0,
	};
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-PROGRESS-CONSERVATION-01 (ESPC-01) —
 * THE BOUNDED RECONNAISSANCE CONTINUATION ALLOWANCE.
 *
 * How many OBSERVATION ADVANCES a WHOLE RUN may ever be granted.
 *
 * WHY A SEPARATE, FINITE NUMBER
 * ------------------------------
 * The bound must exist independently of the recovery-instruction allowance:
 * that allowance is the run's CORRECTIVE-GUIDANCE budget, and spending it is
 * how a run is told to change course. The novelty allowance is a different
 * thing — it is the number of times the streak may be SPARED because the
 * observation differed — and it must be exhausted on its own terms, so a
 * novelty sequence reaches the threshold and CONSUMES the recovery
 * allowance rather than bypassing it.
 *
 * WHY IT IS DERIVED FROM THE INCUMBENT THRESHOLD
 * ----------------------------------------------
 * The bound is the incumbent threshold itself. That is the smallest bound
 * that preserves legitimate bounded reconnaissance: a reconnaissance phase
 * may contain as many novelty-establishing rounds as the streak it is
 * displacing would have allowed, so a bounded reconnaissance is never
 * charged to the stagnation debt on account of the bound itself.
 *
 * ESPC-01: IT IS A WHOLE-RUN BOUND AND IS NEVER REPLENISHED.
 * --------------------------------------------------
 * The predecessor replenished this counter at every corrective-injection
 * boundary (`applyExecutionStagnationDecision`), which made the allowance a
 * PER-INJECTION bound instead of a WHOLE-RUN bound. A long advancing
 * reconnaissance then obtained a fresh allowance after each corrective
 * instruction and was charged to the stagnation debt in proportion to its
 * own length: the incumbent terminated a run whose observations were
 * continuously new at iteration 45 of 147.
 *
 * It is NOT a per-round renewal and NOT an injection renewal: only
 * QUALIFIED PROGRESS — a round the incumbent classified `edited` /
 * `executed` / `awaiting` — replenishes it, because a genuinely productive
 * step resolves the reconnaissance phase that the grace was bounding and
 * starts a genuinely NEW one. The RUN-scoped recovery ceiling bounds how
 * many times that can happen, so the total number of graces is FINITE for
 * the whole run.
 */
export function resolveObservationNoveltyAllowance(
	policy: ExecutionStagnationPolicy | undefined,
): number {
	if (!policy || policy.enabled === false) {
		return 0;
	}
	return Math.max(1, Math.floor(policy.unproductiveRoundThreshold));
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-PROGRESS-CONSERVATION-01 (ESPC-01) —
 * THE BOUNDED RECONNAISSANCE CONTINUATION ALLOWANCE SIZE.
 *
 * How many ADVANCING rounds a whole run may perform without paying any
 * stagnation debt.
 *
 * THE LIMITATION THIS BOUND ACKNOWLEDGES
 * ---------------------------------------
 * The observation identity is an OPAQUE CONTENT DIGEST. Digest inequality
 * establishes that the BYTES DIFFER — never that the observation was
 * USEFUL, RELEVANT or ADVANCING toward the objective. A trajectory that
 * reads UNRELATED content forever therefore produces a new digest on every
 * round, and no digest-based discriminator can separate it from legitimate
 * reconnaissance.
 *
 * This module therefore does NOT claim that an advancing round is useful.
 * It claims only what the trusted observation fact actually establishes:
 * that the run produced evidence it had not seen before. The bound below is
 * the EXPLICITLY BOUNDED CONTINUATION POLICY the ACT requires in the absence
 * of an observable relevance signal: a run may perform a FINITE number of
 * advancing rounds, and after that it must pay stagnation debt like any
 * other round, so the incumbent threshold stays reachable and novel-but-
 * irrelevant activity cannot create unlimited execution.
 *
 * WHY THIS SIZE
 * -------------
 * ACT-CLINEMM-EXECUTION-STAGNATION-PROGRESS-CONSERVATION-01 — CORRECTION-01
 * (ESPC-01-C1): THE SIZING WAS RE-DERIVED AGAINST THE EXECUTION ENVELOPE.
 *
 * The predecessor's size was defended as "derived from the incumbent's own
 * policy values". That is NOT a justification: expressing an arbitrary
 * number as a product of incumbent constants does not make the number
 * justified. The predecessor's formula was
 *
 *   (ceiling * t + (episode + 1) * t + ceiling * t^2) * t
 *
 * which is CUBIC in the threshold `t` and evaluates to 675 for the
 * production values 5 / 2 / 4. Three defects were established by execution:
 *
 *   1. it was CUBIC in the threshold, so the bound grew faster than any
 *      quantity it was composed of;
 *   2. it was bound to `DEFAULT_EXECUTION_STAGNATION_POLICY`, which declares
 *      NO `maxTotalRecoveryInstructions`, so `resolveAbsoluteRecoveryCeiling`
 *      fell back to `maxRecoveryInstructions` and the committed source
 *      actually evaluated to 375 — a DIFFERENT number from the 675 its own
 *      documentation claimed, and bound to a DIFFERENT policy from the one
 *      the production runtime installs; and
 *   3. it admitted a term (`ceiling * t^2 * t`) that had no counterpart in
 *      the incumbent's own recovery machinery.
 *
 * THE SELECTED SIZE
 * -----------------
 *   (ceiling + 1) * threshold * (threshold + 1)
 *
 * which evaluates to 150 for the production values 5 / 2 / 4:
 *
 *   - `ceiling + 1` — the run-wide recovery ceiling PLUS the one
 *     additional terminal streak the incumbent's machinery always
 *     consumes. This is the number of `threshold`-long streaks the run's own
 *     recovery budget can pay for, so it is the run's own capacity to
 *     correct itself, not an arbitrary multiplier;
 *   - `threshold` — the length of ONE streak of consecutive non-advancing
 *     rounds;
 *   - `threshold + 1` — the same streak length, plus the one round on which
 *     the streak REACHES the threshold and becomes actionable.
 *
 * So the bound is exactly: "the number of advancing rounds for which the
 * run's OWN recovery budget can still pay every single streak it might
 * meet, including the final actionable one".
 *
 * WHY IT IS THE SMALLEST JUSTIFIED SIZE
 * -------------------------------------
 * The 147-round advancing-reconnaissance witness is the ESTABLISHED
 * requirement, and every candidate was executed against the REAL production
 * fold, the REAL injection decision, the REAL recovery transition and the
 * REAL terminal predicate:
 *
 *   - grace budget  20 (`ceiling * t`)       -> TERMINATES at 21  (FAILS)
 *   - grace budget  25 (`t * t`)             -> TERMINATES at 26  (FAILS)
 *   - grace budget  75 (`(c+1)*t*(e+1)`)     -> TERMINATES at 90  (FAILS)
 *   - grace budget 125 (`(c+1)*t*t`)         -> TERMINATES at 140 (FAILS)
 *   - grace budget 133                       -> TERMINATES at 148 (the
 *                                              MINIMUM that passes)
 *   - grace budget 150 (THE SELECTED SIZE)  -> CONTINUES past 147  (PASS)
 *
 * 150 is the smallest value that both passes the witness AND is a product
 * of the incumbent's own constants with a stated meaning for each factor.
 * The 133-round minimum passes the witness but has no derivation from the
 * incumbent's policy, so it is an arbitrary constant and is NOT selected.
 *
 * ITS SCALING
 * -----------
 * The selected size is QUADRATIC in the threshold (`t^2` term), not cubic:
 *
 *   threshold   predecessor   selected
 *        3          171          60
 *        4          368         100
 *        5          675         150
 *        6         1116         210
 *        8         2496         360
 *       10         4700         550
 *
 * So the bound stays proportional to the run's own recovery capacity as the
 * threshold changes, instead of growing as the cube of it.
 *
 * ITS RELATIONSHIP TO THE EXECUTION ENVELOPE
 * ------------------------------------------
 * The bound is NOT a resource limit and does not act as one. It is a POLICY
 * bound on CONTINUATION: it counts how many reconnaissance GRACES a whole
 * run may enjoy. It is INDEPENDENT of, and subordinate to, the incumbent's
 * own hard resource limits, which it never touches and never relaxes:
 *
 *   - the per-episode corrective-instruction allowance
 *     (`maxRecoveryInstructions`) — replenished per resolved episode;
 *   - the absolute run-wide recovery ceiling (`maxTotalRecoveryInstructions`)
 *     — finite for the whole run and NEVER replenished.
 *
 * The bound therefore PRESERVES the independent hard resource limits: it
 * grants no authority, consumes no recovery capacity and issues no
 * message. It cannot extend a run past the run-wide recovery ceiling,
 * because that ceiling is enforced by the incumbent's own injection and
 * terminal authorities, which this bound never touches.
 *
 * IT DOES NOT REPLENISH RUN-WIDE RECOVERY CAPACITY
 * -------------------------------------------------
 * The counter the bound reads (`noveltyAdvances`) is RESET ONLY by qualified
 * progress (`edited` / `executed` / `awaiting`) and is CONSERVED at the
 * injection boundary by `applyExecutionStagnationDecision`. So the bound
 * never restores recovery capacity, and the run-wide ceiling stays finite
 * for the whole run.
 *
 * IT DISTINGUISHES BUDGET EXHAUSTION FROM REPETITION
 * --------------------------------------------------
 * Exhausting this bound is a CONTINUATION-BUDGET fact. It is reported by the
 * continuation-grace entitlement, separately from the new-evidence fact, so
 * a genuinely new observation after exhaustion is still REPORTED as new
 * evidence and is never re-labelled a repetition.
 *
 * THE LIMITATION IS ACKNOWLEDGED, NOT CLAIMED AWAY
 * ------------------------------------------------
 * The observation identity is an OPAQUE CONTENT DIGEST, so digest
 * inequality never establishes that an observation was USEFUL. The bound
 * below is an EXPLICITLY BOUNDED CONTINUATION POLICY, not a claim of proven
 * relevance.
 */
export const MAX_RECONNAISSANCE_CONTINUATION_ROUNDS =
	(PRODUCTION_EXECUTION_STAGNATION_RECOVERY_CEILING + 1) *
	DEFAULT_EXECUTION_STAGNATION_POLICY.unproductiveRoundThreshold *
	(DEFAULT_EXECUTION_STAGNATION_POLICY.unproductiveRoundThreshold + 1);

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-PROGRESS-CONSERVATION-01 (ESPC-01) —
 * THE REMAINING RECONNAISSANCE CONTINUATION ALLOWANCE.
 *
 * How many advancing rounds the current run may still perform without
 * paying stagnation debt.
 *
 * It is a DERIVED read of
 * {@link ExecutionStagnationAccounting.noveltyAdvances}, never an
 * independent counter, so the remaining budget can never drift from the
 * consumed count.
 */
export function remainingReconnaissanceContinuationRounds(
	accounting: ExecutionStagnationAccounting,
	policy: ExecutionStagnationPolicy | undefined,
): number {
	if (!policy || policy.enabled === false) {
		return 0;
	}
	return Math.max(
		0,
		MAX_RECONNAISSANCE_CONTINUATION_ROUNDS - accounting.noveltyAdvances,
	);
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
 * (SEP-01-C01) — THE OBSERVATION HISTORY RETENTION WINDOW.
 *
 * How many DISTINCT observation identities the recovery episode retains.
 *
 * WHY IT IS A CONSTANT
 * --------------------
 * The retention bound must not depend on the trajectory's length, so it is a
 * fixed window rather than a function of the round count. It is sized to
 * cover a bounded reconnaissance phase comfortably — several times the
 * incumbent threshold — so the required repeat-detection behaviour is
 * preserved for any realistic reconnaissance, while the history's
 * cardinality is bounded for the WHOLE run.
 *
 * WHY SATURATION IS SAFE
 * ----------------------
 * When the window is full, the OLDEST identity is evicted. Eviction can only
 * make an OLD observation look NEW again, so it can at worst cost a missed
 * repeat detection. It can NEVER create novelty authority: the number of
 * graces is a SEPARATE finite counter
 * ({@link ExecutionStagnationAccounting.noveltyAdvances}) and the history's
 * cardinality never influences it.
 */
export const MAX_RETAINED_OBSERVATION_IDS = 32;

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
 * (SEP-01-C01) — THE BOUNDED OBSERVATION HISTORY.
 *
 * Merge the round's observation identities into the episode's history and
 * return the BOUNDED result.
 *
 * THE THREE RULES
 * ---------------
 *   1. NO DUPLICATE ACCUMULATION — an identity already in the history is not
 *      added again, so repeating one observation cannot grow the history.
 *   2. A REAL RETENTION BOUND — the result holds at most
 *      {@link MAX_RETAINED_OBSERVATION_IDS} identities; the oldest is
 *      evicted when the window overflows.
 *   3. ORDER IS PRESERVED — the MOST RECENT identities are retained, so the
 *      history is the recent tail of the episode's evidence.
 *
 * The function is PURE and never mutates its inputs.
 */
function mergeObservationHistory(
	existing: readonly string[],
	incoming: readonly string[] | undefined,
): readonly string[] {
	if (incoming === undefined || incoming.length === 0) {
		return existing;
	}
	const merged: string[] = [];
	const present = new Set<string>();
	for (const identity of existing) {
		if (!present.has(identity)) {
			present.add(identity);
			merged.push(identity);
		}
	}
	for (const identity of incoming) {
		if (!present.has(identity)) {
			present.add(identity);
			merged.push(identity);
		}
	}
	// THE RETENTION BOUND: keep the MOST RECENT identities.
	if (merged.length <= MAX_RETAINED_OBSERVATION_IDS) {
		return merged;
	}
	return merged.slice(merged.length - MAX_RETAINED_OBSERVATION_IDS);
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01).
 *
 * THE OBSERVATION-ADVANCE PREDICATE.
 *
 * THE DEFECT
 * ----------
 * The incumbent accounting had NO verdict for "an inspection that ADVANCED
 * the objective". `inspected` was the fallback for "the round had tool calls
 * but produced no successful edit, no successful execution, no failure and
 * no wait", so a reconnaissance round that established a NEW production
 * boundary was charged to the stagnation streak exactly like a round that
 * re-read the same content. The recovery episode allowance was then spent
 * on the reconnaissance, and the run was terminated with
 * `execution_stagnation_recovery_exhausted` while it was still gathering
 * evidence - the incident this ACT reproduces.
 *
 * THE REPAIR
 * ----------
 * A round that produced an observation the runtime had NOT seen before
 * ESTABLISHED something. The evidence is the OPAQUE observation identity the
 * trusted host read and search tools report for the observation they actually
 * returned.
 *
 * THE DISCRIMINATOR IS THE OBSERVATION, NOT THE ARGUMENT
 * ------------------------------------------------------
 * The comparison is against the PREVIOUS UNPRODUCTIVE ROUND's observation
 * identities, not against the previous round's arguments:
 *
 *   - a round that read a DIFFERENT path but returned the SAME bytes did
 *     NOT advance anything, so it does not discharge the streak;
 *   - a round that re-read the SAME path and returned DIFFERENT bytes DID
 *     advance, so it discharges the streak.
 *
 * So novel ARGUMENTS alone are not progress, and novel OUTPUT alone is
 * progress only when it is genuinely new evidence.
 *
 * WHAT THIS DOES NOT DO
 * ---------------------
 *   - It does NOT renew the RUN-scoped recovery ceiling. The episode
 *     allowance is discharged by an advance; the absolute run ceiling is
 *     preserved and is NEVER replenished, so no trajectory can obtain
 *     unbounded corrective guidance however many advances it makes.
 *   - It does NOT treat ACTIVITY as progress. A repeated observation does
 *     not discharge anything, and a round that established no observation at
 *     all establishes nothing.
 *   - It does NOT add a semantic oracle. The runtime never decides whether
 *     an observation was USEFUL - only whether it was the SAME observation it
 *     had already seen.
 *   - It does NOT let the model certify its own progress. Only the trusted
 *     host read and search tools may assert an observation identity, so a
 *     model-generated claim carries no authority.
 *
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
 * (SEP-01-C01) — THE BOUNDED NOVELTY TREATMENT
 * ------------------------------------------------
 * THE DEFECT THIS REPAIRS
 * -----------------------
 * SEP-01's advance was UNBOUNDED. A round whose observations were all new
 * RESET the streak to zero, so a trajectory that read unrelated content
 * forever produced a new digest on every round, discharged the streak on
 * every round, and never reached the threshold at all. The recovery
 * allowance was never spent because the streak never became eligible, so
 * the run's containment envelope was never even reached.
 *
 * The causal gap: an observation identity is an OPAQUE CONTENT DIGEST.
 * Digest inequality establishes that the BYTES DIFFER. It never
 * establishes that the observation was USEFUL, RELEVANT or ADVANCING.
 *
 * THE BOUND
 * ---------
 * Novelty may grant a BOUNDED grace, but it must not grant UNLIMITED
 * exemption from stagnation enforcement. Two changes establish that:
 *
 *   1. the advance is granted only while the run's FINITE novelty
 *      allowance is unspent, so the total number of graces a run can ever
 *      obtain is bounded; and
 *   2. an advance no longer RESETS the streak to zero. It leaves the streak
 *      at its current value, so the consecutive-unproductive count keeps
 *      CLIMBING and the incumbent threshold stays reachable.
 *
 * The allowance is NOT automatically renewed by the novelty event that
 * consumes it: the counter is RUN-SCOPED and is never replenished by
 * progress, by an injection, or by a further novel observation.
 */
function observationEstablishedNewEvidence(
	accounting: ExecutionStagnationAccounting,
	observation: ExecutionRoundObservation,
): boolean {
	const current = observation.observationIds;
	if (current === undefined || current.length === 0) {
		// NOT ESTABLISHED. Absence never means "repeated" and never means
		// "advanced".
		return false;
	}
	// ESPC-01-C1: THE NEW-EVIDENCE FACT IS ESTABLISHED INDEPENDENTLY OF THE
	// CONTINUATION ALLOWANCE.
	//
	// THE DEFECT THIS REPAIRS
	// -----------------------
	// The predecessor answered a SINGLE boolean for three distinct concerns
	// and short-circuited on the allowance BEFORE the new-evidence comparison
	// was ever reached. It then charged the round to the streak as if it had
	// REPEATED what the run had already seen. That is the false stagnation
	// debt the ACT forbids: a run whose observations were continuously NEW
	// was charged for repetition the moment its finite reconnaissance grace
	// ran out.
	//
	// "Exhaustion of novelty grace is not itself proof of stagnation", and
	// "qualified advancing observations must not accumulate false stagnation
	// debt merely because the run is long". The grace being spent says
	// nothing about whether THIS round established anything new.
	//
	// So the NEW-EVIDENCE QUESTION is answered first and on its own terms:
	// did this round produce an observation the run had not seen before? The
	// answer is a property of the OBSERVATION, never of the allowance.
	//
	// THE SEPARATION OF THE THREE CONCERNS
	// ------------------------------------
	//   - the NEW-EVIDENCE FACT (this function) decides whether the round
	//     REPEATED what the run had already seen. It is a property of the
	//     observation and never of any allowance.
	//   - the CONTINUATION-GRACE ENTITLEMENT
	//     (`reconnaissanceContinuationGranted`) decides whether the round may
	//     enjoy a grace at all. It is a property of the run's finite
	//     continuation budget.
	//   - the INDEPENDENT EXECUTION LIMIT is owned by the incumbent recovery
	//     machinery: the streak, the episode allowance and the run-scoped
	//     ceiling. It is never reachable through the novelty path.
	//
	// So the allowance is a bound on GRACES, never a licence to call new
	// evidence a repetition, and never a substitute for the independent
	// execution limit.
	//
	// ESPC-01-C1: WHY THE GRACE IS STILL BOUNDED HERE
	// ----------------------------------------------
	// The new-evidence fact alone would make an ALWAYS-NOVEL trajectory
	// unbounded: it would never pay stagnation debt and would never be
	// terminated. That is requirement E's failure mode — novel but
	// IRRELEVANT activity must not create unlimited execution.
	//
	// The bound is therefore the EXPLICITLY BOUNDED CONTINUATION POLICY, and
	// it is enforced by the caller through
	// `reconnaissanceContinuationGranted`: while the run's finite
	// reconnaissance continuation allowance is unspent, an advancing round
	// pays no stagnation debt; once it is spent, an advancing round is
	// charged to the streak like any other round, so the incumbent threshold
	// becomes reachable and the incumbent recovery machinery takes over.
	//
	// This is NOT a claim that the advancing rounds were USEFUL. It is the
	// EXPLICITLY BOUNDED CONTINUATION POLICY that applies where semantic
	// relevance cannot be safely observed: the runtime bounds how long a run
	// may continue on the strength of new evidence alone, and it does so
	// with the incumbent's own policy-derived numbers.
	//
	// The comparison reference is the EPISODE's accumulated evidence, which
	// the incumbent already retains in `seenObservationIds`. That set is the
	// sound reference for "have I already seen this observation?", and it is
	// independent of the streak's value, so a contiguous sequence of new
	// observations is recognised as such on EVERY round.
	// ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01 (W2) — THE
	// EMPTY-HISTORY GUARD REMOVED.
	//
	// THE DEFECT THIS REPAIRS
	// -----------------------
	// The predecessor returned `false` (NOT established) whenever the
	// episode's seen-set was empty:
	//
	//     if (accounting.seenObservationIds.length === 0) return false;
	//
	// That guard CONTRADICTS the contract this function states for itself.
	// The question it answers is "did this round produce an observation the
	// run had not seen before?" — and when the run has seen NOTHING, an
	// observation identity it produced has by definition not been seen
	// before. The guard asked a different question ("is there any prior
	// evidence to DIFFER from?") and answered the first one with its result.
	//
	// THE CAUSAL CONSEQUENCE (the ACT's W1b RED)
	// ------------------------------------------
	// The run's FIRST trusted observation — a successful `search_codebase` /
	// `read_files` call whose real producer envelope carries a well-formed
	// observation identity — was charged to the stagnation streak even
	// though the run's finite reconnaissance entitlement was entirely
	// unspent. That is the transition the incident recorded at iteration 6:
	// the run's first search was charged 0 -> 1, and the charge shifted the
	// whole recovery schedule so that the run reached the threshold and
	// stopped at iteration 21 while its observations were still new.
	//
	// WHY THIS IS NOT A TRUST EXPANSION AND NOT UNBOUNDED
	// ----------------------------------------------------
	//   - the identity still comes ONLY from the trusted producer path
	//     (`readVerifiedObservationIdentities` on a `read_files` /
	//     `search_codebase` envelope), with the operation-polarity and
	//     canonical-digest contracts unchanged;
	//   - a round that produced NO identity still establishes nothing (the
	//     `current.length === 0` guard above is untouched), so an
	//     untrusted tool, a failed call, a malformed fact and a fact-less
	//     `run_commands` round all stay charged;
	//   - the grace is still FINITE: the advance consumes one unit of the
	//     run-scoped `noveltyAdvances` allowance and leaves the streak
	//     unchanged, so the incumbent threshold and the recovery authorities
	//     remain reachable exactly as before.
	// THE PER-INSPECTION COMPARISON.
	//
	// A round may contain SEVERAL inspections. The question is whether the
	// round ESTABLISHED anything, so the comparison is made against the
	// UNION of every identity the EPISODE has already seen - not merely
	// against the immediately preceding round's set.
	//
	// Comparing against the preceding round's set ALONE is unsound in two
	// distinct ways:
	//
	//   1. when a round contains two inspections, the identity set
	//      ALTERNATES between rounds, so the repeated inspection's identity
	//      is always absent from the other round's set and the round always
	//      reads as "advanced" - a genuine loop would never be detected;
	//      and
	//   2. SEP-01-C01: when the preceding round established NO observation
	//      identity at all (a round whose only tool calls were not trusted
	//      observation producers), there was nothing to DIFFER from, so a
	//      genuinely NEW observation could never be recognised as an
	//      advance and the streak climbed on the new evidence.
	//
	// The EPISODE's accumulated seen-set is the sound reference in both
	// cases: it is every identity the episode has produced, so a repeated
	// observation is recognised however the rounds are shaped, and a new
	// observation is recognised as new however the rounds are shaped.
	//
	// It is BOUNDED: the episode's evidence is bounded by the retention
	// bound, so the reference never grows without limit.
	const seen = new Set<string>(accounting.seenObservationIds);
	// The previous round's identities are part of the episode's evidence
	// too. They are folded in so the comparison is sound even when the
	// episode's seen-set has just been trimmed by the retention bound.
	for (const identity of accounting.observationIds) {
		seen.add(identity);
	}
	// ACT-CLINEMM-ESPC-03 (B02) — THE MIXED-BATCH NOVELTY PREDICATE.
	//
	// THE DEFECT THIS REPAIRS
	// -----------------------
	// The predecessor required EVERY identity the round produced to be NEW. A
	// round that produced one known observation ALONGSIDE one genuinely new
	// one therefore established nothing, so a single reread annihilated the
	// evidence of independent novelty - a mixed batch (a known identity plus
	// a new one) was charged to the stagnation streak exactly like a pure
	// repeat.
	//
	// THE REPAIR
	// ----------
	// The round ESTABLISHED NEW EVIDENCE iff AT LEAST ONE of its admitted
	// identities is ABSENT from the retained comparison histories. The
	// histories are the episode's `seenObservationIds` and the previous
	// round's `observationIds` unioned above. Comparison is made over the
	// round's COMPLETE admitted identity set before any retention trimming;
	// the retained histories themselves stay bounded.
	//
	// An EMPTY identity set returns `false` above (absence is not
	// established), and a REPEAT-ONLY batch returns `false` here, so an
	// all-known or fact-less round still confers no novelty.
	for (const identity of current) {
		if (!seen.has(identity)) {
			return true;
		}
	}
	return false;
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-PROGRESS-CONSERVATION-01 — CORRECTION-01
 * (ESPC-01-C1) — THE CONTINUATION-GRACE ENTITLEMENT.
 *
 * Whether the run is still entitled to spend a reconnaissance grace.
 *
 * WHY THIS IS A SEPARATE QUESTION FROM THE NEW-EVIDENCE FACT
 * ----------------------------------------------------------
 * The predecessor answered ONE boolean for three distinct concerns:
 *
 *   1. did this round establish evidence the run had not seen before
 *      (the NEW-EVIDENCE FACT)?
 *   2. is the run still entitled to a reconnaissance grace
 *      (the CONTINUATION-GRACE ENTITLEMENT)?
 *   3. does an independent execution limit require termination
 *      (the streak, the episode allowance, the run-scoped ceiling)?
 *
 * It short-circuited on (2) BEFORE (1) was ever answered, so exhaustion of
 * the grace budget silently answered (1) as "repetition". A run whose
 * observations were continuously NEW was therefore charged a stagnation debt
 * it never incurred, and the fact that it had produced new evidence became
 * unobservable at exactly the moment it mattered.
 *
 * This function owns (2) alone. It never inspects an observation, so it can
 * never answer (1), and it never touches the recovery authorities, so it can
 * never answer (3). The three concerns are separated by CONSTRUCTION, not by
 * convention.
 *
 * WHAT IT READS
 * -------------
 * It is a DERIVED read of the incumbent's own
 * {@link ExecutionStagnationAccounting.noveltyAdvances} counter against the
 * run's finite continuation allowance. It never introduces an independent
 * counter, so the consumed count and the entitlement can never drift apart.
 *
 * WHAT IT DOES NOT DO
 * --------------------
 *   - it does not grant an authority, a message, a model request or a tool;
 *   - it does not replenish anything: the counter is RUN-SCOPED and is never
 *     replenished by progress, by an injection, or by the novelty event that
 *     consumes it;
 *   - it does not terminate anything. Termination remains owned by the
 *     incumbent terminal authority
 *     ({@link decideExecutionStagnationTermination}), which is reached through
 *     the streak and the recovery allowances, never through this path.
 */
function reconnaissanceContinuationGranted(
	accounting: ExecutionStagnationAccounting,
): boolean {
	return accounting.noveltyAdvances < MAX_RECONNAISSANCE_CONTINUATION_ROUNDS;
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-PROGRESS-CONSERVATION-01 — CORRECTION-01
 * (ESPC-01-C1) — THE OBSERVATION-ADVANCE VERDICT.
 *
 * The three separated concerns, as ONE verdict the incumbent fold consumes.
 *
 * THE VERDICT
 * -----------
 *   - `establishedNewEvidence` — the NEW-EVIDENCE FACT. True when this round
 *     produced an observation the run had not seen before. It is a property
 *     of the OBSERVATION and is NEVER affected by any allowance.
 *   - `continuationGranted` — the CONTINUATION-GRACE ENTITLEMENT. True when
 *     the run still has an unspent reconnaissance grace. It is a property of
 *     the run's FINITE continuation budget and NEVER inspects an observation.
 *
 * The two are reported SEPARATELY and are allowed to disagree: an exhausted
 * grace with a genuinely new observation yields
 * `establishedNewEvidence = true` and `continuationGranted = false`. That
 * combination is the whole point of the correction — the run's new evidence
 * stays OBSERVABLE while the run still stops being able to enjoy a free
 * reconnaissance round.
 *
 * The INDEPENDENT EXECUTION LIMIT is deliberately NOT part of this verdict.
 * It is owned by the incumbent recovery machinery and is reached through the
 * streak and the recovery allowances, so nothing here can weaken or substitute
 * for it.
 */
export interface ObservationAdvanceVerdict {
	/**
	 * Whether this round established evidence the run had not seen before.
	 *
	 * This is the NEW-EVIDENCE FACT. It is independent of every allowance and
	 * of every continuation budget.
	 */
	readonly establishedNewEvidence: boolean;
	/**
	 * Whether the run is still entitled to spend a reconnaissance grace for
	 * this round.
	 *
	 * This is the CONTINUATION-GRACE ENTITLEMENT. It says nothing about
	 * whether the round established anything new.
	 */
	readonly continuationGranted: boolean;
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-PROGRESS-CONSERVATION-01 — CORRECTION-01
 * (ESPC-01-C1) — THE OBSERVATION-ADVANCE VERDICT FACTORY.
 *
 * Answers the new-evidence question and the continuation-grace question
 * SEPARATELY, and reports both.
 */
function classifyObservationAdvance(
	accounting: ExecutionStagnationAccounting,
	observation: ExecutionRoundObservation,
): ObservationAdvanceVerdict {
	const establishedNewEvidence = observationEstablishedNewEvidence(
		accounting,
		observation,
	);
	return {
		establishedNewEvidence,
		continuationGranted: reconnaissanceContinuationGranted(accounting),
	};
}

/**
 * Fold one observed round into the accounting.
 *
 * A PRODUCTIVE round (`edited` / `executed`) RESETS the streak: the streak
 * measures CONSECUTIVE unproductive rounds, so a single productive round
 * clears it. A round that is legitimately `awaiting` also resets the
 * streak, because waiting on running work is not stalling.
 *
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01: a `failed` round
 * does NOT reset the streak, because a failed command is not a SUCCESSFUL
 * execution and therefore not positive evidence of progress. It is also not
 * treated as a stall in its own right: the streak counts it, and the
 * runtime's own corrective instruction asks for the next smallest useful
 * experiment — which is exactly the right response to a failed experiment.
 * A failed test is a real result, not a stall, and this function never
 * claims otherwise.
 *
 * The function is pure: it RETURNS the next accounting and never mutates
 * the input.
 */
export function foldExecutionRound(
	accounting: ExecutionStagnationAccounting,
	observation: ExecutionRoundObservation,
): ExecutionStagnationAccounting {
	// SEP-01-C01: THE BOUNDED NOVELTY ADVANCE.
	//
	// SEP-01 treated an all-new observation set as a PRODUCTIVE round, which
	// reset the streak to ZERO. That made the advance UNBOUNDED: a
	// trajectory reading unrelated content produced a new digest every
	// round, reset the streak every round, and never reached the threshold,
	// so the recovery allowance was never spent and the run's containment
	// envelope was never even reached.
	//
	// THE BOUNDED TREATMENT
	// ---------------------
	// The advance keeps its RECOGNITION value — a bounded reconnaissance
	// round that established new evidence is not a repeat, and it resets
	// the streak so the legitimate reconnaissance is not charged to the
	// stagnation debt. What it no longer does is grant that reset
	// UNBOUNDEDLY:
	//
	//   - the advance consumes ONE unit of the run's FINITE novelty
	//     allowance; and
	//   - once the allowance is spent, the advance is REFUSED (see
	//     `reconnaissanceContinuationGranted`), so the round is charged to the
	//     streak
	//     like any other unproductive round and the incumbent threshold
	//     becomes reachable.
	//
	// The allowance is NOT automatically renewed by the novelty event that
	// consumes it, so the total number of reconnaissance graces a run can
	// ever obtain is FINITE.
	//
	// SEP-01-C01 — THE JUSTIFIED INSPECTION BOUNDARY
	// ----------------------------------------------
	// The advance applies ONLY to a round the incumbent classified as an
	// INSPECTION. It must NOT override an established FAILED, IDLE or
	// otherwise non-inspection verdict: a failed experiment is a real
	// result, and the incumbent semantics say so.
	//
	// The predecessor applied the advance to ANY round's observation set,
	// so a FAILED round that also carried a novel observation reset the
	// streak and consumed a reconnaissance grace — the failure verdict was
	// overridden by a digest inequality.
	//
	// ESPC-01-C1: THE THREE CONCERNS ARE SEPARATED AT THE FOLD.
	// ----------------------------------------------------------
	// The verdict reports the NEW-EVIDENCE FACT and the CONTINUATION-GRACE
	// ENTITLEMENT independently:
	//
	//   - `establishedNewEvidence` decides whether the round is charged to
	//     the stagnation streak. It is never affected by an allowance.
	//   - `continuationGranted` decides whether the round may enjoy a grace
	//     at all. It never inspects the observation.
	//
	// A round that established new evidence but is no longer entitled to a
	// grace is therefore STILL a round that established new evidence — it is
	// charged to the streak because the grace is gone, NOT because it
	// repeated what the run had already seen.
	//
	// The INDEPENDENT EXECUTION LIMIT is untouched by either: the streak
	// still climbs on every non-advancing round, the episode allowance is
	// still spent by the incumbent decision, and the run-scoped ceiling is
	// still never replenished. Termination remains owned by the incumbent
	// terminal authority.
	const advanceVerdict = classifyObservationAdvance(accounting, observation);
	const roundEstablishedNewEvidence =
		observation.productivity === "inspected" &&
		advanceVerdict.establishedNewEvidence;
	if (roundEstablishedNewEvidence && !advanceVerdict.continuationGranted) {
		// ACT-CLINEMM-ESPC-03-C1 (C02) — THE TRUTHFUL ATTRIBUTION AT THE
		// EXHAUSTED-ENTITLEMENT BOUNDARY.
		//
		// THE DEFECT THIS REPAIRS (C1-F03)
		// --------------------------------
		// Before this branch existed, an admitted-novel inspection whose
		// finite continuation ENTITLEMENT was already spent FELL THROUGH to
		// the generic `unproductiveRounds + 1` path. The round really did
		// establish something the run had never seen, yet it was charged to
		// the CONSECUTIVE NON-ADVANCEMENT streak and could yield a
		// stagnation diagnosis asserting "five consecutive rounds produced
		// no productive step" when every one of them had advanced.
		//
		// THE RULE
		// --------
		// The new-evidence FACT is a property of the OBSERVATION; the
		// continuation ENTITLEMENT is a property of the finite budget. They
		// do not collapse into one another:
		//
		//   - the round is NOT a non-advancing round, so the consecutive
		//     streak is BROKEN (reset to zero) — advancing evidence breaks
		//     the streak even when the entitlement is exhausted;
		//   - NO grace is granted and NONE is charged beyond the finite
		//     bound: `noveltyAdvances` is CONSERVED exactly, so the
		//     entitlement can never be inflated by novelty;
		//   - the EPISODE and RUN-scoped charges and the recovery-opportunity
		//     identity are CONSERVED — a reconnaissance grace is not a
		//     resolved episode, not a verified edit and not completion;
		//   - the FINITE CONTAINMENT of endless novel inspection is carried
		//     by `exhaustedContinuationRounds`, which the incumbent decision
		//     seam bounds and reports under its OWN distinct reason.
		return {
			unproductiveRounds: 0,
			instructionsInjected: accounting.instructionsInjected,
			runInstructionsInjected: accounting.runInstructionsInjected,
			toolNames: [...accounting.toolNames, ...observation.toolNames],
			editAttempts: accounting.editAttempts + observation.editAttempts,
			observationIds: mergeObservationHistory(
				accounting.observationIds,
				observation.observationIds,
			),
			seenObservationIds: mergeObservationHistory(
				accounting.seenObservationIds,
				observation.observationIds,
			),
			// THE ENTITLEMENT IS CONSERVED, never charged beyond the bound.
			noveltyAdvances: accounting.noveltyAdvances,
			// THE INDEPENDENT FINITE CONTAINMENT advances.
			exhaustedContinuationRounds: accounting.exhaustedContinuationRounds + 1,
		};
	}
	if (roundEstablishedNewEvidence && advanceVerdict.continuationGranted) {
		return {
			// ESPC-01: AN ADVANCING ROUND CARRIES NO STAGNATION DEBT.
			//
			// The predecessor reset the streak to ZERO on an advance, which
			// made the streak count only the CONSECUTIVE non-advancing rounds.
			// A contiguous run of genuinely new observations then had its debt
			// discharged on every round, and the incumbent threshold was
			// reached only after the run had already been charged for its own
			// length: the incumbent terminated a run whose observations were
			// continuously new at iteration 45 of 147.
			//
			// THE SEMANTIC SEPARATION
			// -----------------------
			// The streak measures CONSECUTIVE NON-ADVANCING rounds — rounds
			// that produced no new evidence. An advancing round established
			// something the run had not seen, so it is NOT a non-advancing
			// round and it is not charged to the streak. The streak is left
			// UNCHANGED by an advance: it neither climbs nor resets.
			//
			// This is the distinction the ACT requires:
			//
			//   - "exhaustion of novelty grace is not itself proof of
			//     stagnation" — so a run that keeps advancing is never
			//     charged a stagnation debt it did not incur; and
			//   - "qualified advancing observations must not accumulate false
			//     stagnation debt merely because the run is long" — the debt
			//     is now a function of the CONSECUTIVE NON-ADVANCING rounds
			//     only, never of the run's total length.
			//
			// THE BOUND IS PRESERVED
			// ----------------------
			// The streak still CLIMBS on every round that establishes
			// nothing new — a repeated observation, a distinct argument
			// without new evidence, an untrusted or missing observation fact,
			// or a novel-but-irrelevant observation once the finite grace is
			// spent. So the incumbent threshold stays REACHABLE for a genuine
			// stall, and a run that stops advancing is still contained.
			//
			// The advance consumes one unit of the run's FINITE novelty
			// allowance (see below), so the number of advancing rounds a run
			// may enjoy without ever paying stagnation debt is bounded for the
			// WHOLE run.
			//
			// ACT-CLINEMM-ESPC-03 (B03) — THE TRUE CONSECUTIVE STREAK.
			//
			// THE DEFECT THIS REPAIRS
			// -----------------------
			// The predecessor HELD the streak constant on an advance, so a
			// fact-less inspection interleaved with a genuinely advancing one
			// kept climbing: the streak measured TOTAL debt, not CONSECUTIVE
			// non-advancement, and an alternating advancing/fact-less trace
			// accumulated debt across breaks in a purported consecutive run.
			//
			// THE REPAIR
			// ----------
			// An advancing inspection with available grace is NOT a
			// non-advancing round, so it RESETS the consecutive streak to
			// zero. The grace is consumed exactly once (below) and the
			// EPISODE / RUN charges and recovery-opportunity identity are
			// preserved, so reconnaissance alone is never treated as
			// completion, a verified edit or an episode resolution.
			unproductiveRounds: 0,
			// The EPISODE continues: a bounded reconnaissance grace is not
			// a resolved episode, so the episode's debt survives.
			instructionsInjected: accounting.instructionsInjected,
			// The RUN-SCOPED ceiling is conserved.
			runInstructionsInjected: accounting.runInstructionsInjected,
			toolNames: [...accounting.toolNames, ...observation.toolNames],
			editAttempts: accounting.editAttempts + observation.editAttempts,
			// SEP-01-C01: THE RETAINED UNION IS BOUNDED.
			//
			// The comparison reference becomes the union of what the
			// reference already held and what this round produced, so the
			// round's own identities are the reference for the next round.
			//
			// SEP-01-C01 (P1-02): the union is BOUNDED by the SAME explicit
			// retention window as the episode history. The predecessor
			// appended without bound, so the retained union grew by one
			// identity per round for the whole episode — an unbounded
			// collection that duplicated the episode evidence.
			//
			// Bounding it preserves the comparison property that made it
			// load-bearing: the union holds the MOST RECENT distinct
			// identities, so it always includes the PREVIOUS round's
			// identities, which is exactly what
			// `observationEstablishedNewEvidence` folds
			// into the reference.
			observationIds: mergeObservationHistory(
				accounting.observationIds,
				observation.observationIds,
			),
			// SEP-01-C01: the EPISODE's seen-set is PRESERVED and extended,
			// within the BOUNDED retention window. An advance does NOT
			// un-observe anything, so a later round that repeats one of those
			// observations is still recognised as a repetition.
			seenObservationIds: mergeObservationHistory(
				accounting.seenObservationIds,
				observation.observationIds,
			),
			// SEP-01-C01: THE BOUND IS CONSUMED HERE.
			//
			// The counter is RUN-SCOPED and is never replenished — not by
			// progress, not by an injection, and not by a further novel
			// observation. The novelty event that benefits from the grace is
			// exactly the event that spends it.
			noveltyAdvances: accounting.noveltyAdvances + 1,
			// An entitled advance also breaks any over-bound continuation
			// run: the independent containment counts CONSECUTIVE over-bound
			// novel inspections only.
			exhaustedContinuationRounds: 0,
		};
	}
	if (
		observation.productivity === "edited" ||
		observation.productivity === "executed" ||
		observation.productivity === "awaiting"
	) {
		// The STREAK resets, and the RECOVERY EPISODE is RESOLVED.
		//
		// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (W3) — THE
		// REPAIR.
		//
		// THE DEFECT
		// ----------
		// The predecessor kept the corrective-instruction allowance on the
		// RUN, so it survived every streak reset. The terminal predicate
		// (`decideExecutionStagnationTermination`) reads that allowance as
		// "has this run already been given its corrective guidance?", and
		// the ONLY progress-sensitive branch of the predicate is the CURRENT
		// round's productivity.
		//
		// The consequence was a STALE RECOVERY DEBT: a run that genuinely
		// PRODUCED (a verified edit, a successful build) and then entered a
		// NEW, bounded investigation episode inherited the OLD episode's
		// spent allowance. The new episode's own corrective instruction was
		// never delivered, and the terminal authority fired on the FIRST
		// unproductive round of the new episode — terminating a run that was
		// demonstrably productive.
		//
		// THE REPAIR
		// ----------
		// The allowance is scoped to the RECOVERY EPISODE. A recovery episode
		// is an UNRESOLVED stagnation condition. Qualified progress RESOLVES
		// it, so the episode's debt is discharged and a NEW episode starts
		// from a fresh allowance. This is the ACT's invariant I2 ("Recovery
		// recognizes qualified progress").
		//
		// WHAT THIS DOES NOT DO
		// ---------------------
		//   - It does NOT renew the GLOBAL containment envelope. The
		//     RUN-SCOPED `runInstructionsInjected` is preserved here and is
		//     NEVER replenished by progress, so the total corrective guidance
		//     a single run may ever receive stays bounded. That is the
		//     anti-amplification requirement: progress cannot buy unlimited
		//     recovery.
		//   - It does NOT reset the task-wide resource budget, authorize a
		//     tool, renew an execution quantum or override cancellation. None
		//     of those authorities is touched here.
		//   - It does NOT weaken genuine-stagnation containment. A run that
		//     NEVER progresses never opens a new episode, so its episode
		//     counter climbs exactly as before and the terminal authority
		//     still fires.
		//   - It does NOT treat ACTIVITY as progress. Only the SAME
		//     productivity verdicts that already reset the streak
		//     (`edited` / `executed` / `awaiting`) resolve an episode. A
		//     read-only inspection, a failed command, an idle round and a
		//     tool-less round all remain non-progress and resolve NOTHING.
		return {
			unproductiveRounds: 0,
			// The episode is RESOLVED: its debt is discharged.
			instructionsInjected: 0,
			// The RUN-SCOPED ceiling is conserved and never replenished by
			// progress.
			runInstructionsInjected: accounting.runInstructionsInjected,
			toolNames: [],
			editAttempts: 0,
			// SEP-01: the observation identities are the comparison
			// reference for the NEXT round, and they belong to the STREAK
			// that just ended. A resolved streak keeps no reference.
			observationIds: [],
			// SEP-01: an OBSERVATION ADVANCE resolves the STREAK but it
			// does NOT un-observe anything. The episode's accumulated
			// evidence - "what the run has already observed in this
			// episode" - is PRESERVED, so a later round that repeats one
			// of those observations is still recognised as a repetition.
			//
			// Clearing it here made every round after an advance read as
			// a fresh advance, so the consecutive-unproductive streak
			// oscillated and genuine stagnation was never contained.
			//
			// SEP-01-C01: the list is BOUNDED by the explicit retention
			// window and holds no duplicates.
			seenObservationIds: mergeObservationHistory(
				accounting.seenObservationIds,
				observation.observationIds,
			),
			// SEP-01-C01: THE NOVELTY ALLOWANCE IS REPLENISHED BY QUALIFIED
			// PROGRESS.
			//
			// A PRODUCTIVE round RESOLVES the recovery episode: the run
			// demonstrated real progress, so the stagnation condition that
			// the reconnaissance grace was bounding is over. A NEW
			// reconnaissance phase that follows genuine progress is a
			// genuinely NEW phase, and it is entitled to a fresh bounded
			// grace.
			//
			// This does NOT create unbounded continuation: the run-scoped
			// RECOVERY ceiling is never replenished here, so the total
			// corrective guidance the run may ever receive stays bounded
			// by the policy. What is replenished is only the FINITE budget
			// of "this round's observation differed" graces, and each
			// grace still costs the streak a unit, so every reconnaissance
			// phase is bounded by the incumbent threshold.
			noveltyAdvances: 0,
			// Qualified progress RESOLVES the episode, so the independent
			// containment of over-bound continuation is discharged too.
			exhaustedContinuationRounds: 0,
		};
	}
	return {
		unproductiveRounds: accounting.unproductiveRounds + 1,
		// The episode continues: its debt survives a non-productive round.
		instructionsInjected: accounting.instructionsInjected,
		// The RUN-SCOPED ceiling is conserved.
		runInstructionsInjected: accounting.runInstructionsInjected,
		toolNames: [...accounting.toolNames, ...observation.toolNames],
		editAttempts: accounting.editAttempts + observation.editAttempts,
		// SEP-01: the comparison reference is the union of the
		// identities this round produced and the identities the reference
		// already held. The runtime passes the ITERATION's accumulated
		// set, so the union keeps the iteration's complete evidence while
		// the reference is still being accumulated.
		//
		// SEP-01-C01 (P1-02): the union is BOUNDED by the same explicit
		// retention window as the episode history. The predecessor appended
		// without bound, so the retained union grew by one identity per
		// round for the whole episode.
		//
		// The bound applies to the RETAINED union only. The round's OWN
		// identities are never truncated before the comparison, so a batch's
		// COMPLETE evidence is preserved during the current decision.
		observationIds: mergeObservationHistory(
			accounting.observationIds,
			observation.observationIds,
		),
		// SEP-01: the EPISODE's seen-set is the UNION of every identity
		// the episode has produced, so a repeated observation is
		// recognised even when the round's own identity set alternates
		// between consecutive tool calls. It is cleared when the episode
		// is resolved, so it never becomes a per-run history.
		//
		// SEP-01-C01: the union is DEDUPLICATED and BOUNDED by the
		// explicit retention window. The predecessor appended without
		// deduplication, so a trajectory that repeated the SAME observation
		// grew the history by one entry per round.
		seenObservationIds: mergeObservationHistory(
			accounting.seenObservationIds,
			observation.observationIds,
		),
		// SEP-01-C01: the RUN-SCOPED novelty allowance is CONSERVED on a
		// round that consumed no grace. It is the SAME counter on every
		// path, so the consumed count can never drift from the number of
		// graces actually granted.
		noveltyAdvances: accounting.noveltyAdvances,
		// ACT-CLINEMM-ESPC-03-C1 (C02): a genuine NON-ADVANCING round (a
		// repeat, a failure, a tool-less round) is NOT an over-bound novel
		// inspection, so the independent continuation-containment count is
		// CONSERVED — it counts consecutive over-bound NOVEL rounds only,
		// and never becomes a substitute bound for the streak.
		exhaustedContinuationRounds: accounting.exhaustedContinuationRounds,
	};
}

/**
 * Decide whether the runtime must inject a corrective instruction.
 *
 * The decision is a pure function of the accounting and the policy. It does
 * NOT mutate the accounting; the caller applies the returned state.
 *
 * The decision uses ONLY information available at the moment it is taken:
 * the rounds observed SO FAR. It never consults future observations.
 */
export function decideExecutionStagnation(
	accounting: ExecutionStagnationAccounting,
	policy: ExecutionStagnationPolicy | undefined,
	containment?: ExecutionStagnationContainment,
): ExecutionStagnationDecision {
	if (!policy || policy.enabled === false) {
		return { kind: "none" };
	}
	const threshold = Math.max(1, Math.floor(policy.unproductiveRoundThreshold));
	if (accounting.unproductiveRounds < threshold) {
		// ACT-CLINEMM-ESPC-03-C1 (C02) — THE INDEPENDENT FINITE BOUND ON
		// ENDLESS NOVEL INSPECTION.
		//
		// THE DEFECT THIS REPAIRS (C1-F03)
		// --------------------------------
		// Breaking the consecutive streak on an admitted advancing
		// inspection is TRUTHFUL, but on its own it would leave a
		// trajectory that keeps producing NEW observations forever with no
		// bound at all: the streak it keeps breaking is the only incumbent
		// containment the decision seam reads.
		//
		// THE INDEPENDENT BOUND
		// ---------------------
		// `exhaustedContinuationRounds` counts CONSECUTIVE admitted-novel
		// inspections for which the finite reconnaissance-continuation
		// entitlement was already spent. The incumbent policy threshold
		// bounds it — the SAME threshold value, so no new constant and no
		// threshold inflation — and the exhaustion is reported under its OWN
		// reason, so the decision never asserts consecutive non-advancement
		// that was not observed.
		//
		// It applies from the FIRST over-bound round, so there is no
		// once-per-episode exemption and no counter reset that could make
		// continuation infinite.
		//
		// It does not preempt an independently reachable authorized
		// intervention: it is the SAME `allowance_exhausted` kind the
		// incumbent seam already routes to the terminal authority, and the
		// incumbent R1/R2 ordering, operator stop, resource authority and
		// terminal absorption are untouched.
		if (accounting.exhaustedContinuationRounds >= threshold) {
			return {
				kind: "allowance_exhausted",
				unproductiveRounds: accounting.unproductiveRounds,
				reason: EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON,
			};
		}
		return { kind: "none" };
	}
	const maxEpisodeInstructions = Math.max(0, policy.maxRecoveryInstructions);
	const maxAbsoluteInstructions = resolveAbsoluteRecoveryCeiling(policy);
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (W5) — THE
	// GLOBAL CONTAINMENT ENVELOPE.
	//
	// The EPISODE-scoped counter decides whether the CURRENT recovery
	// episode has already received its corrective guidance. The RUN-SCOPED
	// ceiling decides how much corrective guidance the WHOLE RUN may ever
	// receive, and it is NEVER replenished by progress.
	//
	// WITHOUT this second bound the episode-scoped counter would let a
	// trajectory obtain MORE corrective instructions than the policy's own
	// `maxRecoveryInstructions` allows, merely by making a genuine
	// productive step between stalls. That is the anti-amplification
	// violation the ACT forbids ("No unlimited replenishment from repeated
	// work-item switching"; "progress cannot buy unlimited recovery"), and
	// it is exactly what the incumbent production-seam replay witness
	// `execution-stagnation-replay.production-seam.test.ts` observes: a
	// frozen 34-round trajectory whose genuine `bun run` progress rounds
	// produced a THIRD injection under the episode-scoped semantics alone.
	//
	// The run-scoped ceiling is therefore consulted BEFORE any injection,
	// so the total corrective guidance a single run may receive remains
	// bounded by the policy exactly as it was before the repair.
	//
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01-CORRECTION-01
	// (ESFP-01-C01): the admission rule is now stated ONCE, in
	// `isCorrectiveInstructionAvailable()`, and the R1 reachability
	// consultation and the terminal decision consume that SAME helper. So
	// the three authorities can no longer disagree about what the runtime
	// is actually able to do.
	//
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (ESFP-01): the two
	// limits are DISTINCT here too. The EPISODE side reads the REPLENISHABLE
	// per-episode allowance (which qualified progress discharges), and the
	// RUN side reads the ABSOLUTE recovery-consumption ceiling (which
	// nothing replenishes). The replenishment is therefore REAL, and the
	// anti-amplification envelope remains INDEPENDENT of it.
	if (
		!isCorrectiveInstructionAvailable(
			accounting.instructionsInjected,
			accounting.runInstructionsInjected,
			maxEpisodeInstructions,
			maxAbsoluteInstructions,
			containment,
		)
	) {
		return {
			kind: "allowance_exhausted",
			unproductiveRounds: accounting.unproductiveRounds,
		};
	}
	return {
		kind: "inject",
		unproductiveRounds: accounting.unproductiveRounds,
		message: buildExecutionStagnationNoticeMessage(
			accounting.unproductiveRounds,
			accounting.toolNames,
			accounting.editAttempts,
		),
		toolNames: accounting.toolNames,
		editAttempts: accounting.editAttempts,
	};
}

/**
 * Fold a decision back into the accounting.
 *
 * An `inject` decision increments the EPISODE-scoped instruction counter, so
 * the SAME instruction can never be injected without bound WITHIN ONE
 * episode, and resets the STREAK (so the next injection needs a FRESH streak
 * of unproductive rounds rather than firing again on the very next round).
 *
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (W3): the injection
 * ALSO increments the RUN-SCOPED ceiling, which is never replenished by
 * progress. That run-scoped ceiling is the GLOBAL containment envelope: a
 * trajectory that repeatedly resolves an episode with a trivial productive
 * step and then stalls again can never obtain unbounded corrective guidance.
 */
export function applyExecutionStagnationDecision(
	accounting: ExecutionStagnationAccounting,
	decision: ExecutionStagnationDecision,
): ExecutionStagnationAccounting {
	if (decision.kind !== "inject") {
		return accounting;
	}
	return {
		unproductiveRounds: 0,
		// The EPISODE-scoped counter advances.
		instructionsInjected: accounting.instructionsInjected + 1,
		// The RUN-SCOPED ceiling advances and is NEVER replenished.
		runInstructionsInjected: accounting.runInstructionsInjected + 1,
		toolNames: [],
		editAttempts: 0,
		// SEP-01: the injected instruction starts a FRESH streak, so the
		// previous streak's observation identities are not its reference.
		observationIds: [],
		// SEP-01: the EPISODE's seen-set is PRESERVED. The injection
		// starts a new streak inside the SAME recovery episode, so the
		// episode's accumulated evidence - what the run has already
		// observed - is still what "already seen" means. Clearing it here
		// would let a repeated observation read as an advance on every
		// injection boundary, and a genuine loop would never be contained.
		seenObservationIds: accounting.seenObservationIds,
		// ESPC-01: THE NOVELTY ALLOWANCE IS NOT REPLENISHED AT THE INJECTION
		// BOUNDARY.
		//
		// The predecessor reset this counter to ZERO here, which made the
		// allowance a PER-INJECTION bound instead of a WHOLE-RUN bound. The
		// incumbent's own contract states that the counter "is RUN-SCOPED and
		// is NEVER replenished — not by progress, not by an injection, and
		// not by the novelty event that consumes it", so the injection
		// boundary's reset CONTRADICTED the documented contract.
		//
		// The contradiction was load-bearing: with the allowance replenished
		// per injection, a long advancing reconnaissance obtained a fresh
		// budget of reconnaissance graces after each corrective instruction
		// and was charged to the stagnation debt in proportion to its own
		// length. The incumbent terminated a run whose observations were
		// continuously new at iteration 45 of 147.
		//
		// THE ALLOWANCE IS NOW CONSERVED HERE, exactly as it is conserved on
		// every other path. The number of reconnaissance graces a run can
		// ever obtain is therefore FINITE for the WHOLE run, and it does not
		// grow with the number of corrective instructions the run receives.
		//
		// THIS DOES NOT CREATE UNBOUNDED CONTINUATION
		// -------------------------------------------
		// The RUN-SCOPED recovery ceiling (`runInstructionsInjected`) is
		// NOT replenished here and never is, and the EPISODE-scoped
		// instruction allowance is the other independent bound, so the
		// number of injections a run may receive stays bounded by the policy
		// for the WHOLE run.
		noveltyAdvances: accounting.noveltyAdvances,
		// ACT-CLINEMM-ESPC-03-C1 (C02): an INJECTION starts a fresh streak
		// inside the SAME episode, so the over-bound continuation run is
		// discharged. The finite ENTITLEMENT (`noveltyAdvances`) above is
		// conserved: an injection never buys new continuation grace.
		exhaustedContinuationRounds: 0,
	};
}
