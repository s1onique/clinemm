/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-01A (MC-01A) — W3.
 *
 * THE PRIVACY-SAFE PROJECTION OF A MODEL-BEHAVIOR-TRACE PAYLOAD.
 *
 * WHY THIS MODULE EXISTS
 * ----------------------
 * The canonical incident collector projects the model-behavior trace with
 * `numericFacts(payload, MBT_NUMERIC_FACT_KEYS)` — an allowlist of SEVEN
 * numeric keys. Everything else the recorder actually held was DROPPED:
 *
 *   upstream payload (real production trace) -> ~60 populated keys
 *   exported member  (incident ZIP)           ->  5 populated keys
 *
 * The loss boundary is the EXPORT PROJECTION, not the producer, not the
 * recorder and not the ZIP writer. The metadata is AVAILABLE upstream.
 *
 * THE PROJECTION RULES (each one is a carrier rule, not a taste rule)
 * -------------------------------------------------------------------
 * 1. NUMERIC / BOOLEAN FACT — copied when the KEY is on an explicit
 *    allowlist. A number or a boolean cannot carry text, so the value slot
 *    is safe; the KEY name is the carrier risk, hence the allowlist.
 * 2. CLOSED-VOCABULARY FACT — a string value is copied only when it is a
 *    member of the closed set declared for that key. A value outside the
 *    set is DROPPED, never redacted, never replaced: it can never become a
 *    covert channel for free-form text.
 * 3. OPAQUE IDENTITY — an opaque identifier is copied only when it matches
 *    the structural shape declared for that key (a locally minted id, an
 *    HMAC fingerprint, a provider request id). These carry the CORRELATION
 *    the convergence evidence needs (model request -> tool call -> edit).
 * 4. FREE-FORM NAME — a tool NAME is never copied. A tool name is chosen by
 *    whoever registered the tool (an MCP server is a third party), so the
 *    name is free-form text. The CLOSED coarse category is copied instead,
 *    computed by the SDK's own name-only classifier.
 * 5. STRUCTURE — arrays and objects (tool name lists, file mutations,
 *    checkpoint targets) are never copied.
 *
 * NOTHING here re-derives a fact, invents a value, or substitutes a
 * default: an absent fact stays ABSENT. Missing is never zero.
 */
import { categorizeTraceTool, UNAVAILABLE_FROM_TRACE } from "@cline/shared"
import type { CommandJobState } from "./command-job-manager"

/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-01A (W1/W2): the producer's own
 * UNAVAILABLE marker.
 *
 * A field whose producer type is `number | string` is written as this
 * EXACT literal when the value was not observable. It is NOT free-form
 * text and NOT zero: it is the SDK's own closed vocabulary for
 * "unavailable", so it is preserved as a STRING of its own type and never
 * coerced into a number.
 *
 * It is imported from the SDK so the export and the producer can never
 * drift apart.
 */
const PRODUCER_UNAVAILABLE = UNAVAILABLE_FROM_TRACE

/**
 * The ALLOWED numeric and boolean facts of a model-behavior-trace payload.
 *
 * Every key below is a scalar the SDK's own producer writes. They are the
 * SIZE, COUNT and DURATION facts of the observed execution.
 *
 * A key listed here may carry EITHER a finite number OR the producer's
 * UNAVAILABLE marker; the value keeps its own type.
 */
export const MBT_NUMERIC_FACT_KEYS: ReadonlySet<string> = new Set<string>([
	//
	// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C4).
	//
	// THE LOOP-ADJUDICATION ELIGIBILITY BOOLEAN.
	//
	// Whether the adjudicated call was treated as an authorized bounded
	// observation. It is the BOOLEAN half of the decision, and it is what
	// separates an authorized observation (which is NOT counted by the loop
	// detector) from a refusal (which IS counted).
	//
	// It is a boolean FACT, so it is carried on the boolean/numeric
	// allowlist rather than as a string: the exported record keeps its own
	// type instead of being coerced to a string.
	"observationEligible",
	// tool / request shape
	"toolCount",
	"toolCallCount",
	"invalidToolCallCount",
	"messageCount",
	"toolSchemaCount",
	"toolResultCount",
	// sizes (never content)
	"systemPromptChars",
	"requestJsonChars",
	"visibleTextChars",
	"toolResultChars",
	"maxToolResultChars",
	"estimatedTextTokens",
	"outputSizeChars",
	"reasoningContentBytes",
	// provider token accounting
	"inputTokens",
	"outputTokens",
	"cacheReadTokens",
	"cacheWriteTokens",
	// ACT-CLINEMM-MODEL-CONVERGENCE-01A (W2): the PROVIDER-REPORTED
	// reasoning token count. It is written only when the provider
	// actually reported one, so an absent field means "not reported",
	// never "zero reasoning".
	"providerReportedReasoningTokens",
	// the sampling controls of the effective model configuration
	"temperature",
	"topP",
	// request preparation / budget
	"maxInputTokens",
	"userContextCeiling",
	"effectiveMaxInputTokens",
	"requestInputTokens",
	"requestTriggerTokens",
	"maxOutputTokens",
	"wireOutputTokenLimit",
	// timing
	"durationMs",
	"requestDurationMs",
	// wire attempts
	"attempt",
	// compaction
	"messagesBefore",
	"messagesAfter",
	"tokensBefore",
	"tokensAfter",
	"tokensSaved",
	"shouldCompact",
	"usedFallbackBudget",
	// edit shape
	"targetCount",
	"requestedChars",
	"requestedFileCount",
	"mutatedFileCount",
	"unmutatedFileCount",
	"observedTargetCount",
	"readBytesRequested",
	"iterations",
	// boolean facts
	"thinkingEnabled",
	"wireReasoningEnabled",
	"wireReasoningExcluded",
	"reasoningContentPresent",
	"reasoningEffortAdvertised",
	"executionInvoked",
	"hasMessage",
	"noOp",
	"writeReturned",
	"readbackAttempted",
	"readbackMatched",
	"fileExistsAfterWrite",
	"canonicalized",
	"destinationExistedBefore",
	"contextWindow",
	//
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 (W4).
	//
	// THE STAGNATION DECISION COUNTERS AND THRESHOLDS.
	//
	// The stop reason says WHICH authority stopped the run; these counters
	// and thresholds say WHY that authority believed the run was stagnant.
	// They are the facts that let an exported incident distinguish a
	// JUSTIFIED exhaustion from an UNJUSTIFIED one.
	//
	// Every one is a COUNT or a THRESHOLD — never content.
	"stagnationUnproductiveRounds",
	"stagnationEpisodeInstructionsInjected",
	"stagnationRunInstructionsInjected",
	"stagnationUnproductiveRoundThreshold",
	"stagnationMaxRecoveryInstructions",
	"stagnationMaxTotalRecoveryInstructions",
	//
	// THE CURRENT ACCOUNTING STATE AT THE DECISION BOUNDARY, and the
	// RECOVERY OUTCOME.
	//
	// `stagnationStreakEmptyAtDecision` and
	// `stagnationEpisodeAllowanceUndischargedAtDecision` are CURRENT-STATE
	// predicates evaluated at the decision boundary. They are NOT records of
	// a historical reset EVENT: the runtime does not retain the event
	// history that would establish whether the last accepted progress reset
	// the streak, so the facts are named for what they evaluate.
	//
	// `stagnationRecoveryExhausted` says the recovery budget is spent NOW,
	// and `stagnationAuthorizedInterventionReachable` says an authorized
	// intervention was still pending or reachable.
	"stagnationStreakEmptyAtDecision",
	"stagnationEpisodeAllowanceUndischargedAtDecision",
	"stagnationRecoveryExhausted",
	"stagnationExhaustionPredicatePrecedence",
	"stagnationAuthorizedInterventionReachable",
	//
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01).
	//
	// THE DECISION-EVIDENCE COUNTERS AND IDENTITIES.
	//
	// The incumbent facts above are CURRENT-STATE predicates. These are the
	// facts that make the DECISION HISTORY explainable: which progress
	// observation was accepted, which recovery attempt was charged, and how
	// much of the bounded history was retained or lost.
	//
	// Every one is a COUNT or an IDENTITY — never content.
	"stagnationLastAcceptedProgressIteration",
	"stagnationLastAcceptedProgressSeq",
	"stagnationLastRecoveryAttempt",
	"stagnationLastRecoveryChargeSeq",
	"stagnationDecisionHistoryTruncated",
	"stagnationDecisionHistoryDroppedCount",
	"stagnationDecisionHistoryDroppedFromSeq",
	"stagnationDecisionHistoryDroppedToSeq",
	"stagnationDecisionHistoryRetainedCount",
	//
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	//
	// THE STAGNATION STOP REASON.
	//
	// It is the runtime's own typed stop reason for the stagnation stop,
	// carried beside the decision evidence so an exported incident names
	// the stop that concluded the recorded decisions. It is a STRING
	// fact, so it is validated against the closed stop-reason vocabulary
	// rather than copied as free-form text.
	"stagnationStopReason",
	//
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
	//
	// THE TERMINAL EVALUATION IDENTITY AND THE APPLICATION RECORD.
	//
	// The ABORT-REQUEST boundary reports REQUESTED: the run's terminal
	// disposition is not committed there, so an applied outcome must never
	// be claimed there. The COMMITTED outcome is observed separately, at
	// the boundary that actually commits it, on the incumbent downstream
	// termination channel.
	//
	// `stagnationTerminalEvaluationSeq` is the IDENTITY of the terminal
	// evaluation the request boundary recorded; the application record
	// points AT it, so the exported evidence resolves the committed outcome
	// BY EQUALITY against the very evaluation that was concluded — never
	// by chronology and never by the mere presence of both records.
	//
	// `stagnationTerminalApplication` is the application RECORD itself,
	// carried on the downstream termination channel so it survives the
	// export. It is a bounded structure of closed-vocabulary verdicts,
	// numeric counters and opaque identities — never content.
	"stagnationTerminalEvaluationSeq",
	"stagnationTerminalApplication",
	//
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	//
	// THE APPEND-FAILURE DISCLOSURE AND THE MEASURED VOLUME.
	//
	// A record that could not be captured at all is counted here, so the
	// loss is disclosed rather than silent. The retained volume is
	// reported together with the flag that says whether it is an estimate
	// — the byte bound is enforced against the SAME estimate, so the
	// claim and the measurement cannot disagree.
	"stagnationDecisionHistoryAppendFailureCount",
	"stagnationDecisionHistoryRetainedBytes",
	"stagnationDecisionHistoryRetainedBytesIsEstimate",
	//
	// THE EFFECTIVE POLICY THE EVALUATOR CONSUMED.
	//
	// These are the thresholds and allowances the runtime's own authority
	// compared against. Carrying them through the export keeps the
	// recorded decisions explainable.
	"stagnationEffectiveUnproductiveRoundThreshold",
	"stagnationEffectiveMaxRecoveryInstructions",
	"stagnationEffectiveMaxTotalRecoveryInstructions",
	//
	// ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01 (RAO-01).
	//
	// THE AUTHORITATIVE LOGICAL-ACCOUNTING COUNTERS.
	//
	// These are the ENVELOPE'S OWN numbers, read at the decision boundary:
	// `consumedBefore` / `consumedAfter` bracket ONE admission, `allocationBefore`
	// / `allocationAfter` are the effective ceiling in force around it (a grant
	// raised during the decision is visible as a delta), `logicalAuthorization`
	// is the ABSOLUTE operator authorization, `logicalTrancheSize` the delegated
	// per-grant tranche when one exists, and `grantAllocationDelta` the headroom
	// the grant added. An absent fact stays ABSENT — nothing is defaulted.
	"consumedBefore",
	"consumedAfter",
	"allocationBefore",
	"allocationAfter",
	"logicalAuthorization",
	"logicalTrancheSize",
	"grantAllocationDelta",
])

