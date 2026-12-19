# ACT-CLINEMM-VE-BRQ-01 — terminal report

```
ACT_ID=ACT-CLINEMM-VE-BRQ-01
TERMINAL_DISPOSITION=D1_BRQ01_PRODUCTION_RECON_AND_CONTRACT_READY
ENTRY_HEAD/TREE=dc3c64e826f6139de6e7e1f5020926b7556e012a / a07609d2e9080ab55942ce5f75bd130f51216484
SUBJECT_HEAD/TREE=dc3c64e826f6139de6e7e1f5020926b7556e012a / a07609d2e9080ab55942ce5f75bd130f51216484 (probe run on unmodified entry; evidence-only commit follows)
FINAL_HEAD/TREE=<evidence-only commit; see SHA256SUMS + git log>
CUSTODY=CLEAN entry worktree; stashes preserved (stash@{0} daf01-wip, stash@{1}); no in-progress git op; remote anchor e1a2bb1e… exists locally as ancestor with tree 5f86e31d… (content correspondence established, no new ancestry gate)
OVERLAP_AND_REUSE_DISPOSITION=No existing baseline-relative/non-regression feature (grep absent + code reading of closed success-criterion vocabulary). Reuse committed-subject structured family; do NOT add parallel system.
SELECTED_PRODUCTION_ROUTE=COMMITTED SUBJECT (ISOLATED_COMMITTED_SUBJECT): runCommittedSubjectQualification → CommandJobManager → JUnit parse → manifest+artifacts → validateCommittedSubjectQualificationEvidence
ALTERNATIVE_ROUTES_AND_ASSURANCE=LOCAL WORKING COPY (LOCAL_ENGINEERING_CHECK, in-process receipt) distinct; not conflated. Committed route honest limits: endpoint integrity only, no OS/net isolation, workloadCanModifyEvidenceDirectory=true.
CURRENT_ABSOLUTE_PASS_AUTHORITY=exit_status_zero only (verification-pack success criteria); non-zero exit → fail; all sinks require outcome==="pass".
STRUCTURED_OBSERVATION_AND_CASE_IDENTITY=Raw JUnit HAS per-case names + failure messages (probe-confirmed); incumbent parser discards them (aggregate counts + suite metadata only). Extension needed in BRQ-03/04.
BASELINE_AUTHORITY_AND_FRESHNESS_GAPS=No baseline authority/epoch exists anywhere; no host-anchored anti-flakiness evidence; authoritative only when consumer supplies independent manifestSha256 anchor.
REAL_SEAM_PROBE_MATRIX_AND_RESULTS=clean→pass; baseline-failing→fail(exit1, 4 tests/1 fail); repeat→identical names+signature; replaced-failure→fail(1 fail, different case); removed-failing→pass(incumbent collapses removal); skipped-failing→pass(incumbent collapses skip); changed-signature→fail(same case id, diff msg); absent-selection→invalid_evidence; syntax-error→fail/no report. Parser controls: empty/truncated→null.
COMPARISON_DOMAIN_AND_REFUSAL_RULES=Frozen in BRQ01-COMPARISON-CONTRACT.md (truth table + refusal causes + credit relation).
FORMAL_DAFNY_TARGET_AND_GATE_DISCOVERY=tools/formal-verification pinned Nix + Dafny 4.11.0; gate vtk-qualify.ts/qualify.sh; VTK-06 kernels local-receipt-gate(12 ensures)+local-observed-subject(6 ensures), 16384+64 cases; BRQ-P01..P08 new pure decisions.
BRQ02_WORK_ORDER_AND_REOPEN_CONDITIONS=BRQ01-BRQ02-WORK-ORDER.md; BRQ-02 can start; BRQ-03/04 blocked on per-case JUnit extraction seam.
EVIDENCE_PATH_AND_MANIFEST_VERIFICATION=.factory/acts/ACT-CLINEMM-VE-BRQ-01/ + SHA256SUMS (verified)
EXECUTABLE_GATES_ACTUALLY_RUN=repository-hygiene, extension-typecheck (see gate logs)
UNAVAILABLE_OR_UNOBSERVABLE=per-case identity via production parser; host-anchored manifestSha256 creation; OS/process isolation; continuous integrity; no live operator qualification.
PRODUCTION_SEMANTIC_DELTA=NONE
IMPLEMENTATION=NOT_AUTHORIZED_BY_BRQ01
FORMAL_PROOF=PLANNED_NOT_EXECUTED_BY_BRQ01
LIVE_QUALIFICATION=NOT_EXECUTED
PUSH_RELEASE_VSIX_INSTALL=NOT_AUTHORIZED
```

## Evidence class
W2 witnesses: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (real production producer + real subprocesses
against disposable temp git fixtures; canonical repo untouched).

## Witness matrix detail
| Witness | Outcome | Exit | Tests/Fail/Skip | Case-set observation |
| --- | --- | --- | --- | --- |
| clean | pass | 0 | 3/0/0 | testcases adds, adds negatives, adds zero |
| baseline-failing | fail | 1 | 4/1/0 | + legacy defect; message Expected 5 Received 4 |
| baseline-failing-repeat | fail | 1 | 4/1/0 | identical names + signature |
| replaced-failure | fail | 1 | 5/1/0 | legacy defect fixed, new defect fails (count same) |
| removed-failing | pass | 0 | 3/0/0 | incumbent treats removal as pass |
| skipped-failing | pass | 0 | 4/0/1 | incumbent treats skip as pass |
| changed-failure-signature | fail | 1 | 4/1/0 | same case id, different message Expected beta Received alpha |
| absent-selection | invalid_evidence | — | — | cause check_selection_absent_from_subject |
| syntax-error-report-gap | fail | 1 | no report | counts null, validator outcome_not_pass |

Raw JUnit SHA-256 values recorded per witness in probe/brq01.w2-probe-results.json.
Validator authority = "authoritative" only where the probe supplied manifestSha256 anchor
(clean/removed/skipped) else "non_authoritative" / refused.
