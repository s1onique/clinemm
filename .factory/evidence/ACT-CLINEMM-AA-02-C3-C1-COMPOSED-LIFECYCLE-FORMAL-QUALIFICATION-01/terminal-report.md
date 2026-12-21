ACT_ID=ACT-CLINEMM-AA-02-C3-C1-COMPOSED-LIFECYCLE-FORMAL-QUALIFICATION-01
TERMINAL_DISPOSITION=D1 AA02_C3_C1_COMPOSED_LIFECYCLE_SOURCE_QUALIFIED

PARENT_C3_CUSTODY=
- Parent evidence root .factory/evidence/ACT-CLINEMM-AA-02-C3-COMPOUND-COMMAND-AUTHORITY-QUALIFICATION-01/ present and read (terminal-report.md, SHA256SUMS). Preserved untouched.
- Parent TERMINAL_DISPOSITION=D2 AA02_C3_PARTIAL_QUALIFICATION; parent SUBJECT_HEAD=5a6222ae669022a7baed5eb514be0494841b8aae; parent FINAL_HEAD/TREE=3cb2a2f072441de69a0f409d977a164819f49fc3 / 02c1120c6995b0b1a33d0282c0e6ecff39fd6223.
- Parent decision suite re-executed on this subject: gate-03 EXIT=0, 12/12 (S1/S2/S3 allow + risk_v2_structured_promotion; ablation restores ASK).
- Protected stash untouched: `stash@{0}: On main: SEP01-baseline-vscode` (git stash list unchanged; never popped/reset/changed). Installed extension untouched.

ENTRY_HEAD/TREE=2e5a184d0e0276b9086272f27be51eb87260de54 / 0fff96a2eb4ef624237a4cd0fd347a4b9793d5fb

ACTUAL_COMPOSED_PRODUCTION_SEAM=
Real production chain, driven end to end (only declared non-authority substitutions: scripted model + counted executor that spawns nothing):
  buildSdkControllerResolveHostAuthorization (REAL)
    -> buildSdkControllerPathAuthorityEvidence (REAL, real filesystem)
    -> getCommandHostAuthorization / resolveSessionHostAuthorization / stripRequiresApproval / applySeatbeltAuthorityEnvelope (REAL)
  -> buildSdkControllerEvaluateCommandToolApproval (REAL)
    -> evaluateCommandToolApprovalWithPlan (REAL)
    -> MvdanShHelper.invoke (REAL parser-helper binary; the AA-02-C3 load-bearing structured determination)
  -> SdkInteractionCoordinator.handleRequestToolApproval (REAL)
       early-return auto-approve branch (sdk-interaction-coordinator.ts:608-644) BEFORE
       approval.ui.published.v2 (:809), setTurnPhase('awaiting_approval') (:857/:900) and DENY short-circuit (:550-553)
  -> AgentRuntime.run (REAL) -> createShellTool.execute (REAL normalizer + validator) -> counted executor (only effect sink)
Task-scoped ALL grant bound through the REAL ingress: driveSessionAutoApprovalOverride("all") -> webview RPC handler ->
SdkController.prototype.setSessionAutoApprovalOverride -> SessionAutoApprovalStore.
Events observed through the existing v2 capture sink (CLINEMM_CAPTURE_V2_PATH + __resetV2CaptureForTests) and a transparent
setWithWriter probe; no parallel event system was introduced.
EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.

S1_S2_S3_DECISION_PUBLICATION_WAIT_ADMISSION_TERMINAL_COUNTS=
gate-02 W1 composed witness EXIT=0, 12/12. Per family, independently (S1, S2, S3):
- occurrence identity / source binding: decision record.toolCallId == the occurrence toolCallId; effective bound grant = "all";
  decision evaluator invoked exactly once (decisions == 1).
- canonical decision: ALLOW (approved=true, kind="allow", source="risk_v2_structured_promotion") — parent-qualified source and binding.
- manual approval card publications (approval.ui.published.v2) = 0; manual ask branch entries (approval.ui.branch.v2) = 0.
- committed awaiting-approval phase transitions for the occurrence = 0 (raw writes 0; distinct 0).
- admitted command execution lifecycles = 1 (one executor admission with matching toolCallId; no process spawn counted as a lifecycle).
- execution plan / containment reaching the actual executor: ctx.commandExecutionPlan present with transformedInput.commands[0] === the admitted command;
  ctx.mandatorySeatbeltExecution is absent (stamped only when true, agent-runtime.ts:13458) — absence is NOT a dropped obligation.