/**
 * The CLOSED vocabularies of the string-valued facts.
 *
 * A string value is copied ONLY when it is a member of the set declared for
 * its key. A value outside the set is DROPPED — never redacted, never
 * replaced — so a string fact can never become a covert channel.
 *
 * Every set below is the SDK's OWN vocabulary, not a list invented here:
 * the edit vocabulary is `ModelBehaviorTraceEditOperation` /
 * `ModelBehaviorTraceEditApprovalOutcome` / `ModelBehaviorTraceEditFailureCategory`,
 * the budget vocabulary is `ModelBehaviorTraceBudgetSource`, the
 * provenance vocabulary is `ModelBehaviorTraceEvidenceProvenance`, the
 * finish vocabulary is `AgentModelFinishReason`, and the reasoning
 * vocabulary is `ReasoningLevel`.
 */
/**
 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C7).
 *
 * THE JOB-LIFECYCLE-STATE VOCABULARY, DERIVED FROM THE AUTHORITY.
 *
 * The lifecycle state recorded on a captured observation decision is the
 * `state` field of the job lifecycle authority (`CommandJobState`). The
 * export boundary must therefore accept EXACTLY the states that authority
 * can report.
 *
 * This list is not written out by hand: it is derived from the
 * `CommandJobState` union itself, so it cannot drift from the authority.
 * Adding a lifecycle state to the authority makes it exportable by
 * construction; removing one removes it from the export by construction.
 *
 * The `satisfies` clause makes the derivation EXHAUSTIVE: if the
 * authority gains a state and this list is not updated, the build fails
 * rather than silently dropping the new state at export time.
 */
const JOB_LIFECYCLE_STATE_VOCABULARY: ReadonlySet<string> = new Set(
	Object.keys({
		running: true,
		exited: true,
		deadline_exceeded: true,
		cancelled: true,
		spawn_failed: true,
		containment_failed: true,
	} satisfies Record<CommandJobState, true>),
)

