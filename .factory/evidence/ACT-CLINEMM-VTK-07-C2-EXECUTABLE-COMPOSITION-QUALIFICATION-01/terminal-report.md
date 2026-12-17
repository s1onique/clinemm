# ACT-CLINEMM-VTK-07-C2-EXECUTABLE-COMPOSITION-QUALIFICATION-01 — terminal report

TERMINAL_DISPOSITION = D1_VTK07_MULTI_TARGET_AUTHORIZATION_COMPOSITION_V3_QUALIFIED

Predecessor evidence directories are preserved unchanged. This is a NEW evidence directory.

## A. Machine-readable summary

```text
ACT_ID=ACT-CLINEMM-VTK-07-C2-EXECUTABLE-COMPOSITION-QUALIFICATION-01
ENTRY_HEAD=ef23ef975bb64a19f30a5495445f34913e660d55
ENTRY_TREE=23a85936a6be28a06b771f7ecf98f5faa4f8162c
QUALIFICATION_SUBJECT_HEAD=bde4e917c924747cadef9ceb7b2da0036faf40b2
QUALIFICATION_SUBJECT_TREE=258a4f0fa58ebbed9109463f67b8e4750e7b353a
FINAL_HEAD=recorded by the evidence-only closure commit (see manifest.sha256)
PROTECTED_STASH=stash@{0} SEP01-baseline-vscode (preserved, not popped)
TOOLCHAIN: DAFNY=4.11.0 NODE=v22.22.3 BUN=1.4.4
AGGREGATION_ASSURANCE=V3
COMPOSITION_FORMAL_PROOF=PASS
THEOREM_FAMILIES=12/12
Q04=PASS (9 sections / 146 rows, model==production==oracle)
Q05=PASS (32 policy rows, model==production==oracle)
Q06=PASS (P01–P12, 12 vitest tests)
Q07=PASS (8 vitest boundary tests)
Q08=PASS (canonical adversarial PASS; check-types EXIT 0; hygiene 9/9; editor suite 142/142)
P01_P12=12/12 PASS
M01_M09=9/9 mapped; 7 DETECTED_EXPECTED, 2 retained predecessor receipts
ACCEPTANCE_PASS=14/14
PRODUCTION_SOURCE_DELTA=0 (no production repair; the scoped-selection defect was COMMON_GATE)
COMMON_GATE_DELTA=tools/formal-verification/gate/{vtk-qualify.ts,caseKeys.ts,kernels.ts}
LIVE_QUALIFICATION=NOT_RUN_OPERATOR_OWNED
V4_REFINEMENT=NOT_ESTABLISHED
V5_SYSTEM_COMPOSITION=NOT_ESTABLISHED
```

## B. Commits (source identity)

```text
0a30b41f8e5d0ff501994757b9cc679e5dc792b7  gate: scoped --kernel composition selection preservation + RED08
7e62ffdf5a73a2f82048639df1c80bdfd8ed0ded  Q06 production-seam witnesses P01–P12
551299fc0efd8afbc8c8f0b431b98571fdd4667d  W2 Q04/Q05 executable composition campaigns + Q07 boundary fixtures
bde4e917c924747cadef9ceb7b2da0036faf40b2  composition theorem contract-strength binding + weakened/wiring controls (QUALIFICATION_SUBJECT)
<evidence-only closure commit>                 this evidence directory only
```

## C. W0 findings

- Entry head/tree verified clean; protected stash preserved by identity.
- VTK04 / VTK07 / C1 applicability re-established in the same canonical run (`1.source`..`14.correspondence` PASS; composition 26 verified / 0 errors / 0 timeouts; 13 lemmas individually verified).
- Production seam confirmed as: `evaluateEditAutoApprovalForRequest` (editor-path-authority.ts) + `evaluateEditAutoApproval` (editor-auto-approval-policy.ts) consumed immediately by `SdkInteractionCoordinator.handleEditorOrApplyPatchApproval`.
- SCOPED-SELECTION RED confirmed: `qualify.sh --kernel editor-auto-approval` failed at COMPOSITION (MISSING MEMBER MODEL) because C1 ran `checkComposition` unconditionally while `--kernel` filters `models`. Fixed narrowly: `compositionScopeSelection` — unscoped run still requires composition; a scoped selection excluding a member neither requires it nor claims qualification (recorded `qualified:false`). Before log `scoped-kernel-editor-before.log`, after `scoped-kernel-editor-after.log` (EXIT 0).

## D. Executed evidence (counts, exits, runtimes)