- terminal tool result: exactly 1 part, toolCallId == the occurrence, isError falsy.
Ordinary single-operation positive control: unchanged (ALLOW, 0 publications, 0 awaiting commits, 1 admission, 1 terminal).

REFUSAL_REVOCATION_AND_IDENTITY_CONTROLS=
All controls pass inside gate-02 (12/12 total):
- MISSING AUTHORITY / genuine manual ASK (no task ALL grant): 0 admissions BEFORE any real authorization event; canonical response
  identity match (approvalRequestId == pending owner's); 1 admission AFTER the occurrence's own YES; pending owner cleared;
  canonical decision kind=ask with a non-empty authoritative reason.
- MANUAL NO: 0 admissions, 0 non-error terminals, exactly 1 error-flagged terminal result for the occurrence.
- HARD DENY (real route: cancel_command malformed input -> evaluateCancelCommandToolApproval unknown_input, task ALL grant LIVE):
  decision kind=deny, 0 executions, no approval card, no pending owner — no overridable manual approval.
- REVOCATION BEFORE DISPATCH (grant set to none after the allow decision, before executor entry): 0 admissions.
- OWNER CHANGE BEFORE DISPATCH (owner switch between decision and executor entry): 0 admissions for the stale occurrence.
- DUPLICATE / STALE replay after settlement: 0 extra admissions, 0 extra terminal results, no cross-occurrence attribution.
- CONSTRAINT conservation: execution plan preserved into the executor; obligation flag neither dropped nor replaced.
OBSERVED PRODUCTION FACT (recorded, not a defect, no delta): for ONE manual ASK occurrence the coordinator writes
`awaiting_approval` TWICE — sdk-interaction-coordinator.ts:857 (structured reason) and :900 (upstream bare write) — against the SAME
ask messageTs. That is ONE committed approval-wait phase asserted twice (idempotent re-assertion; no authority effect).
The model's `approvalWaitCommitted` counts committed approval-wait PHASES, so correspondence uses the distinct committed phase (1)
and the raw double write is asserted separately (2) in the correspondence suite.

FORMAL_MODEL_AND_L1_L6_RESULTS=
tools/formal-verification/verification/aa02c3c1.composed-lifecycle.dfy
- dafny verify: VERIFY_EXIT=0 VERIFIED=36 ERRORS=0 TIMEOUTS=0; dafny audit: AUDIT_EXIT=0 AUDIT_FINDINGS=0; static no-bypass scan CLEAN.
- MODEL_SHA256=ae1ce79141b19bbb3785541572f05794db2374e1174a433faa9fde619efc7741 (frozen in the producer).
- 22 lemmas + 9 Witness* methods; requirement roster complete (missing 0 / missingWitnesses 0).
- Includes (does not restate) aa02c2.authority-conservation.dfy; the parent model still verifies: gate-04 EXIT=0,
  VERIFY_EXIT=0 VERIFIED=25 ERRORS=0 TIMEOUTS=0, AUDIT_FINDINGS=0, 17 lemmas / 8 witnesses, AA02C2_FORMAL_VERIFY=PASS.
- Authority vs observation split: manualPublished, approvalWaitCommitted, admitted, terminal are counters and confer NO authority;
  only the canonical decision + live owner/grant + a real operator authorization event gate admission.
- L1 decision-authority conservation: L1_AutomaticAdmissionRequiresLiveAuthorizedDecision, L1_ManualAdmissionRequiresOperatorAuthorization,
  L1_AbsentEvidenceCannotEstablishAdmission, L1_PublicationConfersNoAuthority.
- L2 transparent automatic path: L2_TransparentAutomaticPath (qualified ALLOW + live authority => manualPublished = 0 and approvalWaitCommitted = 0).
- L3 at-most-once admission: L3_AtMostOnceAdmission.
- L4 conditional progress/cardinality: L4_CompletedAdmittedCardinality (selected completed admitted trace => exactly 1 admission, 1 terminal;
  no claim of unconditional eventual completion or transport liveness).
- L5 refusal and revocation: L5_DenialNeverAdmits, L5_PendingAskWithoutAuthorizationNeverAdmits, L5_RevocationBlocksAutomaticDispatch,
  L5_OwnerSwitchBlocksAutomaticDispatch.
- L6 identity/constraint conservation: L6_ForeignOccurrenceInert, L6_OccurrenceIdentityImmutable, L6_ConstraintConservation.
- Inductive preservation: StepPreservesValid over every modelled transition + TracePreservesValid / TraceFromInitialSatisfiesValid over
  arbitrary finite interleavings (not example-only or a constant-return oracle). No assume/axiom/verify-false/extern; no unproved lemma.
- Honest boundary: the model tracks ONE occurrence; concurrency is represented only as inert foreign-occurrence events (real production
  serially consumes one atomic evaluator call per request). Transport liveness and multi-occurrence interleaving are not modelled.

PROOF_NONVACUITY_AND_NEGATIVE_CONTROLS=
- Reachability witnesses (9): WitnessS1AutoPath, WitnessS2AutoPath, WitnessS3AutoPath, WitnessUndeterminedManualAsk,
  WitnessHardDenyNeverAdmits, WitnessRevocationBeforeDispatch, WitnessOwnerSwitchBeforeDispatch, WitnessDuplicateAdmissionAttempt,
  WitnessForeignOccurrenceInert.
- Counterfactual negative controls (3), against StepMutant: NegativeControl_AdmissionAuthorityGuardLoadBearing,
  NegativeControl_ManualPublicationGuardLoadBearing, NegativeControl_ManualAuthorizationGuardLoadBearing — each shows the relevant guard
  is load-bearing (removing it admits an unauthorized/unpublished state), so the proofs are sensitive to the lifecycle invariants.
- Executed reachability: the correspondence harness EXECUTES Step/Run over 14 explicit traces and emits a row for each
  (no constant-return oracle; each row is a produced model state).
- Comparator non-vacuity: the correspondence suite injects counter disagreements (admitted flip, publication injection,
  approval-wait injection) and requires the SAME comparison predicate to reject them.

EXECUTABLE_MODEL_PRODUCTION_CORRESPONDENCE=
gate-08: AA02C3C1_CORRESPONDENCE=PASS
  SUBJECT_HEAD=4f6f83c0603cd62fd8419cbbc1f3fa310a93f51d / SUBJECT_TREE=4ce5b30d87252c337786ef5e3306d600695ac1c4
  ORACLE_ROWS=14  VITEST_TOTAL=16  VITEST_PASSED=16  VITEST_FAILED=0  VITEST_SKIPPED=0
  HARNESS_SHA256=a30513bb9b930332ddf02033af6ae34d2c2fca5bdb32f645e251d622347566c1
  HARNESS_ARTIFACT_SHA256=bdf80db983970929c097ccbfcf6c31e4941e37bdeaf74161bddf5c32f3d7d7aa
  DAFNY_VERSION=4.11.0  TRANSLATE_EXIT=0  HARNESS_RUN_EXIT=0 (verification ENABLED, never --no-verify)
Rows bound model->production (decision/manualPublished/approvalWaitCommitted/admitted/terminalOfAdmitted):
  S1_AUTO allow/0/0/1/1 | S2_AUTO allow/0/0/1/1 | S3_AUTO allow/0/0/1/1 | SINGLE_POSITIVE_CONTROL allow/0/0/1/1 |
  MANUAL_ASK_BEFORE_AUTHORIZE ask/1/1/0/0 | MANUAL_ASK_AFTER_AUTHORIZE ask/1/1/1/1 | MANUAL_ASK_REFUSED ask/1/1/0/0 |
  HARD_DENY deny/0/0/0/0 | REVOKE_BEFORE_DISPATCH allow(grantLive=false)/0/0/0/0 |
  OWNER_SWITCH_BEFORE_DISPATCH allow(ownerLive=false)/0/0/0/0 | DUPLICATE_ADMISSION_ATTEMPT allow/0/0/1/1 |
  FOREIGN_OCCURRENCE_INERT allow/0/0/1/1 (per-occurrence 1 admission + 1 terminal each for two occurrences in one session) |
  ABLATION_UNDETERMINED ask/…/admitted 0 | CONSTRAINT_CONSERVATION allow/0/0/1/1 with constraints {7,11} conserved into
  admittedConstraints and terminalConstraints.
`terminal` is honestly defined as terminal dispositions OF AN ADMITTED EXECUTION (Valid: terminal <= admitted); a manual refusal's
error-flagged tool result is therefore NOT an admitted-lifecycle terminal and the refusal row reports admitted=0 terminal=0, while the
suite separately asserts exactly ONE (error) terminal result exists for that occurrence.
Evidence: correspondence/ (raw/01-formal-verify.log, raw/02-harness-translate-run.log, model-oracle-rows.txt,
raw/03-correspondence-vitest.{log,json}, aa02c3c1-correspondence-receipt.txt, formal-verify-receipt.json).

SOURCE_GATES= (all logs under raw/)
- gate-00-subject EXIT=0: HEAD 4f6f83c…, tree 4ce5b30d…; delta = 8 ACT-owned paths; CORE_DELTA empty.
- gate-01-repository-hygiene EXIT=0: "repository-root hygiene gate PASS: 24092 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths".
- gate-02-w1-composed-witness EXIT=0: 12/12 (W1 composed lifecycle + conservation controls).
- gate-03-parent-c3-decision-witness EXIT=0: 12/12 (parent AA-02-C3 decision + ablation witnesses).
- gate-04-c2-formal-verify EXIT=0: VERIFIED=25 ERRORS=0 TIMEOUTS=0, AUDIT_FINDINGS=0, AA02C2_FORMAL_VERIFY=PASS.
- gate-05-c2c1-correspondence EXIT=0: AA02C2C1_CORRESPONDENCE=PASS, ORACLE_ROWS=14, 16/16, 0 failed, 0 skipped.
- gate-06-extension-typecheck EXIT=0: canonical `bun run check-types` (protos + tsc --noEmit + compat + webview).
- gate-07-agents-typecheck EXIT=0: `bun -F @cline/agents typecheck`.
- gate-08-aa02c3c1-correspondence EXIT=0: AA02C3C1_CORRESPONDENCE=PASS (see above).
- gate-09-core-typecheck EXIT=2: `bun -F @cline/core typecheck` reports 557 pre-existing `error TS` diagnostics in SDK test files
  this ACT never touches (CORE_DELTA empty; 0 files under sdk/packages/core changed). NOT a regression of this ACT; unchanged from
  the pre-existing baseline and outside this ACT's authorized scope.

PRODUCTION_DELTA_OR_NONE=
NONE beyond one additive TEST-FIXTURE option: `HostSeamOptions.parserHelper` (opt-in; default `null` keeps every incumbent caller
byte-compatible) in apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts. No production/runtime source file was
changed (the parent's repaired decision and coordinator/publication/admission order are unchanged). No new defect was reproduced at
the composed seam, so no repair was applied.

SUBJECT_HEAD/TREE=4f6f83c0603cd62fd8419cbbc1f3fa310a93f51d / 4ce5b30d87252c337786ef5e3306d600695ac1c4

ARTIFACT_IDENTITY=
No VSIX built or installed (operator-owned; none requested). Only the disposable correspondence artifact was produced during the run
(sha256 bdf80db983970929c097ccbfcf6c31e4941e37bdeaf74161bddf5c32f3d7d7aa, deleted with its disposable directory; not shipped).

LIVE_QUALIFICATION=NOT PERFORMED (operator-owned). Source D1 does not claim LIVE.

PARENT_C3_SOURCE_STATUS=
SOURCE_QUALIFIED — the single outstanding source-qualification dimension recorded by parent AA-02-C3 (real host -> coordinator ->
executor lifecycle with zero unnecessary manual approval publication/phase transitions and exactly one admitted lifecycle per occurrence)
is now exercised (W1) and formally proved + corresponded (W2). Parent's two already-closed dimensions were re-verified, not re-claimed.

FINAL_HEAD/TREE=73619462fc0c6cd756da782b84319eb717291c03 / 3b2c4730947c8f8721f9b1719d82663773fae0de (evidence commit holding this report and the SHA256SUMS; the identity-note commit recording this line follows it)

REMAINING_SCOPE_AND_EXACT_REOPEN_CONDITION=
- LIVE witness remains operator-owned and NOT performed: in the exact dogfood build, repeat the safe HAA-04-style recon and observe no
  unnecessary approval interruptions. Reopen the source claim ONLY if that LIVE run shows an unnecessary approval interruption, or if any
  production change lands in coordinator publication/phase ordering, the admission revalidation guard, or the command-policy promotion
  boundary — in which case re-run gate-02 (W1), gate-08 (correspondence) and `dafny verify aa02c3c1.composed-lifecycle.dfy`.
- Formal boundary: single-occurrence lifecycle model; transport liveness and multi-occurrence interleaving are represented only as inert
  foreign-occurrence events (honest restriction, not a proof gap inside the model).
- Pre-existing `@cline/core` typecheck failures (557 diagnostics, gate-09) are untouched by this ACT and remain a separate, unauthorised
  remediation candidate.


