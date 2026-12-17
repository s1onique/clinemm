# ACT-CLINEMM-VTK-07-C1-COMPOSITION-CLOSURE-01 — terminal report

TERMINAL_DISPOSITION = PARTIAL (composition formal proof PASS; composition campaigns Q04–Q07 NOT RUN; D1 NOT achieved)

Predecessor evidence (`.factory/evidence/ACT-CLINEMM-VTK-07-MULTI-TARGET-AUTHORIZATION-COMPOSITION-01`,
`.factory/evidence/ACT-CLINEMM-VTK-04-HOST-EXECUTION-POLICY-FORMAL-QUALIFICATION-01`) is preserved
unchanged. This is a NEW evidence directory.

## A. Machine-readable summary (observed values)

```text
ACT_ID=ACT-CLINEMM-VTK-07-C1-COMPOSITION-CLOSURE-01
ENTRY_HEAD=db520d1c50daff09163a74a88552f55a87f77748
ENTRY_TREE=c08303f7556f490a65e9be24465e0b48613d1ba2
QUALIFICATION_SUBJECT_HEAD=cbd76a6ce01550af24d40c935b7ae96ea5fb1865
QUALIFICATION_SUBJECT_TREE=a8cd7fe072123916b21c78b4cb43c7002ff83184
FINAL_HEAD=recorded by the evidence-only closure commit (see manifest.sha256)
PROTECTED_STASH=stash@{0} SEP01-baseline-vscode (preserved, not popped)
TOOLCHAIN_DAFNY=4.11.0 LEMMASCRIPT=0.6.21 BUN=1.4.4 NODE=v22.22.3
PRODUCTION_SOURCE_DELTA=0 files, 0 LOC
COMMON_GATE_DELTA=tools/formal-verification/gate/kernels.ts (+79), tools/formal-verification/gate/vtk-qualify.ts (+207)
VERIFICATION_FILE_DELTA=tools/formal-verification/verification/vtk07.composition-lemmas.dfy (new, committed)
NEW_RUNTIME_AUTHORITIES=0
NEW_RUNTIME_DEPENDENCIES=0
```

## B. What was established (executed evidence)

```text
COMPOSITION_FORMAL_PROOF=PASS
  composed model = regenerated vtk04 + regenerated vtk07 model (shared
  `datatype EditTargetClassification` byte-identical, duplicate elided)
  + vtk07.composition-lemmas.dfy
  dafny verify (whole): 26 verified, 0 errors, 0 timeouts
  dafny audit: 0 findings
  per-lemma (--filter-symbol=<lemma>.): 13/13 lemmas verified individually
  theorem -> lemma mapping:
    T05  T05_join_associative, T05_join_commutative, T05_join_idempotent
    T06  T06_concat_nonempty, T06_concat_empty_left, T06_concat_empty_right
    T07  T07_multiset_equal
    T08  T08_insert_existing, T08_repeat_sequence
    T09  T09_append_nonempty, T09_replace_greater
    T11  T11_empty_or_unavailable_asks
    T12  T12_composed_decision_exact
  T01-T04/T10 remain discharged by the predecessor frozen biconditionals
  (preserved unchanged; not re-run for paperwork).
NEGATIVE_CONTROLS(composition)=3/3 rejected at boundary COMPOSITION:
  MISSING_COMPOSITION_EVIDENCE, SHARED_DECLARATION_DRIFT, COMPOSITION_LEMMA_OMITTED
CANONICAL_UNSCOPED_ADVERSARIAL=PASS (RESULT=PASS, QUALIFICATION_VERDICT=PASS)
  receipts: BASE_PROOF_QUALIFICATION PASS; EXECUTABLE_QUALIFICATION PASS
  (incl. step 12.composition); ADVERSARIAL_QUALIFICATION PASS;
  FINAL_COMPOSED_QUALIFICATION PASS
  semantic mutations: all predecessor campaigns still rejected (VTK-02/03/04/06/07)
  integrity challenges: 11 predecessor families + 3 composition families rejected
REPOSITORY_HYGIENE=bun test ./factory/scripts/repository-hygiene.test.ts -> 9 pass, 0 fail
EXTENSION_TYPECHECK=bun run check-types -> exit 0 (protos, tsc, compat, webview)
PREDECESSOR_EVIDENCE_UNCHANGED=yes (new evidence directory only)
```

## C. Acceptance ledger (original parent IDs; honest verdicts)

| Gate | Verdict | Note |
|---|---|---|
| A03 complete frozen rosters incl. Q04–Q07 | NOT COMPLETE | T05–T12 rosters frozen; Q04/Q05 differentials, Q06 P01–P12 witnesses and Q07 boundary fixtures not authored |
| A05 T01–T10 mapped to verified proofs incl. algebra | PASS | T05–T09 now verified; T01–T04/T10 by predecessor biconditionals |
| A06 T11/T12 verified against the real applicable evaluator | PASS | T11/T12 verified over the composed mechanically generated models |
| A07 differential campaigns Q04/Q05 | NOT RUN | predecessor Q01–Q03 preserved; Q04 metamorphic and Q05 policy-tuple differentials not authored |
| A08 Q06 P01–P12 production-wired outcomes | NOT RUN | not authored |
| A09 Q07 boundary evidence | NOT RUN (beyond predecessor) | composition has no new runtime boundary; production boundary unchanged |
| A10 M01–M09 fault-class coverage incl. composition safety/seam controls | PARTIAL | predecessor 5 VTK07 mutants + 3 composition negative controls; request-seam mutant and full M01–M09 mapping not executed |
| A11 no unresolved mandatory defect | PASS (scope of this delta) | no production RED established |
| A12 no new framework/authority | PASS | gate engine + manifest registry reused; 0 runtime authorities/dependencies |
| A13 canonical positive + target-specific negative controls; predecessor preservation | PASS | canonical unscoped adversarial PASS; 3 composition negative controls rejected; predecessor evidence untouched |
| A14 exact subject/closure receipts, bounded claims | PASS | subject cbd76a6ce; this evidence-only closure commit |

ACCEPTANCE_PASS = NOT 14/14 (D1 NOT achieved).

## D. First remaining boundary

`FIRST_REMAINING_BOUNDARY=Q04/Q05 composition differentials (production-side metamorphic + 12-tuple policy composition) and Q06 production-wired witnesses P01–P12; then the request-seam composition mutant and M01–M09 fault-class mapping.`

## E. Explicit exclusions

Not claimed: classification fact truthfulness, full enumeration completeness, path
canonicalization, TOCTOU, end-to-end enforcement, system-level proofs (V4/V5),
live/dogfood qualification, push, release, VSIX packaging.