```text
Q04/Q05 gate step 12b: 146 rows / 9 sections, compiled composed model == production == independent oracle (PASS)
Q06 vitest: 12 passed (P01..P12) EXIT 0
Q07 vitest: 8 passed EXIT 0
canonical unscoped --adversarial: RESULT=PASS EXIT 0 ELAPSED_S=106
  composition: 26 verified / 0 errors / 0 timeouts; 13 theorem lemmas verified individually
  challenges: 11 predecessor + 5 composition families all rejected at their named boundary
  (incl. COMPOSITION_THEOREM_WEAKENED -> COMPOSITION THEOREM CONTRACT DRIFT; COMPOSED_DECISION_WIRING_MUTATED -> COMPOSED DECISION DEFINITION DRIFT)
check-types: EXIT 0 ELAPSED_S=61
repository-hygiene: 9 pass / 0 fail EXIT 0
editor request/approval + coordinator vitest suites: 142 passed EXIT 0 (15 files)
```

## E. W3 controls

```text
M01 unavailable downgrade  DETECTED_EXPECTED  predecessor VTK07-M01 proof rejection retained; Q06 P04/P05 unavailable dominance observed
M02 outside masked         DETECTED_EXPECTED  predecessor VTK07-M02 retained; Q06 P03/P08 outside disposition observed
M03 early exit             DETECTED_EXPECTED  predecessor VTK07-M03 retained; Q06 P05 first/middle/last unavailable observed
M04 truncated targets      DETECTED_EXPECTED  request-seam mutant (targets.slice(0,1)) -> Q06 10 failed / 2 passed; diff+log in evidence
M05 unsafe empty           DETECTED_EXPECTED  predecessor VTK07-M04 retained; Q07 empty-population fixtures + Q06 P07 observed fail-closed
M06 reject-all             DETECTED_EXPECTED  predecessor VTK07-M05 retained; legitimate ALLOW witnesses P01/P02/P11 non-vacuous
M07 evaluator bypass       DETECTED_EXPECTED  request-seam mutant (decision := allow) -> Q06 8 failed / 4 passed; diff+log in evidence
M08 source binding         DETECTED_EXPECTED  predecessor SOURCE_BINDING challenges + SHARED_DECLARATION_DRIFT retained; contracts bound in gate
M09 missing/duplicate      DETECTED_EXPECTED  composition missing-member/lemma-omitted/wiring/weakened controls rejected; campaign asserts exact keys/sections
Composed semantic controls:
  BASELINE T11/T12 filtered verify: 2 verified 0 errors (status 0)
  MUTANT_B (ComposedDecision wiring editFilesExternally:=true): T12 status 4, 1 error  [ATTRIBUTABLE TO T12]
  MUTANT_C (ComposedDecision wiring classification:=inside): T11 status 4, 2 errors; T12 status 4, 2 errors [ATTRIBUTABLE TO T11/T12]
  (MUTANT_A downstream-policy unavailable:=allow is rejected by the evaluator's own lemma, not T11/T12 under filter; recorded, not used as the T11/T12 control)
```

## F. Acceptance ledger (parent A01–A14)

| Gate | Verdict | Note |
|---|---|---|
| A01 | PASS | entry/final identity, stash, toolchain binding; evidence-only closure commit |
| A02 | PASS | aggregation authority + evaluator consumer + admitted domain re-established |
| A03 | PASS | Q04–Q08 rosters frozen with exact keys/counts (146 rows / P01–P12 / Q07 boundaries) |
| A04 | PASS | source/declaration closure bound (1.source..4.generated PASS); contract-strength binding added |
| A05 | PASS | T01–T10 mapped to verified proofs (C1 applicability revalidated) |
| A06 | PASS | T11/T12 verified against composed models; semantic controls attributable to T11/T12 |
| A07 | PASS | Q04/Q05 executable correspondence model==production==oracle |
| A08 | PASS | Q06 P01–P12 production-seam witnesses executed |
| A09 | PASS | Q07 reachable boundary fixtures fail closed |
| A10 | PASS | M01–M09 mapped and detected; no SURVIVED; no missing applicable control |
| A11 | PASS | no unresolved mandatory defect; production source delta 0 |
| A12 | PASS | existing gate engine reused; no new runtime authority/dependency |
| A13 | PASS | canonical unscoped adversarial PASS + target-specific negative controls |
| A14 | PASS | exact subject receipts, bounded claims, predecessor preserved |

ACCEPTANCE_PASS=14/14. Production source delta = 0 (no repair authorized: no genuine production RED found; the only RED was the C1 gate scoped-selection regression, repaired in COMMON_GATE).

## G. Explicit exclusions

Universal classification truthfulness, full enumeration completeness, path canonicalization, TOCTOU, end-to-end execution enforcement, live installed behaviour, V4 refinement, V5 system composition, release/VSIX/push. Not claimed.

## H. Compound decisions

```text
D4 QC — EVIDENCE_QUALIFIED_ON_COMMITTED_SUBJECT (all Q04–Q08 evaluated on bde4e917c)
D5 EXIT — —
D1 TERMINAL — D1_VTK07_MULTI_TARGET_AUTHORIZATION_COMPOSITION_V3_QUALIFIED
D2 — —
D3 — —
NOT_RUN — LIVE_QUALIFICATION (operator-owned); V4/V5 proofs not established
```