export const MBT_STRING_FACT_VOCABULARIES: Readonly<Record<string, ReadonlySet<string>>> = {
	// ModelBehaviorTraceEditOperation
	operation: new Set<string>(["create", "replace", "insert", "update", "delete", "move"]),
	// ModelBehaviorTraceEditApprovalOutcome
	approvalOutcome: new Set<string>(["approved", "rejected", "skipped", "unavailable"]),
	// ModelBehaviorTraceEditFailureCategory
	failureCategory: new Set<string>([
		"text_not_found",
		"multiple_matches",
		"invalid_patch",
		"hunk_mismatch",
		"path_rejected",
		"permission_denied",
		"approval_rejected",
		"timeout",
		"runtime_abort",
		// ACT-CLINEMM-HAA-03-03: the scoped source-revision precondition's typed
		// refusals (closed vocabulary — a value outside it is dropped).
		"revision_invalid_assertion",
		"revision_mismatch",
		"revision_unsupported_scope",
		"revision_unavailable",
		"unknown",
	]),
	// ModelBehaviorTraceEditApplicationOutcome + the tool outcome vocabulary
	outcome: new Set<string>(["success", "error", "applied", "rejected", "failed", "timed_out"]),
	// the production loop detector's verdict
	verdict: new Set<string>(["ok", "soft", "hard"]),
	// AgentModelFinishReason
	finishReason: new Set<string>([
		"unknown",
		"stop",
		"tool-calls",
		"max-tokens",
		"content-filter",
		"aborted",
		"error",
		"completed",
	]),
	// ModelBehaviorTraceBudgetSource
	inputBudgetSource: new Set<string>(["modelMaxInputTokens", "contextWindow", "userCeiling", "fallback_128k"]),
	// ModelBehaviorTraceEvidenceProvenance
	provenance: new Set<string>(["REAL_PRODUCTION_SEAM", "INFERRED"]),
	// ModelBehaviorTraceEditDestinationScope
	destinationScope: new Set<string>(["active_workspace", "other_workspace", "outside_workspace", "unknown"]),
	// ModelBehaviorTraceEditPathInputKind
	inputPathKind: new Set<string>(["relative", "absolute"]),
	// the write-verification skip reasons
	measurementSkippedReason: new Set<string>([
		"MEASUREMENT_SKIPPED_SIZE_LIMIT",
		"READBACK_UNAVAILABLE",
		"READBACK_NOT_ATTEMPTED",
	]),
	// the runtime mode
	mode: new Set<string>(["act", "plan", "yolo", "zen", "auto"]),
	//
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 (W4).
	//
	// THE LAST ACCEPTED PROGRESS CLASSIFICATION.
	//
	// This is the runtime's OWN `classifyExecutionRound()` verdict for the
	// round that preceded the stagnation decision. It is the fact that
	// separates meaningful progress from a non-progressing round, and so it
	// is the fact that distinguishes a JUSTIFIED exhaustion from an
	// UNJUSTIFIED one.
	//
	// The set is CLOSED and mirrors `ExecutionRoundProductivity`. A value
	// outside it is DROPPED, never coerced.
	stagnationLastRoundProductivity: new Set<string>(["edited", "executed", "failed", "inspected", "idle", "awaiting"]),
	//
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 (W4).
	//
	// THE RECOVERY-EXHAUSTION REASON VOCABULARY.
	//
	// WHICH budget is CURRENTLY spent is the fact that distinguishes "the
	// per-episode corrective-instruction allowance is spent" from "the
	// whole-run recovery ceiling is spent". Both produce the SAME stop
	// reason.
	//
	// IT DOES NOT establish which budget bound FIRST. The predicate has a
	// FIXED precedence (the episode allowance is tested first), and the
	// runtime does not retain the history that would establish the actual
	// ordering. The accompanying
	// `stagnationExhaustionPredicatePrecedence` fact makes that precedence
	// explicit so a consumer cannot read a precedence artifact as a
	// historical ordering.
	//
	// The set is CLOSED and a value outside it is DROPPED, never coerced.
	stagnationCurrentlyExhaustedBy: new Set<string>(["episode_allowance", "run_ceiling", "none"]),
	stagnationExhaustionPredicatePrecedence: new Set<string>(["episode_allowance_first"]),
	// the compaction strategy
	strategy: new Set<string>(["basic", "agentic"]),
	// the serialized wire thinking mode
	wireThinkingMode: new Set<string>(["adaptive", "disabled", "enabled"]),
	// the persisted thinking selection
	requestedThinking: new Set<string>(["on", "off", "unset"]),
	// the tool call origin
	origin: new Set<string>(["model_requested"]),
	// the serialized HTTP method
	httpMethod: new Set<string>(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]),
	// ReasoningLevel + the SDK's own unavailable markers
	reasoningEffort: new Set<string>([
		"none",
		"minimal",
		"low",
		"medium",
		"high",
		"xhigh",
		"max",
		"default",
		"UNAVAILABLE_FROM_TRACE",
	]),
	wireReasoningEffort: new Set<string>([
		"none",
		"minimal",
		"low",
		"medium",
		"high",
		"xhigh",
		"max",
		"default",
		"UNAVAILABLE_FROM_TRACE",
	]),
	wireOutputConfigEffort: new Set<string>([
		"none",
		"minimal",
		"low",
		"medium",
		"high",
		"xhigh",
		"max",
		"default",
		"UNAVAILABLE_FROM_TRACE",
	]),
	// ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01: the ABORT-ORIGIN vocabulary.
	//
	// The runtime declares WHO requested a termination at the seam that
	// REQUESTS the abort (`AgentRuntimeAbortOrigin`), and the recorder
	// carries that declaration on the `run_abort_requested` record. Without
	// this vocabulary the incident-export boundary DROPPED the origin, so an
	// exported incident could say "the run aborted" but never "WHO aborted
	// it" -- the exact fact the next live incident must carry.
	//
	// The set is CLOSED and mirrors `ModelBehaviorTraceAbortOrigin`: a value
	// outside it is dropped, never coerced.
	abortOrigin: new Set<string>([
		"explicit_abort_request",
		"runtime_controlled_stop",
		"loop_detector_escalation",
		"session_disposal",
		"provider_exception",
		"unknown",
	]),
	// ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01: the TERMINAL-PATH vocabulary.
	//
	// `ModelBehaviorTraceTerminalPath` says WHICH production path produced
	// the run-terminal result. It is what distinguishes an explicit
	// cancellation (`observed_cancellation`) from a runtime-initiated
	// controlled stop (`controlled_stop`) and from a provider failure
	// (`caught_exception`).
	terminalPath: new Set<string>(["resolved_run_result", "caught_exception", "controlled_stop", "observed_cancellation"]),
	// ACT-CLINEMM-RUNTIME-CONTROLLED-STOP-CAUSAL-CLOSURE-01 (W1): the
	// STOP-AUTHORITY vocabulary.
	//
	// `runtime_controlled_stop` is ONE origin produced by SEVERAL distinct
	// authorities (the completion gate, the terminal authority, the
	// bounded-recovery latch, the observation-capacity latch and the runtime
	// hook seams). The origin alone therefore cannot say which authority
	// decided the stop -- which is exactly why an incident that carried only
	// the origin could not be diagnosed. The authority is declared BY the
	// seam that requests the stop, at the authoritative decision boundary.
	//
	// The set is CLOSED and mirrors `ModelBehaviorTraceStopAuthority`: a
	// value outside it is dropped, never coerced.
	stopAuthority: new Set<string>([
		"completion_gate",
		"terminal_authority",
		"bounded_recovery_latch",
		"observation_capacity",
		"runtime_hook",
		"mistake_tracker",
		"unclassified",
	]),
	// ACT-CLINEMM-RUNTIME-CONTROLLED-STOP-CAUSAL-CLOSURE-01 (W1): the
	// TYPED STOP-REASON vocabulary.
	//
	// The free-form `abortReason` is deliberately NOT exported (a
	// free-form string is the one shape that can carry content), so a TYPED
	// reason is what makes a controlled stop diagnosable from an exported
	// incident. The set is CLOSED and mirrors
	// `ModelBehaviorTraceStopReason`.
	stopReason: new Set<string>([
		"execution_stagnation_recovery_exhausted",
		// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W5): the
		// delivery-unresolved stagnation stop is a first-class typed reason.
		// It must survive export so a reader can tell a DELIVERY FAULT from
		// proven model non-compliance.
		"execution_stagnation_recovery_undelivered",
		// ACT-CLINEMM-ESPC-03-C1-C2 (F02) — THE INDEPENDENT
		// RECONNAISSANCE-CONTINUATION-EXHAUSTED CAUSE.
		//
		// The runtime's own typed stop-reason authority emits this token; the
		// export boundary MUST admit it or the applied cause is silently
		// dropped and collapses to a generic/old reason. It stays distinct
		// from recovery-exhausted (consecutive non-advancement) and
		// recovery-undelivered (a delivery fault).
		"execution_stagnation_reconnaissance_continuation_exhausted",
		"bounded_recovery_exhausted",
		"observation_capacity_exhausted",
		"completion_hold_dead_end",
		"twl_control_plane_bound_exhausted",
		"twl_work_plane_admission_denied",
		"operator_cancellation",
		"unclassified",
	]),
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1):
	//
	// THE STAGNATION STOP REASON VOCABULARY.
	//
	// It is the SAME closed vocabulary as the incumbent `stopReason` fact:
	// the runtime's own typed stop-reason authority. It is not a second
	// list that could drift from the first.
	stagnationStopReason: new Set<string>([
		"execution_stagnation_recovery_exhausted",
		// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W5): the
		// delivery-unresolved stagnation stop. Same closed vocabulary as the
		// `stopReason` fact above — never a second list that could drift.
		"execution_stagnation_recovery_undelivered",
		// ACT-CLINEMM-ESPC-03-C1-C2 (F02): same closed vocabulary as the
		// `stopReason` fact above — never a second list that could drift.
		"execution_stagnation_reconnaissance_continuation_exhausted",
		"bounded_recovery_exhausted",
		"observation_capacity_exhausted",
		"completion_hold_dead_end",
		"twl_control_plane_bound_exhausted",
		"twl_work_plane_admission_denied",
		"operator_cancellation",
		"unclassified",
	]),
	// ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01: the RUN-TERMINAL status.
	//
	// This is the ABORT OCCURRENCE fact, kept distinct from the origin and
	// from the cause.
	status: new Set<string>(["completed", "aborted", "failed"]),
	//
	// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C4).
	//
	// THE LOOP-ADJUDICATION DECISION VOCABULARY.
	//
	// This is the AUTHORITATIVE REFUSAL CLASSIFICATION of a loop
	// adjudication: the closed set of source-derived reasons the host
	// predicate can report. It is what distinguishes "the agent polled a
	// job that does not exist" from "the agent polled a job owned by
	// another session" from "the agent waited on a job whose deadline
	// passed" — the facts the next live incident needs.
	//
	// The set is CLOSED and mirrors `LoopObservationDecisionReason` (the
	// SDK's canonical definition): a value outside it is dropped, never
	// coerced. `refusal_reason_unavailable` is the honest report of a
	// refusal whose cause the authority did not state.
	observationReason: new Set<string>([
		"non_observation_operation",
		"invalid_observation_arguments",
		"unknown_or_stale_target",
		"terminal_target",
		"absent_caller_identity",
		"owner_mismatch",
		"deadline_expired",
		"authorized_bounded_observation",
		"authority_predicate_absent",
		"authority_predicate_threw",
		"refusal_reason_unavailable",
	]),
	//
	// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C4).
	//
	// THE REQUEST-MODE VOCABULARY.
	//
	// The requested observation MODE, derived by the host from the SHAPE of
	// the observation arguments (never their values). It distinguishes a
	// plain status read from a bounded wait from a batch read of every
	// outstanding job.
	observationRequestMode: new Set<string>(["single_read", "single_wait", "all_outstanding", "not_applicable"]),
	//
	// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C4).
	//
	// THE OPERATION-CLASS VOCABULARY.
	//
	// Whether the adjudicated call was the observation operation at all.
	observationOperationClass: new Set<string>(["observation", "other"]),
	//
	// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C4).
	//
	// THE JOB-LIFECYCLE-STATE VOCABULARY.
	//
	// The authoritative lifecycle state of the target job at decision time.
	// It is the fact that separates "the job is genuinely running" from
	// "the job is terminal".
	// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C7).
	//
	// THE VOCABULARY IS DERIVED FROM THE AUTHORITY, NOT COPIED.
	//
	// The predecessor maintained an INDEPENDENT literal list
	// (`running` / `succeeded` / `failed` / `cancelled` / `timeout`).
	// That list did NOT match the job lifecycle authority: the authority
	// reports `exited` / `deadline_exceeded` / `spawn_failed` /
	// `containment_failed`, and NEVER reports `succeeded` / `failed` /
	// `timeout`. Every legitimate lifecycle state was therefore SILENTLY
	// DROPPED at the export boundary, while three tokens that can never
	// occur were admitted.
	//
	// The allowlist is now DERIVED from the `CommandJobState` union, so it
	// cannot drift from the authority again: a new lifecycle state becomes
	// exportable by construction, and a removed one is dropped by
	// construction. There is no second list to keep in sync.
	observationJobState: JOB_LIFECYCLE_STATE_VOCABULARY,
	//
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01).
	//
	// THE DECISION-EVIDENCE CLOSED VOCABULARIES.
	//
	// Every string the decision evidence carries is a CLOSED token drawn
	// from the SDK's own decision-history vocabulary. A value outside the
	// set is DROPPED — never redacted, never replaced — so a decision fact
	// can never become a covert channel for free-form text.
	//
	// `stagnationTerminalEvaluation` names the evaluation that CONCLUDED
	// the recovery was exhausted; `stagnationTerminalOutcome` names the
	// outcome AT THE BOUNDARY THAT REPORTED IT. They are distinct facts:
	// an evaluation is not an application.
	//
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
	//
	// `requested` is the outcome the ABORT-REQUEST boundary reports: the
	// stop was concluded and requested there, but the run's terminal
	// disposition was not yet committed, so an applied outcome MUST NOT be
	// claimed there. `applied` and `not_applied` are the outcomes the
	// DISPOSITION-COMMIT boundary observes, and they are observed SEPARATELY
	// — they are never reported at the request boundary.
	stagnationTerminalEvaluation: new Set<string>(["recovery_exhausted"]),
	stagnationTerminalOutcome: new Set<string>(["requested", "applied", "not_applied"]),
	//
	// The productivity verdict of a recorded round. The set mirrors
	// `ExecutionRoundProductivity` in the SDK.
	stagnationDecisionHistoryProductivity: new Set<string>(["edited", "executed", "failed", "inspected", "idle", "awaiting"]),
	//
	// ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01 (RAO-01).
	//
	// THE LOGICAL-ADMISSION RECEIPT VOCABULARIES.
	//
	// Every string the receipt carries is a CLOSED token drawn from the
	// admission authority's own vocabulary, so the receipt can never become a
	// covert channel for free-form text. A value outside the set is DROPPED.
	//
	//   admissionSite      — WHICH production seam took the decision: the
	//                        ordinary per-iteration logical operation or the
	//                        R2 auxiliary bounded-objective selection
	//                        inference (IAC-01). They are distinct logical
	//                        operations against ONE task-global authority.
	//   admissionOutcome   — the envelope's own decision.
	//   admissionRefusalReason — the envelope's own `AgentResourceDenialReason`.
	//   grantOutcome       — whether a delegated additive grant was decided
	//                        during this admission.
	//   grantRefusalReason — the grant authority's own refusal vocabulary.
	admissionSite: new Set<string>(["iteration", "auxiliary_selection"]),
	admissionOutcome: new Set<string>(["admitted", "denied"]),
	admissionRefusalReason: new Set<string>([
		"LOGICAL_REQUEST_LIMIT_EXHAUSTED",
		"PHYSICAL_ATTEMPT_LIMIT_EXHAUSTED",
		"PROVIDER_QUOTA_EXHAUSTED",
		"TASK_DEADLINE_EXHAUSTED",
		"RESOURCE_ACCOUNTING_UNAVAILABLE",
	]),
	grantOutcome: new Set<string>(["granted", "refused"]),
	grantRefusalReason: new Set<string>([
		"RESOURCE_ACCOUNTING_UNAVAILABLE",
		"PROVIDER_QUOTA_EXHAUSTED",
		"NO_DELEGATED_AUTHORITY",
		"NO_ABSOLUTE_AUTHORIZATION",
		"NO_EVIDENCE_IDENTITY",
		"EVIDENCE_ALREADY_CONSUMED",
		"NO_ALLOCATION",
		"ABSOLUTE_AUTHORIZATION_REACHED",
	]),
}

