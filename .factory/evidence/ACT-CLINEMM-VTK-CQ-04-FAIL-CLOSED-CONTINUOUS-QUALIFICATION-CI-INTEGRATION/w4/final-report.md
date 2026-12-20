# W4 — Final report (ACT-CLINEMM-VTK-CQ-04)

ACT_ID=ACT-CLINEMM-VTK-CQ-04-FAIL-CLOSED-CONTINUOUS-QUALIFICATION-CI-INTEGRATION
TERMINAL_DISPOSITION=D2 CQ04_CI_SOURCE_QUALIFIED_HOSTED_OR_CANDIDATE_WITNESS_PENDING
ENTRY_HEAD=41272f754ec9fa147f8927b76677fc4d37885b46
ENTRY_TREE=b7e93549b36ea0b14e2c39c63d8b465bf036c0b3
SUBJECT_HEAD=41272f754ec9fa147f8927b76677fc4d37885b46
SUBJECT_TREE=b7e93549b36ea0b14e2c39c63d8b465bf036c0b3
CANONICAL_ROOT=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth branch=main origin=git@github.com:s1onique/clinemm.git
PREDECESSOR_CQ03_C1_CUSTODY=historical final 836260914142c7d55d06ccfcfddb3536ddcc4977 tree f473f77822c1e36af7881e65bb277b1b56e6e9bd; genuine successor receipt SHA-256 4c6c5b12563394ddcc2fdf051508936e64d0134ae71d8cffa2f6b2128c1cdb64 (conserved, unmodified)

