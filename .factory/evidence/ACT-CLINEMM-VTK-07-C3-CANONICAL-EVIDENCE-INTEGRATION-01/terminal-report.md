# ACT-CLINEMM-VTK-07-C3-CANONICAL-EVIDENCE-INTEGRATION-01 — terminal report

TERMINAL_DISPOSITION = D1_VTK07_MULTI_TARGET_AUTHORIZATION_COMPOSITION_V3_QUALIFIED
PASS_WITH_NONBLOCKING_RESIDUE (documented P2 below); VTK-07 CLOSED.

Predecessor evidence directories are preserved unchanged. This is a NEW evidence directory.

## A. Machine-readable summary

```text
ACT_ID=ACT-CLINEMM-VTK-07-C3-CANONICAL-EVIDENCE-INTEGRATION-01
ENTRY_HEAD=ed820c568228799de1cea8a47e641cbcb943032e
ENTRY_TREE=3516280a171a03b7be27a0b75e5c4740aedd8cf6
QUALIFICATION_SUBJECT_HEAD=68c0589aa010a7e32fce10d0cf0b80322bcb4821
QUALIFICATION_SUBJECT_TREE=70e3590558c7db5cb83293406f2e21be8fb28893
FINAL_HEAD=<recorded by the evidence-only closure commit; see manifest.sha256 and git log>
TERMINAL_DISPOSITION=D1_VTK07_MULTI_TARGET_AUTHORIZATION_COMPOSITION_V3_QUALIFIED
PREDECESSOR_APPLICABILITY=CONSERVED (C2 subject bde4e917 used as evidence reference only; gate/suites unchanged since 6b6eb09e7)
AGGREGATION_ASSURANCE=V3
COMPOSITION_FORMAL_PROOF=PASS; THEOREM_FAMILIES=12/12 (13 lemmas verified individually; composed model 26 verified / 0 errors / 0 timeouts)
Q04_Q05_CANONICAL=PASS (146 rows / 9 sections, compiled composed model == production == independent oracle)
Q06_CANONICAL=PASS (mandatory, identity-checked); Q07_CANONICAL=PASS (mandatory, identity-checked)
Q06_REQUIRED_EXECUTED_PASSED=12/12; Q07_REQUIRED_EXECUTED_PASSED=8/8
MANDATORY_EXECUTABLE_EVIDENCE_OMISSION=DETECTED_EXPECTED (MISSING_EXECUTABLE_EVIDENCE rejected at COMPOSITION; R01 RED->GREEN)
C301_C308=DETECTED_EXPECTED (all; 8/8)
M09=EXTENDED (executable-evidence omission family added; DETECTED_EXPECTED)
CANONICAL_NORMAL=PASS; CANONICAL_ADVERSARIAL=PASS
SCOPED_POSITIVE_CONSERVATION=PASS (--kernel editor-auto-approval: composition/campaigns/executable_evidence qualified:false skipped:true)
ACCEPTANCE_PASS=14/14
PRODUCTION_SOURCE_DELTA=0
COMMON_GATE_DELTA=tools/formal-verification/gate/{kernels.ts,vtk-qualify.ts,vtk-qualify.test.ts}
WORKTREE_STATUS=clean at closure commit; PROTECTED_STASHES=stash@{0} 2419b000f533af247bce3457bbfa29118e96eb35 (preserved, not popped)
HOST_COMPLETION_DISPOSITION=<observed after attestation; see final answer>
LIVE_QUALIFICATION=NOT_RUN_OPERATOR_OWNED
V4_REFINEMENT=NOT_ESTABLISHED; V5_SYSTEM_COMPOSITION=NOT_ESTABLISHED
TOOLCHAIN: DAFNY=4.11.0 NODE=v22.22.3 BUN=1.4.4 VITEST=4.1.10 Z3=4.16.0
```

## B. Residual P1 closed by C3

The two residual C2 P1 defects were:

1. Q06/Q07 executable witnesses were NOT mandatory inputs of the canonical unscoped
   qualification verdict (R01).
2. No target-specific missing-executable-evidence negative control existed.

Both are closed by making the two existing C2 Vitest suites mandatory, exact-identity
checked execution steps of the gate and by extending the declared/executed adversarial
control set with `MISSING_EXECUTABLE_EVIDENCE`.

## C. W0 findings (the R01 RED)

Entry subject `ed820c568228799de1cea8a47e641cbcb943032e` (clean tracked worktree; protected
stash preserved). `qualify.sh` was run normal unscoped on the entry subject with
`RECEIPT_OUT`. It PASSED (`QUALIFICATION_VERDICT=PASS / RESULT=PASS / GATE_EXIT=0`) while
its receipt `executables` carried NO `executable_evidence` key and `grep` for
`P01|P02|P12|Q07|production-seam` found 0 matches in log and receipt.