/**
 * The OPAQUE identity facts and the STRUCTURAL SHAPE each must match.
 *
 * These carry the CORRELATION the convergence evidence needs (one model
 * request -> its tool calls -> its edits) and each is an identifier the
 * SYSTEM minted or a keyed fingerprint — never user text. The shape is
 * enforced so a value that carries free-form text is dropped rather than
 * exported.
 */
export const MBT_OPAQUE_IDENTITY_SHAPES: Readonly<Record<string, RegExp>> = {
	// the runtime's tool-call identity
	toolCallId: /^[A-Za-z0-9_-]{1,64}$/,
	//
	// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C4).
	//
	// THE RECOGNIZED JOB IDENTITY OF THE ADJUDICATED OBSERVATION.
	//
	// This is the job the HOST recognized: it was minted by the job
	// lifecycle authority and it is in the authoritative active map. Its
	// shape is the host's own job-identifier shape (bounded, no free-form
	// text), so a value that could carry model content is DROPPED rather
	// than exported.
	//
	// An UNRECOGNIZED job id never reaches this boundary at all: the
	// host omits it from the decision (C3), so there is nothing here for
	// the shape to reject.
	observationJobId: /^[A-Za-z0-9_-]{1,64}$/,
	// the provider's request identity (the wire attempt's own id)
	requestId: /^[A-Za-z0-9_-]{1,64}$/,
	//
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	//
	// THE RUN-UNIQUE RECOVERY ATTEMPT REFERENCE.
	//
	// It is minted by the runtime as `recovery_attempt_<runId>_<ordinal>`,
	// so it carries no content: it is an opaque identity, never a prompt,
	// a tool name, a command or a message.
	recoveryAttemptRef: /^[A-Za-z0-9_-]{1,128}$/,
	// the keyed fingerprints (file identity, argument fingerprint)
	fileIdentity: /^[0-9a-f]{16,64}$/,
	argumentFingerprint: /^[0-9a-f]{16,64}$/,
	actualContentFingerprint: /^[0-9a-f]{16,64}$/,
	intendedContentFingerprint: /^[0-9a-f]{16,64}$/,
	executorCwdIdentity: /^[0-9a-f]{16,64}$/,
	//
	// ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01 (RAO-01).
	//
	// THE AGENT IDENTITIES OF THE ADMITTING RUNTIME.
	//
	// `agentId` is the id the runtime minted for itself (`createUID("agent")`)
	// and `parentAgentId` is the delegated parent's id when the runtime is a
	// child. They are SYSTEM-MINTED opaque identities, so a parent admission
	// and a child admission that charge the SAME task-global envelope are
	// distinguishable without inventing a diagnostic-only identifier.
	agentId: /^[A-Za-z0-9_-]{1,64}$/,
	parentAgentId: /^[A-Za-z0-9_-]{1,64}$/,
}

/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-01A (W2): the CONFIGURED identity facts
 * the producer writes into the effective-model-configuration payload.
 *
 * The SDK deliberately distinguishes FOUR identities for the same model:
 *
 *   selectedProviderId / selectedModelId   - what the user chose
 *   runtimeProviderId  / runtimeModelId    - what the SDK resolved
 *   providerConfirmedModelId               - what the SERVER reported
 *
 * Each is exported under ITS OWN NAME, so a reader can never mistake the
 * user selection for the provider-confirmed identity. That distinction is
 * the SDK's own, and it is preserved here rather than flattened.
 *
 * The shape is a bounded identifier: no whitespace, no free-form text.
 */
export const MBT_CONFIGURED_IDENTITY_SHAPES: Readonly<Record<string, RegExp>> = {
	selectedProviderId: /^[A-Za-z0-9._:-]{1,128}$/,
	selectedModelId: /^[A-Za-z0-9._:-]{1,128}$/,
	runtimeProviderId: /^[A-Za-z0-9._:-]{1,128}$/,
	runtimeModelId: /^[A-Za-z0-9._:-]{1,128}$/,
	providerConfirmedModelId: /^[A-Za-z0-9._:-]{1,128}$/,
}

/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-01A (W2): the BUILD identity facts.
 *
 * They bind an observation to the artifact that produced it: the source
 * head, the extension version and the SHA-256 of the installed bundle
 * bytes. A git head and a bundle digest carry no free-form text.
 */
export const MBT_BUILD_IDENTITY_SHAPES: Readonly<Record<string, RegExp>> = {
	sourceHead: /^[0-9a-f]{7,64}$/,
	extensionBundleSha256: /^[0-9a-f]{64}$/,
	extensionVersion: /^[A-Za-z0-9.+-]{1,64}$/,
}

