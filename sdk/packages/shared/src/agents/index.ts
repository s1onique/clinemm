// ACT-CLINEMM-COMPACTION-TASK-CONTRACT-CONSERVATION-REPAIR01: the exact
// runtime completion-reminder contract, shared by its producer (the agent
// runtime) and its recogniser (the compaction task-contract conservation
// path) so the runtime obligation is matched by template equality rather
// than by broad string guessing.

// ACT-CLINEMM-R2-SELECTION-CONTRACT-CORRECTION-01: the runtime-owned
// parent-obligation reference vocabulary and the selection-boundary
// observation sink.
export type {
	BoundedObjective,
	BoundedObjectiveExecutionReceipt,
	BoundedObjectiveObservationFacts,
	BoundedObjectivePolicy,
	BoundedObjectiveRejectionDiagnosis,
	BoundedObjectiveRejectionReason,
	BoundedObjectiveSelectionObservation,
	BoundedObjectiveSelectionTraceSink,
	BoundedObjectiveValidation,
	BoundedObjectiveVerificationAuthority,
} from "./bounded-objective";
// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-R2-01: the runtime
// bounded-objective contract, shared by its producer (the agent runtime's
// R2 recovery boundary), its validator, and the compaction task-contract
// conservation path so the active objective's identity survives compaction.
export {
	buildParentObligationReferences,
	type CanonicalScopePath,
	canonicalizeScopePath,
	DEFAULT_BOUNDED_OBJECTIVE_POLICY,
	describeBoundedObjectiveRejection,
	extractScopePaths,
	isBoundedObjectiveInstruction,
	isParentObligationReferenceId,
	isPathWithinCanonicalRoot,
	MAX_BOUNDED_OBJECTIVE_FIELD_LENGTH,
	MAX_BOUNDED_OBJECTIVE_REFERENCE_COUNT,
	MAX_PARENT_OBLIGATION_REFERENCE_COUNT,
	PARENT_TASK_ORIGINAL_REFERENCE_ID,
	PARENT_TASK_REFERENCE_ID_PREFIX,
	type ParentObligationReference,
	parseBoundedObjectiveInstruction,
	renderBoundedObjectiveInstruction,
	resolveBoundedObjectiveVerification,
	validateBoundedObjective,
} from "./bounded-objective";
// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-R2-01: the FROZEN FAILURE
// WITNESS for the R2 stall session. It records only aggregate, non-content
// metrics; the transcript itself stays operator-local and private.
export {
	FROZEN_R2_EXTENSION_VERSION,
	FROZEN_R2_METRICS,
	FROZEN_R2_MODEL,
	FROZEN_R2_ROUND_TOOL_NAMES,
	FROZEN_R2_SESSION_ID,
	FROZEN_R2_WORKLOAD,
} from "./bounded-objective.fixture";
export {
	buildCompletionToolReminderMessage,
	isCompletionToolReminderMessage,
} from "./completion-reminder";
export type {
	ExecutionRoundObservation,
	ExecutionRoundProductivity,
	ExecutionStagnationAccounting,
	// ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01 (SPM-01): the effective
	// authority COMPOSITION a stagnation decision is taken under.
	ExecutionStagnationContainment,
	ExecutionStagnationDecision,
	ExecutionStagnationPolicy,
	// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
	// (TCL-PC-01, W1): the pure production terminal decision.
	ExecutionStagnationTerminalDecision,
	// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-CORRECTION-01
	// (TCL-01-C01): the observable facts handed to the optional terminal
	// authority at the tool-result continuation boundary.
	ExecutionStagnationTerminalObservation,
	ParsedExecutionStagnationNotice,
} from "./execution-stagnation";
// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-01: the exact runtime
// execution-stagnation recovery contract, shared by its producer (the agent
// runtime's iteration boundary) and its recogniser (the compaction
// task-contract conservation path) so the runtime's recovery instruction is
// matched by template equality rather than by broad string guessing.
export {
	applyExecutionStagnationDecision,
	buildExecutionStagnationNoticeMessage,
	createExecutionStagnationAccounting,
	DEFAULT_EXECUTION_STAGNATION_POLICY,
	// ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01: the
	// recovery-only generation override policy. DEFAULT_OFF.
	DEFAULT_RECOVERY_OUTPUT_OVERRIDE_POLICY,
	decideExecutionStagnation,
	// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
	// (TCL-PC-01, W1): the pure production terminal decision and its
	// stable stop-reason identifier.
	decideExecutionStagnationTermination,
	// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W5): the
	// delivery-unresolved terminal reason — the SAME stop plumbing, a
	// distinct bounded classification so a delivery fault is never reported
	// as proven model non-compliance.
	EXECUTION_STAGNATION_DELIVERY_UNRESOLVED_REASON,
	// ACT-CLINEMM-ESPC-03-C1-C1 (K01/K03): the DISTINCT bounded identifier of
	// the independent reconnaissance-continuation-exhaustion cause, exported
	// so the runtime can recognise the cause by IDENTITY at the R2 seam and
	// at the recovery-evaluation attribution instead of relying on the
	// shared `allowance_exhausted` kind alone.
	EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON,
	EXECUTION_STAGNATION_TERMINATION_REASON,
	// ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1):
	// the QUALIFIED CONSTRUCTION PROVENANCE. Migration eligibility is a
	// positive capability established by the task owner that actually owns
	// the envelope; it is ABSENT by default and absent means LEGACY.
	establishTaskGlobalInferenceAuthority,
	foldExecutionRound,
	// ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
	// (SEP-01-C01, P1-04): the CANONICAL SHA-256 DIGEST CONTRACT the trusted
	// boundary enforces on an observation identity. It is the SINGLE place
	// the contract is stated, and both readers consume it, so they can never
	// disagree about what an identity is.
	isCanonicalObservationDigest,
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01-CORRECTION-01
	// (ESFP-01-C01): the SHARED effective corrective-instruction
	// availability calculation. The injection ADMISSION decision, the R1
	// REACHABILITY consultation and the TERMINAL decision all consume
	// this ONE function, so the three authorities cannot disagree about
	// whether a corrective instruction can actually be injected.
	isCorrectiveInstructionAvailable,
	isExecutionStagnationNoticeMessage,
	parseExecutionStagnationNoticeMessage,
	type RecoveryOutputOverridePolicy,
	// ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01):
	// the trusted observation-fact reader and the trusted producer paths.
	// The observation identity is the machine-observable evidence that
	// separates a bounded, advancing reconnaissance from a repeated one.
	readVerifiedObservationFact,
	// ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
	// (SEP-01-C01): the CARDINALITY-PRESERVING observation reader. The
	// production read and search tools are BATCH tools, so the reader
	// conserves EVERY operation's observation rather than only the first.
	readVerifiedObservationIdentities,
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (ESFP-01): the
	// SINGLE resolver for the ABSOLUTE recovery-consumption ceiling of a
	// policy. The admission decision, the R1 reachability consultation and
	// the terminal decision all resolve the whole-run envelope through it,
	// so the three authorities cannot disagree about the ceiling.
	resolveAbsoluteRecoveryCeiling,
	// ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01 (SPM-01): the SINGLE
	// composition resolver. Admission, R1 reachability and the terminal
	// evaluator all consume it, so none of them can independently retire — or
	// independently retain — the run-wide recovery ceiling.
	resolveRunWideRecoveryAuthorityRetired,
	type TaskGlobalInferenceAuthority,
	TRUSTED_OBSERVATION_PRODUCERS,
} from "./execution-stagnation";
// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-01: the FROZEN FAILURE
// WITNESS for the stall session. It records only aggregate, non-content
// metrics; the transcript itself stays operator-local and private.
export {
	FROZEN_STALL_METRICS,
	FROZEN_STALL_ROUND_TOOL_NAMES,
	FROZEN_STALL_SESSION_ID,
} from "./execution-stagnation.fixture";
export type {
	ExecutionStagnationAccountingTransition,
	ExecutionStagnationDecisionRecord,
	ExecutionStagnationDecisionRecordKind,
	ExecutionStagnationRecoveryEvaluationReason,
	ExecutionStagnationRecoveryInjectionOutcome,
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1): the
	// closed vocabulary of the ACTUAL terminal evaluation.
	ExecutionStagnationTerminalEvaluation,
	ExecutionStagnationTerminalOutcome,
} from "./execution-stagnation-decision-history";
// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01): the BOUNDED
// execution-stagnation DECISION HISTORY — the identity-bound record of the
// decisions the runtime actually took (round verdicts, accounting
// transitions, accepted progress, recovery evaluation/injection/charge and
// the terminal decision and its applied outcome).
//
// It is OBSERVATIONAL: it defines no authority and mutates no accounting.
export {
	EXECUTION_STAGNATION_DECISION_HISTORY_MAX_BYTES,
	EXECUTION_STAGNATION_DECISION_HISTORY_MAX_RECORDS,
	ExecutionStagnationDecisionHistory,
	estimateRecordBytes,
} from "./execution-stagnation-decision-history";
// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3): the
// READ-ONLY DECISION SNAPSHOT.
//
// It projects the incumbent decision history and accounting into a bounded,
// privacy-safe observation that can be captured at an ordinary, NON-TERMINAL
// boundary — so a manual incident taken while the task is still EXECUTING
// carries the same decision evidence the terminal boundary already carries.
//
// It is a READER: it appends no record, re-runs no classifier, advances no
// counter and consumes no recovery allowance.
export type {
	ExecutionStagnationDecisionSnapshot,
	ExecutionStagnationDecisionSnapshotAvailability,
	ExecutionStagnationDecisionSnapshotInput,
} from "./execution-stagnation-decision-snapshot";
export { buildExecutionStagnationDecisionSnapshot } from "./execution-stagnation-decision-snapshot";
export * from "./recovery/types";
export * from "./types";