Evidence: `raw/R01-red-baseline-ed820c568.log` and `raw/R01-red-baseline-ed820c568-receipt.json`.
This is the executed RED: the unscoped gate accepted with the two mathematical kernels valid
while mandatory Q06/Q07 evidence was absent (never executed).

## D. W1 — smallest canonical integration

`tools/formal-verification/gate/kernels.ts`:
- frozen `EXECUTABLE_EVIDENCE` roster: suite path + exact Vitest `fullName` for all 12 Q06
  P01–P12 and all 8 Q07 boundary fixtures (20 identities);
- `COMPOSITION_CHALLENGES` gained `MISSING_EXECUTABLE_EVIDENCE` (boundary `COMPOSITION`).

`tools/formal-verification/gate/vtk-qualify.ts`:
- `admitExecutableEvidence(reportText, expected, startedAtMs)` — fail-closed on malformed
  JSON, missing/old `startTime` (stale output), `success !== true`, failed/pending/todo
  counts, wrong total, wrong suite count/identity, missing/duplicate/unexpected identity,
  non-passed test status — all refused at the `COMPOSITION` boundary;
- `checkExecutableEvidence(work)` — runs the local pinned Vitest
  (`bun x --no-install vitest run --config vitest.config.ts <2 suite paths> --reporter=json
  --outputFile=<fresh work path>`) via the existing gate `run()` runner; rejects spawn
  failure / timeout signal / nonzero exit / missing report; validates through
  `admitExecutableEvidence`; returns report sha, suite sha, suite-source sha, command, cwd,
  toolchain, and emits `12c.executable_evidence`;
- `assertCompositionEvidenceComplete(executables, selection)` — mandatory final-composition
  acceptance: on a required run all of `composition`, `composition_campaigns`,
  `executable_evidence` must be present and qualified; on a scoped-excluded run none may
  claim qualified;
- `main()` calls `checkExecutableEvidence` inside `compositionSelection.run` and calls
  `assertCompositionEvidenceComplete` before any PASS receipt; scoped-excluded records
  `executable_evidence: {qualified:false, skipped:true}`.

`tools/formal-verification/gate/vtk-qualify.test.ts`: RED09 witnesses (6 tests) driving
the same predicates.

## E. W2 — bounded negative controls (M09 extension)

All controls drive the SAME `admitExecutableEvidence` / `assertCompositionEvidenceComplete`
/ `assertExecutableEvidenceExecution` predicates used by the normal gate. The adversarial
family `MISSING_EXECUTABLE_EVIDENCE` has subcases for C302, C303, C304, C305, C306.

| ID | Disposition | Observation |
|---|---|---|
| C301 | DETECTED_EXPECTED | positive complete Q04–Q07 (canonical normal + adversarial): 12c 20/20 (Q06 12, Q07 8) |
| C302 | DETECTED_EXPECTED | omit Q04/Q05 campaign receipt / mandatory section -> COMPOSITION refusal |
| C303 | DETECTED_EXPECTED | omit Q06 suite / truncate one P identity -> WRONG_EXECUTABLE_EVIDENCE_POPULATION / MISSING_EXECUTABLE_EVIDENCE at COMPOSITION |
| C304 | DETECTED_EXPECTED | omit Q07 suite / omit one boundary identity -> COMPOSITION refusal |
| C305 | DETECTED_EXPECTED | nonzero child exit / spawn-fail / timeout-signal / duplicate / skipped / malformed / zero-tests -> COMPOSITION refusal (no acceptance on exit/count) |
| C306 | DETECTED_EXPECTED | stale startTime -> STALE_EXECUTABLE_EVIDENCE; wrong suite path -> WRONG_SUITE_IDENTITY (fresh direct construction enforces exclusion) |
| C307 | DETECTED_EXPECTED | scoped `--kernel editor-auto-approval` PASS with composition/campaigns/executable_evidence qualified:false skipped:true (no full VTK-07 claim) |
| C308 | DETECTED_EXPECTED | full unscoped canonical PASS only after Q04–Q07 settle (normal + adversarial) |
| M09 | EXTENDED | executable-evidence omission family added; incumbent composition families conserved (MISSING_COMPOSITION_EVIDENCE, SHARED_DECLARATION_DRIFT, COMPOSITION_LEMMA_OMITTED, COMPOSITION_THEOREM_WEAKENED, COMPOSED_DECISION_WIRING_MUTATED all rejected) |

Adversarial receipt: `semantic_expected=28 executed=28`, `integrity_expected=17 executed=17`,
`required_mutations_not_executed=0`, `wrong_rejection_boundaries=0`; all 17 challenges
rejected at their named boundary; `MISSING_EXECUTABLE_EVIDENCE -> COMPOSITION rejected`.