/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-01A (W1): the RECORD-LEVEL identity.
 *
 * PROVENANCE, NOT JUST SHAPE
 * --------------------------
 * A shape alone cannot establish that an identifier is authoritative: any
 * producer could put a well-shaped string in a payload. The provenance of
 * these facts is therefore established by WHERE they are read from:
 *
 *   - they are read ONLY from the record's OWN top-level properties, the
 *     slots the recorder stamps from the producer's observation, and
 *   - a payload-borne value of the same name is NEVER promoted to an
 *     identity (the payload projection carries no invocation identity at
 *     all), and
 *   - an INHERITED property is never read, so a prototype cannot supply
 *     an identity.
 *
 * The class of each fact is fixed by its producer:
 *
 *   traceId        RECORDER_MINTED   - one id per recorder instance
 *   modelRequestId PRODUCER_MINTED   - one id per issued provider attempt
 *   providerId     CONFIGURED        - the configured provider identity
 *   modelId        CONFIGURED        - the configured model identity
 *   iteration      PRODUCER_COUNTER  - the agent iteration number
 */
export type MbtIdentityClass = "RECORDER_MINTED" | "PRODUCER_MINTED" | "CONFIGURED" | "PRODUCER_COUNTER"

interface MbtIdentityRule {
	readonly identityClass: MbtIdentityClass
	readonly shape: RegExp
	readonly maxLength: number
}

/**
 * The RECORD-LEVEL identity rules.
 *
 * The shapes are the PRODUCERS' OWN mint formats, measured from the
 * production source (`mintTraceId()` and `createUID("model_request", …)`),
 * so an identifier that does not match them is dropped rather than
 * exported.
 */
export const MBT_RECORD_IDENTITY_RULES: Readonly<Record<string, MbtIdentityRule>> = {
	// mintTraceId(): `mbt_` + 24 hex characters
	traceId: { identityClass: "RECORDER_MINTED", shape: /^mbt_[0-9a-f]{24}$/, maxLength: 64 },
	// createUID("model_request", 21): `model_request_` + 21 nanoid chars
	modelRequestId: { identityClass: "PRODUCER_MINTED", shape: /^model_request_[A-Za-z0-9_-]{1,64}$/, maxLength: 96 },
	// the configured provider identity (a bounded identifier)
	providerId: { identityClass: "CONFIGURED", shape: /^[A-Za-z0-9._:-]{1,128}$/, maxLength: 128 },
	// the configured model identity (a bounded identifier)
	modelId: { identityClass: "CONFIGURED", shape: /^[A-Za-z0-9._:-]{1,128}$/, maxLength: 128 },
}

/**
 * The identity class of every exported record-level identity.
 *
 * It is exported so a CONSUMER can qualify the provenance of what it
 * reads: `RECORDER_MINTED` and `PRODUCER_MINTED` are system-minted
 * correlation identities, `CONFIGURED` are the configured provider/model
 * identities, and `PRODUCER_COUNTER` is an observed counter.
 */
export const MBT_RECORD_IDENTITY_CLASSES: Readonly<Record<string, MbtIdentityClass>> = Object.freeze(
	Object.fromEntries(Object.entries(MBT_RECORD_IDENTITY_RULES).map(([key, rule]) => [key, rule.identityClass])),
)

/**
 * Read ONE own, plain data property, safely.
 *
 * An inherited property is never read: a prototype cannot supply an
 * identity. An accessor property is refused: the export never invokes a
 * getter.
 */
function ownValue(record: Record<string, unknown>, key: string): unknown {
	if (!Object.hasOwn(record, key)) {
		return undefined
	}
	const descriptor = Object.getOwnPropertyDescriptor(record, key)
	if (descriptor === undefined || !("value" in descriptor)) {
		return undefined
	}
	return descriptor.value
}

/**
 * Project the RECORD-LEVEL identity of one model-behavior-trace record.
 *
 * The result carries ONLY the identities that are present, and each one
 * only when it is an own, plain, well-shaped value of the producer's own
 * mint format. An absent identity stays ABSENT — it is never defaulted,
 * never inferred from a timestamp and never borrowed from a payload.
 */
export function projectMbtIdentity(record: unknown): Record<string, unknown> {
	if (!record || typeof record !== "object" || Array.isArray(record)) {
		return {}
	}
	const source = record as Record<string, unknown>
	const out: Record<string, unknown> = {}

	for (const [key, rule] of Object.entries(MBT_RECORD_IDENTITY_RULES)) {
		const value = ownValue(source, key)
		if (typeof value !== "string") {
			continue
		}
		if (value.length > rule.maxLength || !rule.shape.test(value)) {
			continue
		}
		out[key] = value
	}

	// `iteration` is a PRODUCER COUNTER: it stays a NUMBER. It is never
	// coerced into a string and never zeroed when absent.
	const iteration = ownValue(source, "iteration")
	if (typeof iteration === "number" && Number.isFinite(iteration) && Number.isInteger(iteration) && iteration >= 0) {
		out.iteration = iteration
	}

	return out
}

/**
 * The ENVELOPE fields of one model-behavior-trace record.
 *
 * They are the record's own bookkeeping: the sequence number, the
 * timestamp, the event kind, the evidence-boundary classification and the
 * three identity slots the recorder stamps.
 *
 * `event` and `evidenceBoundary` are VALUE-bearing slots, so they are
 * validated against CLOSED vocabularies: an out-of-set value is DROPPED,
 * never redacted and never replaced.
 */
export const MBT_ENVELOPE_VOCABULARIES: Readonly<Record<string, ReadonlySet<string>>> = {
	// ModelBehaviorTraceEvidenceBoundary
	evidenceBoundary: new Set<string>(["observed", "partial_identity", "no_identity", "synthesized", "inferred_budget"]),
}

/**
 * The event kinds the producer emits.
 *
 * The set is the SDK's OWN `ModelBehaviorTraceEvent` union, mirrored as a
 * runtime vocabulary so an event slot can never become a covert channel
 * for free-form text.
 */
export const MBT_EVENT_KINDS: ReadonlySet<string> = new Set<string>([
	"model_config",
	"effective_model_config",
	"model_request_start",
	"model_request_finish",
	"model_request_error",
	"model_request_abort",
	"model_wire_reasoning",
	"tool_start",
	"tool_finish",
	"edit_attempt",
	"edit_application",
	"edit_failure",
	"edit_target_resolved",
	"edit_write_verification",
	"edit_checkpoint_observation",
	"process_observation",
	"loop_verdict",
	"compaction_diagnostics",
	"compaction_completed",
	"run_abort_requested",
	"run_terminated",
	// ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01 (RAO-01): the task-global
	// logical admission receipt. Registering the kind here is what makes the
	// record EXPORTABLE: the projection validates `event` against this closed
	// set, so an unregistered kind would be dropped from the incident archive
	// instead of carried into it.
	"logical_admission",
	"filesystem_permission_observation",
])

/**
 * The ENVELOPE projection of one record.
 *
 * Every value is read as an OWN, plain data property: an inherited
 * property is never read and a getter is never invoked.
 */
function projectMbtEnvelope(record: Record<string, unknown>): Record<string, unknown> {
	const out: Record<string, unknown> = {}

	const seq = ownValue(record, "seq")
	if (typeof seq === "number" && Number.isFinite(seq)) {
		out.seq = seq
	}

	const timestamp = ownValue(record, "timestamp")
	if (typeof timestamp === "string" && timestamp.length > 0 && timestamp.length <= 64) {
		out.timestamp = timestamp
	}

	const event = ownValue(record, "event")
	if (typeof event === "string" && MBT_EVENT_KINDS.has(event)) {
		out.event = event
	}

	const boundary = ownValue(record, "evidenceBoundary")
	if (typeof boundary === "string" && MBT_ENVELOPE_VOCABULARIES.evidenceBoundary?.has(boundary)) {
		out.evidenceBoundary = boundary
	}

	for (const key of ["sessionId", "taskId", "runId"]) {
		const value = ownValue(record, key)
		if (typeof value === "string" && value.length > 0 && value.length <= 256) {
			out[key] = value
		}
	}

	return out
}

/**
 * Project ONE model-behavior-trace RECORD into its privacy-safe form.
 *
 * The result is the ENVELOPE (the record's bookkeeping), the RECORD-LEVEL
 * IDENTITY (the producer-stamped correlation facts) and the PROJECTED
 * PAYLOAD. Nothing else reaches the export.
 */
export function projectMbtRecord(record: unknown): Record<string, unknown> {
	if (!record || typeof record !== "object" || Array.isArray(record)) {
		return {}
	}
	const source = record as Record<string, unknown>
	return {
		...projectMbtEnvelope(source),
		...projectMbtIdentity(source),
		payload: projectMbtPayload(source.payload),
	}
}

/**
 * Project ONE model-behavior-trace payload into its privacy-safe form.
 *
 * The result carries the OPERATIONAL metadata the convergence evidence
 * needs — the sizes, counts, durations, token accounting, the closed
 * classification facts and the opaque correlation identities — and nothing
 * that can carry user text.
 *
 * An absent fact stays ABSENT. Nothing is defaulted and nothing is zeroed.
 */
