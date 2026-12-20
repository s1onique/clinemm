# ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01 — Terminal report

ACT_ID=ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01
TERMINAL_DISPOSITION=D1 AA03_TASK_SCOPED_EVIDENCE_VIEW_SOURCE_QUALIFIED
ENTRY_HEAD/TREE=7c62459c9a1ef459b53966e948761cd79495e890 / aa969f73f1f0e664767e2e713a57585f7295c3bf

PREDECESSOR_CUSTODY=AA-02-C2 (85efe8a31fd44a464f4ae92c4469acf8b8b64237) and AA-02-C2-C1
(ebf20bb32 / 7c62459c9a1ef459b53966e948761cd79495e890) source and evidence directories
preserved byte-for-byte; protected stash `stash@{0}: On main: SEP01-baseline-vscode` preserved;
no predecessor file modified by this ACT.

REAL_PRODUCTION_SOURCE_AND_CONSUMER=
 SOURCE: the committed Task Work Ledger snapshot `binding.coordinator.model()` (TWLSnapshotJson)
 via `apps/vscode/src/sdk/task-work-ledger/session-host.ts` `createTaskEvidenceViewTool(binding)`.
 PURE SEAM: `apps/vscode/src/sdk/task-work-ledger/task-evidence-view.ts`
 (`decideTaskEvidenceViewAccess`, `projectTaskEvidenceView`).
 CONSUMER: the ordinary model tool registry `createVscodeExtraTools` in
 `apps/vscode/src/sdk/vscode-runtime-builder.ts`, which pushes `inspect_task_evidence` ONLY inside
 `if (resolveTaskEvidenceViewEnabled())` next to `createTaskWorkLedgerTool`.
 GRANT: `task-evidence-grant.ts` host-owned registry + `task-evidence-grant-ingress.ts` trusted
 operator ingress. Tool: `task-evidence-tool.ts` (`inspect_task_evidence`, strict `view`-only input).

CAPABILITY_SCHEMA_AND_FIELD_ALLOWLIST=
 SCHEMA `aa03.task-evidence-view.v1`; CLOSED view union `ledger_state | obligation_summaries |
 qualification_status`; envelope `schema,view,revision,completeness,truncated,outputChars`.
 ledgerState: revision,statusKind,terminalReason,completionPolicy,suspended,activeItemId,
 roundsUsed,roundLimit,counts{total,verified,attested,withdrawn,outstanding,blocked},
 mandatoryOutstandingCount,mandatoryOutstandingItemIds.
 obligationSummaries: itemCount,emittedItemCount,truncated,items[{itemId,state,parentItemId,
 assuranceRequirement,hasVerificationCondition,receiptCount,attestationCount}].
 qualificationStatus: qualificationRequirement,qualificationCoverage,authorityOutcome,
 completionPolicy,counts. NO free-form bodies (title/nextAction/checkpoint summary/account/
 limitations/evidence refs/verificationCondition text), no path, no session/credential/token.

AUTHORITY_AND_GRANT_CONTRACT=
 `decideTaskEvidenceViewAccess` frozen precedence capability -> task identity -> grant lifecycle
 -> view admission -> grant scope; refusal reasons `capability_disabled`,
 `task_identity_invalid`, `grant_absent`, `grant_revoked`, `grant_expired`, `grant_task_mismatch`,
 `view_not_admitted`, `view_not_granted`. Grant is host-owned, keyed by sessionId and bound to
 taskId + one view, ceiling 32 entries; recorded ONLY from a modal operator confirmation via
 `authorizeTaskEvidenceView` (`operator_declined` records nothing). Every tool call revalidates
 binding currency (`isCurrent`), the capability bit, the committed sessionId/taskId and the live
 grant; a disposed/stale binding refuses with `stale_binding`. Enabling the flag alone is NOT a
 grant.

FEATURE_DEFAULT_AND_ACTIVATION=
 `task-evidence-view` registered in `dogfood-feature-profile.ts` as EXPLICIT_OPT_IN /
 SECURITY_OR_AUTHORITY with `stableDefault:false`, `dogfoodDefault:false`, override env
 `CLINEMM_TASK_EVIDENCE_VIEW`; effective state resolved through `applyDogfoodFeatureActivationProfile`
 and `resolveTaskEvidenceViewEnabled()` in `dogfood-feature-activation.ts`. DEFAULT_OFF in both
 stable and dogfood; explicit operator override wins in either direction;
 `check-dogfood-feature-conservation.ts` -> exit 0 (10 switches inventoried).

LIFECYCLE_AND_DISCLOSURE_CONSERVATION=
 `disposeTaskWorkLedgerBinding` calls `clearTaskEvidenceViewGrants(sessionId)`; a stale binding
 discloses nothing; revoked/expired/task-mismatched/cross-view/unauthorised views refuse with no
 data; the disposal test asserts the grant is gone and the old binding refuses (`stale_binding`).

READ_ONLY_STATE_CONSERVATION=
 Three admitted inspections leave `JSON.stringify(coordinator.model())`, the coordinator's
 engineering revision value and the recorded grant byte-identical (W3.4 test). Inspection never
 writes ledger revision, obligation outcome, approval, dispatch or resource authority.

EVIDENCE_REVISION_STATUS_AND_BOUNDS=
 Single committed snapshot revision carried on every projection; missing qualification facts stay
 `null` (unknown) and are never promoted; cardinality bound `TASK_EVIDENCE_VIEW_MAX_ITEMS=24`
 and serialized bound `TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS=4096` are BOTH enforced in
 `projectTaskEvidenceView` (the projection honestly shrinks the emitted set and reports
 `truncated`/`completeness:"partial"`). Found and fixed a real W3 defect: the char bound had been
 declared but not enforced (4500 chars for 24 items) — now enforced.

