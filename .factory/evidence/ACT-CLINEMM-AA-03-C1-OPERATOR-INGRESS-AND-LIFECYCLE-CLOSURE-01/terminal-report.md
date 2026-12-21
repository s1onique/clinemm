# ACT-CLINEMM-AA-03-C1-OPERATOR-INGRESS-AND-LIFECYCLE-CLOSURE-01 — Terminal report

ACT_ID=ACT-CLINEMM-AA-03-C1-OPERATOR-INGRESS-AND-LIFECYCLE-CLOSURE-01
TERMINAL_DISPOSITION=D1 AA03_C1_OPERATOR_READY_SOURCE_QUALIFIED (source-qualified; live qualification NOT executed)
ENTRY_HEAD/TREE=d281526aa1c76f7895cbd60d8843b2bb0ac6424a / 38b5295205ab0267ba9389aa9e24b8da5bbba0c3
PARENT_AA03_CUSTODY=.factory/evidence/ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01/ (SHA256SUMS, formal/, raw/, terminal-report.md) preserved byte-for-byte;
 parent subject add9d1f6e23a9d35e59b2b32c5d7583f6a5a7c34 / 8d8592093cea547a0bb622986b83457a0acc6db3 is an ancestor of SUBJECT_HEAD;
 protected stash `stash@{0}: On main: SEP01-baseline-vscode` preserved; AA-03 model/harness bytes unchanged.

R1_OPERATOR_REGISTRATION_AND_REACHABLE_CONTROL=
 CONFIRMED DEFECT (before C1): `authorizeTaskEvidenceView` had exactly one caller outside its own module — the AA-03 test. No production operator could reach it.
 DELIVERED: new `apps/vscode/src/sdk/task-work-ledger/task-evidence-operator-surface.ts`
 (`describeTaskEvidenceViewGrantStatus`, `runAuthorizeTaskEvidenceViewControl`,
 `runRevokeTaskEvidenceViewControl`, port `TaskEvidenceViewOperatorPort`);
 `apps/vscode/src/registry.ts` commands `cline.authorizeTaskEvidenceView` /
 `cline.revokeTaskEvidenceView`; `apps/vscode/package.json` contributes.commands +
 commandPalette entries; `apps/vscode/src/extension.ts` registers BOTH commands
 (registerCommand) with `createTaskEvidenceViewOperatorPort` (modal
 `showWarningMessage`, quick pick over the CLOSED view vocabulary) and calls the
 surface functions with the HOST-resolved active task
 (`resolveActiveTaskIdForIncidentExport()`). Commands, never tools: the model
 cannot invoke them and cannot answer their dialogs.

R1_AUTHORIZED_POSITIVE_AND_DECLINE_CONTROLS=
 Positive chain (real functions, scripted operator port, fabricated task):
 runAuthorizeTaskEvidenceViewControl -> only the three admitted categories
 offered -> confirmation names {sessionId, taskId, view} -> `authorizeTaskEvidenceView`
 -> real registry grant -> `createTaskEvidenceViewTool` returns allowlisted facts
 (schema aa03.task-evidence-view.v1, correct revision, summaries present); a
 different view of the same task refuses `view_not_granted`.
 Decline/cancel: declined modal -> `operator_declined`, no grant, read refuses
 `grant_absent`; cancelled pick -> `cancelled`, no grant; no active task ->
 `no_active_task` (no selection/confirmation); task with no ledger ->
 `no_ledger_for_task`. Revoke: declined -> unchanged (still admitted); confirmed
 -> registry `revoked:true`, disclosure refuses `grant_revoked`; no grant present
 -> `no_grant`. Flag alone (`CLINEMM_TASK_EVIDENCE_VIEW=1`, no grant) -> `grant_absent`.

R2_GRANT_LIFECYCLE_CONTRACT_AND_REAL_SEAM=
 DEFECT (AA-03 review R2): the ingress validated the subject BEFORE the
 asynchronous `control.confirm()` and committed it verbatim afterwards.
 FIX: pure `decideTaskEvidenceGrantCommit(facts)` (frozen precedence
 operatorConfirmed -> bindingPresent -> bindingOccurrenceCurrent ->
 taskIdentityUnchanged -> no conflictingStandingGrant) plus re-establishment of
 every fact from HOST authority AFTER the confirmation answers. The binding is
 compared by REGISTRATION OCCURRENCE (object identity), never by id string.

R2_CONFIRMATION_COMMIT_AND_INVALIDATION_DISPOSITION=
 Real-seam tests (disposable fabricated ledger bindings, real registry):
 - binding disposed while confirming -> `task_unbound_before_commit`, no grant,
   stale binding refuses `stale_binding`, no ledgerState disclosed.
 - binding REPLACED while confirming (same sessionId AND same taskId string) ->
   `binding_superseded`, no grant (occurrence, not id string, is the subject).
 - unrelated standing grant (different view) -> `existing_grant_conflict`; the
   original grant is preserved, the other view still refuses `view_not_granted`;
   re-authorizing the SAME view reports `already_applicable`.
 - decline -> `operator_declined`, no mutation; expired/revoked/mismatched
   grants refuse at the disclosure boundary (parent suite conserved).