CI_INCUMBENT_SEAM_AND_TRIGGER_POLICY=.github/workflows/vtk-qualification-freshness.yml — pull_request[main], push[main], workflow_dispatch; no narrow path filter
REQUIRED_SUBJECT_AND_EXACT_SCOPE=vtk-kernel.renewal-budget / RENEWAL_BUDGET_PROOF_RECEIPT (frozen)
REPORT_ONLY_AND_UNSUPPORTED_SCOPES=full 21-subject roster conserved; editor-auto-approval flagged conservation-control; 6 STALE gate targets + 1 NOT_QUALIFIED + 12 UNKNOWN remain report-only, never silently green; no auto-enrollment
EXACT_REVISION_PROVENANCE_AND_TRUST_BOUNDARY=checkout fetch-depth 0; outcome bound to actual resolved HEAD/tree; shallow history refused (exit 3, zero invocations); candidate job trusted-context only (push-main / dispatch-main)
CI_PERMISSIONS_AND_EXECUTION_BOUND=permissions contents:read only; no secrets; timeouts 20m/45m; single selected subject, one attempt, no retry, no commit/push/merge
CI_INVOCATION_EVIDENCE_OWNERSHIP=CI-QUALIFICATION-RUN:<github-actions:runId:attempt|local:token>; acceptance-id prefix ACC-CQ04-CI; disposable invocation-scoped staging sink; tracked index + sealed ACT roots never written
FRESHNESS_CHECK_VERDICT_CONTRACT=PASS only on committed CURRENT for the exact mandatory scope; every UNKNOWN/STALE/NOT_QUALIFIED/missing/mismatch fails closed (non-zero); exit 0 never assumed CURRENT
CANDIDATE_PREPARATION_AND_COMMITTED_ACCEPTANCE_BOUNDARY=prepare-candidate exit 0 = preparation success, NEVER CURRENT; committedAcceptance=false always; candidate preserved in staging only; human/ACT commit handoff required
CASES_EXPECTED/EXECUTED/PASS/FAIL/NOT_EXECUTED=36/36/35/0/1 (CI01–CI11 controls + regressions; genuine CI candidate real-gate = NOT_EXECUTED because baseline is CURRENT)
INCUMBENT_STATUS_AND_SELECTIVE_REGRESSIONS=freshness-status 40/40 pass; selective-requalify 17/17 pass; ci-qualification 14/14 pass; combined 71 pass / 0 fail
WORKFLOW_VALIDATION=STRUCTURAL — yaml.parse OK; triggers/permissions/timeouts/candidate-if/fetch-depth/no-write/no-commit checked; actionlint and yamllint absent (not executed)
GENUINE_ENTRYPOINT_SUBJECT_HEAD/TREE=41272f754ec9fa147f8927b76677fc4d37885b46 / b7e93549b36ea0b14e2c7b76677fc4d37885b46 (tree b7e93549b36ea0b14e2c39c63d8b465bf036c0b3)
GENUINE_CURRENT_REUSE_AND_INVOCATIONS=PASS REUSE_CURRENT exit 0, zero gate invocations; prepare-candidate REUSE_CURRENT exit 0 zero invocations
GENUINE_CANDIDATE_EXECUTION_AND_EVIDENCE_STAGE=NOT_EXECUTED (mandatory subject CURRENT on baseline); SYNTHETIC controls qualify candidate path (CI02/03/05/06/08)
HOSTED_CI_RUN_ID/EXACT_SUBJECT/RESULT=HOSTED_CI_NOT_EXECUTED (no push authorized; gh default token invalid; workflow not on default branch)
BRANCH_PROTECTION_REQUIRED_CHECK_STATE=NOT_CONFIGURED (operator action; repository settings not modified)
FINAL_CURRENT/STALE/UNKNOWN/NOT_QUALIFIED=2 / 6 / 12 / 1 across 21 subjects
VTK10_ARTIFACT_AND_GATE_TARGET_SUPPORT_STATUS=UNSUPPORTED (explicitly reported, not silently green); VTK-10 source qualification conserved
AUTOMATIC_FRESHNESS_CHECK=SOURCE_DELIVERED (workflow wired; hosted execution NOT_EXECUTED)
AUTOMATIC_REQUALIFICATION=BOUNDED_SINGLE_SUBJECT_CANDIDATE_ONLY
AUTOMATIC_AUTHORITATIVE_PUBLICATION=NOT_ACTIVATED
PRODUCTION_BEHAVIOR_DELTA=0
DEFAULT_GATE_SEMANTIC_DELTA=0
NEW_RUNTIME_AUTHORITIES=0
NEW_RUNTIME_DEPENDENCIES=0
NEW_VERIFICATION_FRAMEWORKS=0
HISTORICAL_EVIDENCE_MUTATIONS=0
GATES=repository-hygiene PASS exit 0 (22093 tracked paths, 0 ephemeral root fixtures; w4/gate-repository-hygiene.txt) · extension-typecheck PASS exit 0 (apps/vscode bun run check-types; w4/gate-extension-typecheck.txt)
PROTECTED_CUSTODY=stash@{0} SEP01-baseline-vscode untouched; foreign worktrees untouched

## Limitations

- Hosted CI run not observed (no push authorized; invalid gh default token). The workflow's
  source implementation does not prove a hosted run or branch-protection enforcement.
- Genuine candidate gate execution in CI is NOT_EXECUTED (baseline CURRENT). Candidate
  real-gate assurance cannot exceed CQ-03-C1's established scope.
- Workflow validation is STRUCTURAL (YAML parse + contract assertions); no actionlint/yamllint
  in the environment.

## Operator action / reopen condition

Enable the `vtk-qualification-freshness` required check on `main` in repository settings
(leave the `qualification-freshness` job as the required check; candidate job must NOT be a
required check). Reopen when a remotely observed hosted CI run exists at an exact committed
subject with its run identity, check result, scope output and artifact/receipt conservation.

## Next ACT recommendation

CQ-05 (coverage expansion): prioritize VTK-10 source→compiled-artifact binding and a supported
selective Elm qualification route (the original manual-tracking problem); consider gate-target
receipt support separately per concrete consumer need. Do NOT auto-open CQ-05 or promote a new
route into mandatory CI policy.