## F. W3 — exact-subject qualification (QUALIFICATION_SUBJECT 68c0589aa)

All checks executed on QUALIFICATION_SUBJECT `68c0589aa010a7e32fce10d0cf0b80322bcb4821`
(tree `70e3590558c7db5cb83293406f2e21be8fb28893`), clean worktree.

```text
commits:
  29c1600fa0ea0a224b2db0eb809834574930f24f  ACT-CLINEMM-VTK-07-C3 W1: integrate Q06/Q07 executable evidence (R01 RED->GREEN)
  662fb2507abfc2f4e6a487557cd2b06bf3d8c6de  ACT-CLINEMM-VTK-07-C3 W2: extract execution-outcome predicate + C305 subcases
  68c0589aa010a7e32fce10d0cf0b80322bcb4821  ACT-CLINEMM-VTK-07-C3 W2 fix: restore composition-challenge declarations (QUALIFICATION_SUBJECT)
  <evidence-only closure commit>             this evidence directory only

canonical normal unscoped:            QUALIFICATION_VERDICT=PASS RESULT=PASS NORMAL_EXIT=0
canonical adversarial unscoped:       QUALIFICATION_VERDICT=PASS RESULT=PASS ADV_EXIT=0 (12c 20/20; 17/17 challenges rejected)
scoped --kernel editor-auto-approval: QUALIFICATION_VERDICT=PASS RESULT=PASS SCOPED_EXIT=0 (composition NOT_QUALIFIED)
gate unit/integration tests:          28 pass / 0 fail (GATE_TESTS_EXIT=0)
check-types:                          CHECK_TYPES_EXIT=0
repository-hygiene:                   9 pass / 0 fail (HYGIENE_EXIT=0)
editor regression roster:             15 files / 142 passed (EDITOR_SUITE_EXIT=0)
```

Evidence: `raw/<name>.log`, `raw/<name>-receipt.json`.



## G. Source / contract / roster identity binding

`roster-identity.json` binds (from the canonical normal receipt):
- subject head/tree, toolchain (vitest 4.1.10, node v22.22.3, bun 1.4.4), cwd, command;
- canonical `report_sha256` and both suite-source SHA-256 values;
- all 20 exact identities and per-suite counts/sha.

Production source delta = 0. Common gate delta = `tools/formal-verification/gate/{kernels.ts,
vtk-qualify.ts, vtk-qualify.test.ts}` only. No proof/theorem/witness semantic change.

## H. Documented P2 nonblocking residue

`vtk-qualify.ts` adversarial `catch` block assigns `composedFailureBoundary = e.boundary`
but that variable is never declared (pre-existing since `ece44744a`, independent of C3).
It only executes when the adversarial section throws, so it does not affect the accepted
adversarial PASS. In C3 it was observed when an intermediate (now-fixed) insert caused an
adversarial throw and the catch block crashed with `ReferenceError: composedFailureBoundary
is not defined`. Not repaired by C3 (out of scope; only reachable on the failing path; fix
would change the qualification subject). Recorded as P2 nonblocking residue.

## I. Acceptance ledger (parent A01–A14)

| Gate | Verdict | Note |
|---|---|---|
| A01 | PASS | entry/subject/final identity, stash, toolchain binding; closure commit |
| A02 | PASS | aggregation authority + evaluator consumer + admitted domain re-established |
| A03 | PASS | Q04–Q08 rosters frozen (146 rows / P01–P12 / 8 Q07 boundaries) |
| A04 | PASS | source/declaration closure bound; contract-strength binding conserved |
| A05 | PASS | T01–T10 mapped to verified proofs (26 verified / 13 lemmas) |
| A06 | PASS | T11/T12 verified against composed models |
| A07 | PASS | Q04/Q05 executable correspondence model==production==oracle |
| A08 | PASS | Q06 P01–P12 mandatory executed (12/12) |
| A09 | PASS | Q07 reachable boundary fixtures mandatory executed (8/8) |
| A10 | PASS | M01–M09 reported; M09 extended; no SURVIVED |
| A11 | PASS | no unresolved mandatory defect; production source delta 0 |
| A12 | PASS | existing gate engine reused; no new runtime authority/dependency |
| A13 | PASS | canonical unscoped adversarial PASS + target-specific negative controls |
| A14 | PASS | exact subject receipts, bounded claims, predecessor preserved |

ACCEPTANCE_PASS=14/14.

## J. Explicit exclusions

Universal classification truthfulness, full enumeration completeness, path canonicalization,
TOCTOU, end-to-end execution enforcement, live installed behaviour, V4 refinement, V5
system composition, release/VSIX/push. Not claimed. LIVE_QUALIFICATION=NOT_RUN_OPERATOR_OWNED.