R2_REVOCATION_AND_DISCLOSURE_CONSERVATION=
 Legitimate repeated reads under an unchanged valid grant stay admitted (3
 consecutive reads); disposal releases the grant and the next read refuses
 `stale_binding`; one-view scope conserved; revoke control is reachable and
 truthful and reads the registry itself (no UI-only grant state).

R3_SERIALIZATION_BOUNDARY_AND_METRIC=
 Boundary: the EXACT model-facing tool payload returned by `inspect_task_evidence`
 — `{ok, admitted, ...projection, outputChars}` — serialized with `JSON.stringify`.
 Metric: JavaScript UTF-16 code units (`String.length`), NOT bytes, NOT code
 points, NOT tokens. `outputChars` is now a fixed point over that complete payload
 (it includes the envelope fields and the `outputChars` field itself), the 4096
 bound is enforced on it in `projectTaskEvidenceView` (size-driven shrink) and
 re-checked at the tool boundary (`response_bound_exceeded` refusal if
 irreducible). Refusals no longer echo caller-supplied free-form `view` text
 (only an admitted category token may be named back). Caveat: any
 provider/transport envelope outside the tool is NOT covered.

R3_FINAL_RESPONSE_CARDINALITY_SIZE_AND_TRUNCATION=
 Asserted on the ACTUAL tool result: for all three views
 `outputChars === JSON.stringify(result).length <= 4096` with a non-vacuous data
 payload; 60 fabricated obligations -> `itemCount=60`, `emittedItemCount <= 24`,
 `truncated:true`, `completeness:"partial"`, measured size <= 4096; 30 obligations
 -> cardinality bound independently respected; Unicode/emoji/quote ids -> the
 reported size equals the UTF-16 length (strictly greater than the code-point
 count, <= byte length); oversized/unadmitted input -> bounded refusal with no
 echo and no data; no-data semantics preserved (`grant_absent` carries no body).

READ_ONLY_AND_SCOPE_CONSERVATION=
 No shell/tool-policy/Seatbelt/workspace-root file touched (diff contains none);
 the grant still confers no write/approval/execution/settlement authority; the
 tool input schema is still `view`-only with `additionalProperties:false`; a
 `path` argument refuses `input_not_admitted` without echo. Parent read-only
 state-conservation tests conserved (20/20).

FEATURE_DEFAULT_AND_ACTIVATION=
 `task-evidence-view` remains EXPLICIT_OPT_IN / SECURITY_OR_AUTHORITY with
 `stableDefault:false`, `dogfoodDefault:false`, override `CLINEMM_TASK_EVIDENCE_VIEW`;
 DEFAULT_OFF in both profiles; flag alone grants nothing (asserted);
 `check-dogfood-feature-conservation.ts` -> exit 0 (10 switches inventoried).

DAFNY_SUBJECT_PROOF_AND_CORRESPONDENCE=
 NEW MODEL tools/formal-verification/verification/aa03c1.grant-commit.dfy
 (Dafny 4.11.0, `dafny verify` -> 6 verified, 0 errors): L1 valid commit requires
 every currency fact, L2 invalidated request never commits, L3 commit preserves
 binding occurrence + task identity, L4 decline is always `OperatorDeclined` and
 never commits, L5 positive lifecycle (commit iff all facts hold), L5b released
 binding never commits. HARNESS aa03c1.correspondence-harness.dfy (7 verified,
 0 errors) executed via `dafny translate js --include-runtime`; runner
 aa03c1.formal-correspondence.ts: AA03C1_CORRESPONDENCE=PASS, VERIFY_EXIT=0,
 TRANSLATE_EXIT=0, HARNESS_RUN_EXIT=0, ORACLE_ROWS=15, VITEST_TOTAL=2,
 PASSED=2, FAILED=0, SKIPPED=0, FAILURES=0.
 MODEL_SHA256=7b4cc2bb5961f401a7d250d71450fbaad3643a4758c2dcad31c6a4a1a89634ca,
 HARNESS_SHA256=c42a3b15d94af46ab2fc601c4f667220f92239cc266760b1d4287f1de59f668c.
 The correspondence test compares EXECUTED verified-model rows against the
 production pure seam `decideTaskEvidenceGrantCommit` and includes a
 deliberate-disagreement comparator control, so it is not an unused handwritten
 function. Parent F1–F7 model/harness bytes and gate preserved. L6 (concrete
 serializer) classified as abstract-inherited + executably qualified in the R3
 tests, NOT modelled in Dafny.