export function projectMbtPayload(payload: unknown): Record<string, unknown> {
	if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
		return {}
	}
	const source = payload as Record<string, unknown>
	const out: Record<string, unknown> = {}

	for (const [key, value] of Object.entries(source)) {
		//
		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01).
		//
		// (5a) THE BOUNDED DECISION HISTORY.
		//
		// The decision history is an ARRAY of bounded records, so the
		// incumbent "structures are never copied" rule would drop it
		// silently. It is projected HERE instead: every record is reduced
		// to closed-vocabulary verdicts, numeric counters, boolean
		// predicates and opaque identities. Nothing in a record can carry
		// user text, so the projection is exactly as safe as the scalar
		// rules.
		//
		// The projection is ADDITIVE and BOUNDED: it adds one key, and the
		// number of projected records is capped so a malformed producer
		// cannot inflate the export.
		if (key === "stagnationDecisionHistory") {
			const projected = projectStagnationDecisionHistory(value)
			if (projected.length > 0) {
				out[key] = projected
			}
			continue
		}
		//
		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
		//
		// (5b) THE TERMINAL APPLICATION RECORD.
		//
		// The application record is a SINGLE bounded structure, so it is
		// projected here for the same reason the decision history is: the
		// incumbent "structures are never copied" rule would drop it
		// silently.
		//
		// It is projected with the SAME per-record rules the decision
		// history uses — closed-vocabulary verdicts, numeric counters and
		// opaque identities only — so it can never carry user text. It is
		// projected as a decision-history record, so the exported evidence
		// resolves the committed outcome BY IDENTITY against the very
		// evaluation the request boundary recorded.
		if (key === "stagnationTerminalApplication") {
			const projected = projectStagnationDecisionHistory([value])
			if (projected.length > 0) {
				out[key] = projected[0]
			}
			continue
		}
		//
		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03
		// (DEC-01-C3).
		//
		// (5c) THE READ-ONLY DECISION SNAPSHOT.
		//
		// The snapshot is a SINGLE bounded structure, so it is projected
		// here for the same reason the decision history and the terminal
		// application are: the incumbent "structures are never copied" rule
		// would drop it silently.
		//
		// It is projected with the SAME closed-vocabulary, numeric-counter
		// and opaque-identity rules the decision history uses, and its own
		// retained RECORDS are projected with the incumbent decision-history
		// projection. It therefore cannot carry user text.
		//
		// The snapshot is an INDEPENDENTLY IDENTIFIABLE capture-time
		// observation: it carries its own availability token and its own
		// observation timestamp, so a consumer can always tell a live
		// observation apart from the terminal decision evidence.
		if (key === "stagnationDecisionSnapshot") {
			const projected = projectStagnationDecisionSnapshot(value)
			if (projected !== undefined && Object.keys(projected).length > 0) {
				out[key] = projected
			}
			continue
		}
		// (1) NUMERIC / BOOLEAN FACT, on the explicit allowlist.
		if (typeof value === "boolean") {
			if (MBT_NUMERIC_FACT_KEYS.has(key)) {
				out[key] = value
			}
			continue
		}
		if (typeof value === "number") {
			if (MBT_NUMERIC_FACT_KEYS.has(key) && Number.isFinite(value)) {
				out[key] = value
			}
			continue
		}
		if (typeof value !== "string") {
			// (5) STRUCTURE: arrays and objects are never copied.
			continue
		}
		// (2) CLOSED-VOCABULARY FACT.
		const vocabulary = MBT_STRING_FACT_VOCABULARIES[key]
		if (vocabulary !== undefined) {
			if (vocabulary.has(value)) {
				out[key] = value
			}
			continue
		}
		// (3) OPAQUE IDENTITY, on the declared structural shape.
		const shape = MBT_OPAQUE_IDENTITY_SHAPES[key]
		if (shape !== undefined && shape.test(value)) {
			out[key] = value
			continue
		}
		// (3b) CONFIGURED identity (the SDK's own selected/runtime/confirmed
		// model identities) and BUILD identity (the source head, the
		// extension version and the bundle digest).
		const configured = MBT_CONFIGURED_IDENTITY_SHAPES[key] ?? MBT_BUILD_IDENTITY_SHAPES[key]
		if (configured !== undefined && configured.test(value)) {
			out[key] = value
			continue
		}
		// (4) FREE-FORM NAME: never copied. The closed coarse category is
		// copied instead, computed by the SDK's own NAME-ONLY classifier.
		if (key === "toolName") {
			out.toolCategory = categorizeTraceTool(value)
		}
	}

	return out
}

/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01).
 *
 * The maximum number of decision-history records the EXPORT projects.
 *
 * It mirrors the SDK's own retained capacity, so the export never carries
 * more records than the runtime retained, and a malformed producer cannot
 * inflate the exported archive.
 */
const MBT_DECISION_HISTORY_MAX_RECORDS = 512

/**
 * The CLOSED vocabulary of a decision-history record's kind.
 */
const MBT_DECISION_HISTORY_KINDS: ReadonlySet<string> = new Set<string>([
	"round_observation",
	"round_accounting",
	"progress_acceptance",
	"recovery_evaluation",
	"recovery_charge",
	"recovery_injection",
	// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2 — the qualified
	// invocation-outcome kind. Without this entry the export projection would
	// DROP every `recovery_delivery` record, so the established-opportunity
	// evidence could never reach a reader even though the runtime produced it.
	"recovery_delivery",
	// ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1) — the
	// bounded observer-boundary evaluation. Without this entry the export
	// projection would DROP every observer record, so the identity-bound
	// observer facts could never reach an incident bundle even though the
	// runtime produced them.
	"recovery_observer_evaluation",
	"terminal_evaluation",
	"terminal_application",
])

/**
 * The CLOSED vocabulary of a decision-history record's transition.
 */
const MBT_DECISION_HISTORY_TRANSITIONS: ReadonlySet<string> = new Set<string>([
	"advanced",
	"preserved",
	"streak_reset",
	"episode_reset",
	"episode_reset_run_preserved",
	"episode_charged",
	"none",
])

/**
 * The CLOSED vocabulary of a decision-history record's evaluation reason.
 */
const MBT_DECISION_HISTORY_EVALUATION_REASONS: ReadonlySet<string> = new Set<string>([
	"below_threshold",
	"available",
	"episode_allowance_exhausted",
	"run_ceiling_exhausted",
	"both_exhausted",
	"policy_absent",
	// ACT-CLINEMM-ESPC-03-C1-C2 (F02) — THE INDEPENDENT RECONNAISSANCE CAUSE.
	// The runtime records this evaluation reason at the recovery-evaluation
	// boundary; the export boundary must admit it or the cause is dropped and
	// the evaluation record silently loses the limit that bound the stop.
	"reconnaissance_continuation_exhausted",
])

/**
 * The CLOSED vocabulary of a decision-history record's injection outcome.
 *
 * ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01 (SRA-01).
 *
 * The vocabulary is extended by the tokens the runtime can now OBSERVE. The
 * projection MUST accept them: a closed vocabulary that dropped a token the
 * runtime emits would silently discard the very fact the repair exists to
 * record — the loss would be indistinguishable from "never happened".
 *
 * `prepared_not_injected` is RETAINED so that records captured before the
 * repair remain readable.
 */
const MBT_DECISION_HISTORY_INJECTION_OUTCOMES: ReadonlySet<string> = new Set<string>([
	"injected",
	"prepared_not_injected",
	"prepared_transcript_not_delivered",
	"superseded",
	"unknown",
])

/**
 * The CLOSED vocabulary of a decision-history record's terminal outcome.
 */
const MBT_DECISION_HISTORY_TERMINAL_OUTCOMES: ReadonlySet<string> = new Set<string>(["requested", "applied", "not_applied"])

/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
 *
 * THE PREPARATION REQUEST IDENTITY SHAPE.
 *
 * `createUID("req")` mints `req_` + a nanoid suffix. It is the id the
 * runtime records for the request a corrective instruction became part of,
 * and it is the SAME identity the request is issued under across provider
 * retries — so it is the correct join key for the recovery-charge ->
 * assembled-request link.
 *
 * It is a bounded opaque identifier, never free-form text.
 */
const MBT_DECISION_HISTORY_PREPARATION_REQUEST_ID: RegExp = /^req_[A-Za-z0-9_-]{1,64}$/

/**
 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W6).
 *
 * THE PREPARATION DIGEST SHAPE.
 *
 * A `sha256` hex digest is exactly 64 lowercase hex chars. It is a bounded
 * opaque fingerprint of the prepared instruction — never free-form text — so
 * a consumer can verify the instruction observed present is the SAME bytes
 * prepared without exporting the raw instruction.
 */
const MBT_DECISION_HISTORY_INSTRUCTION_DIGEST: RegExp = /^[0-9a-f]{64}$/

/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
 *
 * THE CLOSED vocabulary of a decision-history record's TERMINAL EVALUATION.
 */
const MBT_DECISION_HISTORY_TERMINAL_EVALUATIONS: ReadonlySet<string> = new Set<string>(["recovery_exhausted", "unavailable"])