AUTHORIZED_POSITIVE_CONTROL=
 W3 suite 20/20 passed, including positive controls for each of `ledger_state`,
 `obligation_summaries` and `qualification_status` with the correct revision, status, counts and
 `outputChars <= 4096`; operational-usefulness witness returns obligation summaries with no shell
 call and reports measured `outputChars`.

SHELL_POLICY_CONSERVATION=
 No policy/seatbelt/tool-policy file is in the scoped diff (`git diff --name-only | grep -iE
 'polic|seatbelt|tool-polic'` -> none). `editor-auto-approval-policy.r2-lattice` 8 tests passed;
 AA-02 (recon/c1/c2) + HAA (01 c10, 02 p1, 02 p2) suites passed (56 passed total, exit 0). No
 change to AA-02-C2 command decision, ALL semantics, explicit approval, deny, stop or revocation.

DAFNY_SUBJECT_PROOF_AND_CORRESPONDENCE=
 MODEL tools/formal-verification/verification/aa03.task-evidence-view.dfy, Dafny 4.11.0,
 `dafny verify` -> 15 verified, 0 errors: F1 authorization necessity, F2 scope conservation
 (+ different-view refusal), F3 lifecycle conservation, F4 non-escalation (EffectsOf <= {ReadView}),
 F5 allowlist + cardinality bound (MaxItems=24), F6 evidence-status fidelity (state token copied,
 never promoted), F7 positive control / non-vacuity. HARNESS aa03.correspondence-harness.dfy
 (includes the model) verifies 3/3 and `dafny translate js --include-runtime` (verification
 ENABLED) produces an executed oracle; runner aa03.formal-correspondence.ts:
 AA03_CORRESPONDENCE=PASS, VERIFY_EXIT=0, TRANSLATE_EXIT=0, HARNESS_RUN_EXIT=0,
 HARNESS_ARTIFACT_SHA256=e4ff638079555ed7051262d82c6e09b9924817d058a78e8cdd9de914e68f4769,
 ORACLE_ROWS=20 (15 decision rows + 5 projection rows), VITEST_TOTAL=3 PASSED=3 FAILED=0 SKIPPED=0,
 FAILURES=0. MODEL_SHA256=f3687fe151ae444f27721bb12c025940f62cc6e5a0d6cb572e22c2f904918c46,
 HARNESS_SHA256=93d201b3f177d759d7264f02484f7125ff49a21e89045b4f39aed93e1572bf00.
 Correspondence test compares the EXECUTED verified-model rows against the production pure seam
 `decideTaskEvidenceViewAccess` (decision equality) and `projectTaskEvidenceView` (cardinality
 bound, honest truncation, no state promotion); the non-vacuity control confirms the SAME
 comparator rejects a deliberately perturbed decision. Not an unused handwritten function.

UNMODELED_MECHANISMS=
 A1 host grant registry persistence/authority (task-evidence-grant.ts); A2 binding currency and
 committed task identity supplied by the host (session-host.ts isCurrentBinding + committed
 snapshot); A3 the capability activation seam's effective feature state
 (dogfood-feature-activation.ts); A4 single-revision attributable producer state and absence of
 disk/kernel/provider races; A5 the byte-level serialized-size trim beyond the proved cardinality
 bound. No filesystem, session store, kernel, provider or OS behaviour is modelled or claimed.

EXECUTED_GATES_AND_EXITS=
 - W3 qualification vitest (`act-clinemm-aa-03.task-evidence-view.test.ts`) -> 20 passed / exit 0
 - executed formal-to-production correspondence runner -> AA03_CORRESPONDENCE=PASS / exit 0
 - extension typecheck (`apps/vscode` `tsc --noEmit`) -> exit 0 (empty output)
 - dogfood feature-conservation check -> exit 0 (10 switches OK)
 - AA-02/HAA/shell-policy conservation vitest -> 56 passed / exit 0
 - Dafny verify model (15 verified 0 errors) + harness (3 verified 0 errors) -> exit 0
 - pre-commit (gitleaks + biome) -> clean on the SUBJECT commit
 NOTE: `dogfood-feature-profile.test.ts` W9 fails at HEAD on a pre-existing stale expectation
 (registry entry `twl-baseline-relative-admission` present at HEAD, absent from the W9 expected
 list at HEAD); unrelated to this ACT and left untouched.

SUBJECT_HEAD/TREE=add9d1f6e23a9d35e59b2b32c5d7583f6a5a7c34 / 8d8592093cea547a0bb622986b83457a0acc6db3
EVIDENCE_ROOT_AND_MANIFEST=.factory/evidence/ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01/ + SHA256SUMS
FINAL_HEAD/TREE=the evidence-only commit carrying this report (no source delta after SUBJECT_HEAD); no push, no install
REPOSITORY_HYGIENE=CLEAN tracked/staged for ACT-owned paths after commit; protected stash preserved.
LIVE_QUALIFICATION=NOT_EXECUTED
REOPEN_CONDITION_OR_OPERATOR_NEXT_STEP=D1 closed; no required source follow-up. Operator-owned
next steps (separate authority): set CLINEMM_TASK_EVIDENCE_VIEW=1 and record a per-task grant via
the trusted operator ingress to exercise the capability; dogfood/stable defaults and live
qualification remain separate operator decisions.