UNMODELED_MECHANISMS=
 B1 host grant registry record/refuse behaviour; B2 host binding-occurrence
 identity and committed task identity; B3 the operator control answering a
 deliberate decision (VS Code modal / scripted port) — the production modal
 binding is source-witnessed only; B4 the capability activation seam's effective
 state; B5 the concrete UTF-16 serializer and the 4096 fixed point (executably
 qualified, not proved); B6 the extension-host event loop, provider transport and
 OS containment. No filesystem/session-store/kernel/provider behaviour modelled.

AA02_HAA_REGRESSION_CONSERVATION=
 editor-auto-approval-policy.r2-lattice (8) + HAA-01 c10 (3) + HAA-02 p1 (10) +
 HAA-02 p2 (16) + AA-02 recon (6) + AA-02-C1 (7) + AA-02-C2 (6) = 56 passed,
 exit 0. Parent AA-03 suite 20/20 passed, exit 0.

EXECUTED_GATES_AND_EXITS=
 - C1 real-seam vitest `act-clinemm-aa-03-c1.operator-ingress.test.ts` -> 15/15 passed, exit 0
 - parent `act-clinemm-aa-03.task-evidence-view.test.ts` -> 20/20 passed, exit 0 (combined run 35/35)
 - executed formal correspondence runner (`aa03c1.formal-correspondence.ts`) -> AA03C1_CORRESPONDENCE=PASS, exit 0
 - extension typecheck (`apps/vscode` `tsc --noEmit`) -> exit 0
 - dogfood feature-conservation check -> exit 0 (10 switches)
 - AA-02/HAA/shell-policy conservation vitest -> 56 passed, exit 0
 - repository hygiene gate (`factory/scripts/check-repository-hygiene.ts`) -> PASS, exit 0
 - biome check on the 8 changed apps/vscode files and the runner -> exit 0 after formatting
 - pre-commit (gitleaks + biome) -> clean on SUBJECT commit
 - Dafny verify model (6 verified) + harness (7 verified) -> exit 0
 NOTE carried forward: `dogfood-feature-profile.test.ts` W9 stale expectation is a
 pre-existing unrelated failure reported by the parent; not re-run/claimed here.

OPERATOR_USAGE_NOTE=operator-usage-note.md in this evidence root (activation,
 commands, confirmation, status, revoke, limitations, no live certification).

SUBJECT_HEAD/TREE=21554a686b8975bd83f98f20503ed5b99ba4279e / 4f0543d713ef718cd231eb9a68e0e34515a1a4ea
EVIDENCE_ROOT_AND_MANIFEST=.factory/evidence/ACT-CLINEMM-AA-03-C1-OPERATOR-INGRESS-AND-LIFECYCLE-CLOSURE-01/ + SHA256SUMS
FINAL_HEAD/TREE=the evidence-only commit carrying this report (no source delta after SUBJECT_HEAD); no push, no install, no release
REPOSITORY_HYGIENE=CLEAN tracked/staged for ACT-owned paths after commit; protected stash preserved
LIVE_QUALIFICATION=NOT_EXECUTED
REOPEN_CONDITION_OR_OPERATOR_NEXT_STEP=Source qualification complete. Operator-owned next step (separate authority): enable
 `CLINEMM_TASK_EVIDENCE_VIEW=1`, run `ClineMM: Authorize Task Evidence View` in the
 real extension host for the active task, confirm ONE admitted view, observe a
 live model read bounded at <= 4096 UTF-16 code units, then revoke through
 `ClineMM: Revoke Task Evidence View Grant`. Promotion of the default-off feature
 remains a separate operator decision.

LEDGER_VERIFICATION_STATE=
 Child `repository-hygiene`: HOST-VERIFIED (verdict verified, cause executed_check,
 receipt executable-evidence:cmd_mxwu3cyilucwxoul).
 Child `extension-typecheck`: BLOCKED — `request_verification` returned
 `executable_evidence_unavailable:oracle_not_authorized` twice (revisions 132 and
 136/139); the host does not authorize an agent-produced command output as the
 oracle for this executable_verification obligation (the same condition class is
 already recorded in the ledger as BJCC-08-Q4). The check ITSELF was executed
 directly on the committed subject: `cd apps/vscode && bun x tsc --noEmit -p
 tsconfig.json` -> exit 0 (command-job cmd_mxwu3i5wz08ge9r1), and its terminal
 output is in raw/02-extension-typecheck.log.
 Because the child remains outstanding, the host refuses the parent (root)
 `attest_completion` with `unresolved_children:root` (attempted at revisions 140,
 147). No fabricated verification, no weakened contract, no ledger settlement on
 agent output: the semantic parent obligation is left UN-SETTLED and this state is
 reported rather than worked around.
 The delivered source and evidence are unaffected by that bookkeeping gap.
 ENGINEERING_QUALIFICATION=COMPLETE (tests, typecheck, executed correspondence,
 hygiene, conservation gates all executed with recorded exits).
 LEDGER_SETTLEMENT=INCOMPLETE (host verification oracle unavailable for one child).