/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
 *
 * THE CLOSED vocabulary of a decision-history record's STOP REASON.
 *
 * It is the RUNTIME's own canonical stop-reason vocabulary
 * (`AgentRuntimeStopReason`), not a list written out here: the value is
 * copied ONLY when it is a member of the authority's own vocabulary, so a
 * nested stop reason can never become a covert channel for free-form text.
 *
 * The predecessor accepted ANY non-empty string up to 128 characters, which
 * let an arbitrary sensitive-text sentinel ride into the exported archive.
 * A value outside this vocabulary is now DROPPED — never redacted, never
 * replaced.
 */
const MBT_DECISION_HISTORY_STOP_REASONS: ReadonlySet<string> = new Set<string>([
	"execution_stagnation_recovery_exhausted",
	// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W5): the
	// delivery-unresolved stagnation stop survives export so a recorded
	// terminal evaluation can distinguish a DELIVERY FAULT from proven
	// model non-compliance.
	"execution_stagnation_recovery_undelivered",
	// ACT-CLINEMM-ESPC-03-C1-C2 (F02) — THE INDEPENDENT
	// RECONNAISSANCE-CONTINUATION-EXHAUSTED CAUSE.
	//
	// It is a member of the runtime's own canonical stop-reason vocabulary
	// (`AgentRuntimeStopReason`), so a recorded terminal-evaluation /
	// terminal-application record that carries it must not be dropped. Kept
	// distinct from recovery-exhausted and recovery-undelivered.
	"execution_stagnation_reconnaissance_continuation_exhausted",
	"bounded_recovery_exhausted",
	"observation_capacity_exhausted",
	"completion_hold_dead_end",
	"twl_control_plane_bound_exhausted",
	"twl_work_plane_admission_denied",
	"operator_cancellation",
	"unclassified",
])

/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3).
 *
 * THE CLOSED vocabulary of the decision SNAPSHOT's availability.
 *
 * It is the SDK's own `ExecutionStagnationDecisionSnapshotAvailability`
 * vocabulary, written out here so the export boundary restricts the value
 * to the authority's own set. A value outside it is DROPPED — never
 * redacted, never replaced.
 *
 * It is what keeps the six states DISTINCT: an EMPTY history, a DISABLED
 * policy, an UNAVAILABLE runtime, a PARTIALLY retained history and a
 * FAILED capture can never be read as one another.
 */
const MBT_DECISION_SNAPSHOT_AVAILABILITY: ReadonlySet<string> = new Set<string>([
	"active_with_records",
	"active_no_records_yet",
	"policy_absent_or_disabled",
	"runtime_unavailable",
	"history_partially_retained",
	"capture_failed",
])

/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3).
 *
 * THE NUMERIC FACTS of the decision snapshot.
 *
 * They are counters, thresholds, sequence identities and byte volumes —
 * never content. An absent fact stays ABSENT: a zero unproductive-round
 * count and an UNOBSERVED unproductive-round count are materially
 * different facts, so nothing is defaulted and nothing is zeroed.
 */
const MBT_DECISION_SNAPSHOT_NUMERIC_KEYS: ReadonlySet<string> = new Set<string>([
	"iteration",
	"effectiveUnproductiveRoundThreshold",
	"effectiveMaxRecoveryInstructions",
	"effectiveMaxTotalRecoveryInstructions",
	"unproductiveRounds",
	"episodeRecoveryInstructions",
	"runRecoveryInstructions",
	"lastAcceptedProgressSeq",
	"lastAcceptedProgressIteration",
	"lastRecoveryChargeSeq",
	"retainedFromSeq",
	"retainedToSeq",
	"retainedCount",
	"maxRecords",
	"maxBytes",
	"retainedBytes",
	"droppedCount",
	"droppedFromSeq",
	"droppedToSeq",
	"appendFailureCount",
])

/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3).
 *
 * THE BOOLEAN FACTS of the decision snapshot.
 *
 * `policyActive` says whether a stagnation policy governs the runtime at
 * all; `recoveryInclusionPending` says whether a charged instruction has
 * NOT yet been observed at a request; `terminalStopPending` says whether a
 * stop has been requested but not committed; `truncated` says whether
 * history was evicted; `retainedBytesIsEstimate` labels the byte volume.
 */
const MBT_DECISION_SNAPSHOT_BOOLEAN_KEYS: ReadonlySet<string> = new Set<string>([
	"policyActive",
	"recoveryInclusionPending",
	"terminalStopPending",
	"truncated",
	"retainedBytesIsEstimate",
])

/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3).
 *
 * Project the READ-ONLY DECISION SNAPSHOT into its privacy-safe form.
 *
 * It is the SAME per-record rules the decision history uses — closed
 * vocabularies, numeric counters and opaque identities only — so the
 * snapshot can never carry user text, a prompt, a tool payload, a file
 * path or a credential.
 *
 * The snapshot's own RECORDS are projected with the incumbent
 * `projectStagnationDecisionHistory` projection, so the retained history
 * inside a snapshot is bounded and sanitized exactly as the terminal
 * evidence's history is.
 *
 * An absent fact stays ABSENT. Nothing is defaulted and nothing is zeroed.
 */
export function projectStagnationDecisionSnapshot(value: unknown): Record<string, unknown> | undefined {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return undefined
	}
	const source = value as Record<string, unknown>
	const out: Record<string, unknown> = {}

	// THE AVAILABILITY TOKEN.
	//
	// It is the ONLY field that states whether the evidence is present,
	// absent, partial or unavailable. It is copied ONLY when it is a
	// member of the authority's own closed vocabulary.
	const availability = ownValue(source, "availability")
	if (typeof availability === "string" && MBT_DECISION_SNAPSHOT_AVAILABILITY.has(availability)) {
		out.availability = availability
	}

	// THE OBSERVATION TIMESTAMP.
	//
	// It is an ISO-8601 instant. The incumbent ENVELOPE projection accepts
	// a bounded timestamp string, so the SAME bound is applied here — a
	// value that could carry free-form text is DROPPED rather than
	// exported.
	const observedAt = ownValue(source, "observedAt")
	if (typeof observedAt === "string" && observedAt.length > 0 && observedAt.length <= 64) {
		out.observedAt = observedAt
	}

	// THE IDENTITIES.
	//
	// The run id and the session id are carried with the SAME bound the
	// incumbent ENVELOPE projection applies to them (a bounded, non-empty
	// identifier), so the snapshot's identity rule cannot drift from the
	// rule the incumbent already uses for the very same identities.
	for (const key of ["runId", "sessionId"] as const) {
		const identity = ownValue(source, key)
		if (typeof identity === "string" && identity.length > 0 && identity.length <= 256) {
			out[key] = identity
		}
	}

	// THE PRODUCTIVITY VERDICT of the last accepted progress.
	//
	// It is a closed vocabulary, so it can never carry free-form text.
	const lastAcceptedProgressProductivity = ownValue(source, "lastAcceptedProgressProductivity")
	if (
		typeof lastAcceptedProgressProductivity === "string" &&
		MBT_STRING_FACT_VOCABULARIES.stagnationDecisionHistoryProductivity?.has(lastAcceptedProgressProductivity)
	) {
		out.lastAcceptedProgressProductivity = lastAcceptedProgressProductivity
	}

	// THE NUMERIC FACTS.
	for (const key of MBT_DECISION_SNAPSHOT_NUMERIC_KEYS) {
		const numeric = ownValue(source, key)
		if (typeof numeric === "number" && Number.isFinite(numeric)) {
			out[key] = numeric
		}
	}

	// THE BOOLEAN FACTS.
	for (const key of MBT_DECISION_SNAPSHOT_BOOLEAN_KEYS) {
		const flag = ownValue(source, key)
		if (typeof flag === "boolean") {
			out[key] = flag
		}
	}

	// THE RETAINED RECORDS.
	//
	// They are projected with the INCUMBENT decision-history projection, so
	// the retained history inside a snapshot is bounded and sanitized
	// exactly as the terminal evidence's history is.
	const records = projectStagnationDecisionHistory(ownValue(source, "records"))
	if (records.length > 0) {
		out.records = records
	}

	return out
}

/**
 * Project the BOUNDED DECISION HISTORY into its privacy-safe form.
 *
 * Every record is reduced to closed-vocabulary verdicts, numeric counters,
 * boolean predicates and opaque identities. A value outside its vocabulary
 * is DROPPED — never redacted, never replaced — so a decision record can
 * never become a covert channel for free-form text.
 *
 * An absent fact stays ABSENT: nothing is defaulted and nothing is zeroed.
 */
export function projectStagnationDecisionHistory(value: unknown): Array<Record<string, unknown>> {
	if (!Array.isArray(value)) {
		return []
	}
	const out: Array<Record<string, unknown>> = []
	for (const entry of value) {
		if (out.length >= MBT_DECISION_HISTORY_MAX_RECORDS) {
			break
		}
		if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
			continue
		}
		const source = entry as Record<string, unknown>
		const record: Record<string, unknown> = {}

		const kind = ownValue(source, "kind")
		if (typeof kind === "string" && MBT_DECISION_HISTORY_KINDS.has(kind)) {
			record.kind = kind
		}

		const seq = ownValue(source, "seq")
		if (typeof seq === "number" && Number.isFinite(seq)) {
			record.seq = seq
		}

		const iteration = ownValue(source, "iteration")
		if (typeof iteration === "number" && Number.isFinite(iteration)) {
			record.iteration = iteration
		}

		const productivity = ownValue(source, "productivity")
		if (
			typeof productivity === "string" &&
			MBT_STRING_FACT_VOCABULARIES.stagnationDecisionHistoryProductivity?.has(productivity)
		) {
			record.productivity = productivity
		}

		const progressAccepted = ownValue(source, "progressAccepted")
		if (typeof progressAccepted === "boolean") {
			record.progressAccepted = progressAccepted
		}

		// ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
		//
		// THE BOUNDED OBSERVER VERDICTS. They are booleans, so they can carry
		// no text. `attributableMessageHasText` with a matching attribution is
		// the "attribution survived, the content did not" case, and
		// `pendingAttemptCleared` reports the observer's own post-evaluation
		// state rather than an assumed one.
		for (const key of ["attributableMessageHasText", "pendingAttemptCleared"]) {
			const verdict = ownValue(source, key)
			if (typeof verdict === "boolean") {
				record[key] = verdict
			}
		}

		const transition = ownValue(source, "transition")
		if (typeof transition === "string" && MBT_DECISION_HISTORY_TRANSITIONS.has(transition)) {
			record.transition = transition
		}

		for (const key of [
			"unproductiveRoundsBefore",
			"unproductiveRoundsAfter",
			"episodeInstructionsBefore",
			"episodeInstructionsAfter",
			"runInstructionsBefore",
			"runInstructionsAfter",
			"attempt",
			"effectiveUnproductiveRoundThreshold",
			"effectiveMaxRecoveryInstructions",
			"effectiveMaxTotalRecoveryInstructions",
			// ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
			//
			// THE BOUNDED OBSERVER COUNTERS. They are finite numbers, so they
			// can carry no text; the METADATA-INDEPENDENT content count is a
			// distinct fact from the two attribution counts, and reporting all
			// three is what lets a reader distinguish lost attribution from
			// lost content.
			"chargeIteration",
			"instructionContentMatchCount",
			"authorityMetadataMessageCount",
			"attemptRefMatchCount",
		]) {
			const numeric = ownValue(source, key)
			if (typeof numeric === "number" && Number.isFinite(numeric)) {
				record[key] = numeric
			}
		}

		const evaluationReason = ownValue(source, "evaluationReason")
		if (typeof evaluationReason === "string" && MBT_DECISION_HISTORY_EVALUATION_REASONS.has(evaluationReason)) {
			record.evaluationReason = evaluationReason
		}

		const injectionOutcome = ownValue(source, "injectionOutcome")
		if (typeof injectionOutcome === "string" && MBT_DECISION_HISTORY_INJECTION_OUTCOMES.has(injectionOutcome)) {
			record.injectionOutcome = injectionOutcome
		}

		const terminalOutcome = ownValue(source, "terminalOutcome")
		if (typeof terminalOutcome === "string" && MBT_DECISION_HISTORY_TERMINAL_OUTCOMES.has(terminalOutcome)) {
			record.terminalOutcome = terminalOutcome
		}

		const stopReason = ownValue(source, "stopReason")
		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1):
		// the nested stop reason is restricted to the RUNTIME's own
		// canonical stop-reason vocabulary. A value outside it is DROPPED —
		// never redacted, never replaced — so it can never become a covert
		// channel for free-form text.
		if (typeof stopReason === "string" && MBT_DECISION_HISTORY_STOP_REASONS.has(stopReason)) {
			record.stopReason = stopReason
		}

		const terminalEvaluation = ownValue(source, "terminalEvaluation")
		if (typeof terminalEvaluation === "string" && MBT_DECISION_HISTORY_TERMINAL_EVALUATIONS.has(terminalEvaluation)) {
			record.terminalEvaluation = terminalEvaluation
		}

		// THE CAUSAL PREDECESSOR REFERENCES.
		//
		// They are numeric identities, so they are copied only when they
		// are finite non-negative integers — they can carry no text.
		for (const key of ["roundSeq", "nextRoundSeq", "chargeSeq", "terminalEvaluationSeq"]) {
			const reference = ownValue(source, key)
			if (typeof reference === "number" && Number.isInteger(reference) && reference >= 0) {
				record[key] = reference
			}
		}

		// THE RUN-UNIQUE ATTEMPT REFERENCE.
		//
		// It is an opaque identity, so it is copied only when it matches
		// the incumbent opaque-identity shape — never as free-form text.
		const recoveryAttemptRef = ownValue(source, "recoveryAttemptRef")
		if (typeof recoveryAttemptRef === "string" && MBT_OPAQUE_IDENTITY_SHAPES.recoveryAttemptRef?.test(recoveryAttemptRef)) {
			record.recoveryAttemptRef = recoveryAttemptRef
		}

		const modelRequestId = ownValue(source, "modelRequestId")
		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1):
		// the request identity is validated against the INCUMBENT record
		// identity rule (`model_request_` + the producer-minted suffix).
		//
		// The predecessor consulted MBT_OPAQUE_IDENTITY_SHAPES, which does
		// NOT declare `modelRequestId` — the shape lives in
		// MBT_RECORD_IDENTITY_RULES — so the lookup always returned
		// undefined and the real request identity was silently DROPPED from
		// the export.
		//
		// The rule also accepts the PREPARATION request identity
		// (`createUID("req")` -> `req_…`), which is the id the runtime
		// records for the request the corrective instruction became part
		// of. It is the SAME identity the request is issued under across
		// provider retries, so it is the correct join key for the
		// recovery-charge -> assembled-request link.
		if (
			typeof modelRequestId === "string" &&
			(MBT_RECORD_IDENTITY_RULES.modelRequestId?.shape.test(modelRequestId) ||
				MBT_DECISION_HISTORY_PREPARATION_REQUEST_ID.test(modelRequestId))
		) {
			record.modelRequestId = modelRequestId
		}

		// ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
		//
		// THE INSPECTED MODEL REQUEST IDENTITY.
		//
		// It is the request the observer ACTUALLY inspected — reported whether
		// or not the attempt was delivered — so an observation binds to an exact
		// request identity instead of to a timestamp. It is validated against
		// the SAME bounded preparation-identity shape, so a value outside that
		// shape is DROPPED and can never become a covert channel for free-form
		// text.
		const inspectedModelRequestId = ownValue(source, "inspectedModelRequestId")
		if (
			typeof inspectedModelRequestId === "string" &&
			MBT_DECISION_HISTORY_PREPARATION_REQUEST_ID.test(inspectedModelRequestId)
		) {
			record.inspectedModelRequestId = inspectedModelRequestId
		}

		// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W6).
		//
		// THE PREPARATION DIGEST.
		//
		// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W3).
		//
		// THE OBSERVED INSTRUCTION CONTENT DIGEST.
		//
		// It is the digest of the instruction text ACTUALLY FOUND in the
		// assembled request — a SEPARATE value from the preparation
		// fingerprint above, validated against the SAME bounded `sha256`
		// shape. Carrying both is what makes the
		// preparation-versus-observed-presence distinction an observation
		// rather than a restatement of one value under two names; a value
		// outside the digest shape is DROPPED, so it can never become a
		// covert channel for free-form text.
		const observedInstructionDigest = ownValue(source, "observedInstructionDigest")
		if (
			typeof observedInstructionDigest === "string" &&
			MBT_DECISION_HISTORY_INSTRUCTION_DIGEST.test(observedInstructionDigest)
		) {
			record.observedInstructionDigest = observedInstructionDigest
		}
		// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2 (W2).
		//
		// THE PREPARATION DIGEST SOURCE.
		//
		// The digest of the instruction PREPARED at the charge boundary is the
		// content-integrity identity bound to a `recovery_injection` or a
		// `recovery_delivery` record. The predecessor referenced
		// `instructionDigest` WITHOUT ever sourcing it from the record, so the
		// value was always `undefined` and the durable preparation digest was
		// silently DROPPED from every export. It is sourced here from the same
		// bounded `sha256` shape as the observed digest, so a value outside
		// that shape is still dropped and can never become a covert channel.
		const instructionDigest = ownValue(source, "instructionDigest")
		if (typeof instructionDigest === "string" && MBT_DECISION_HISTORY_INSTRUCTION_DIGEST.test(instructionDigest)) {
			record.instructionDigest = instructionDigest
		}

		if (Object.keys(record).length > 0) {
			out.push(record)
		}
	}
	return out
}
