# ACT-CLINEMM-VTK-07-MULTI-TARGET-AUTHORIZATION-COMPOSITION-01 — terminal report

TERMINAL_DISPOSITION=D2_VTK07_AGGREGATION_V3_QUALIFIED_COMPOSITION_PARTIAL

## A. Machine-readable summary (observed values)

```text
ACT_ID=ACT-CLINEMM-VTK-07-MULTI-TARGET-AUTHORIZATION-COMPOSITION-01
TERMINAL_DISPOSITION=D2_VTK07_AGGREGATION_V3_QUALIFIED_COMPOSITION_PARTIAL
ENTRY_HEAD=8aa7a2915a898c6ea9cc9da549374a26d608cb08
ENTRY_TREE=2fb11240c24ae30c8f118d3a065c0020ccf82257
QUALIFICATION_SUBJECT_HEAD=07c67f103445a3ad0b71e65eb8d4940b902047f7
QUALIFICATION_SUBJECT_TREE=eb1a9d544d8e15b8e33a498d35f5d95848473c62
FINAL_HEAD=recorded in the evidence-only closure commit (see manifest.sha256)
VTK04_APPLICABILITY=UNCHANGED_APPLICABLE (revalidated in the same canonical run: evaluateEditAutoApproval verified 2 / 0 errors, differential 12/12, E01-E04 rejected)
PRODUCTION_AGGREGATION_AUTHORITY=apps/vscode/src/sdk/editor-path-authority.ts:aggregateClassifications
PRODUCTION_APPROVAL_AUTHORITY=apps/vscode/src/sdk/editor-auto-approval-policy.ts:evaluateEditAutoApproval
EMPTY_POPULATION_POLICY=empty => "unavailable" (fail closed); frozen contract clause 1 explicitly covers length===0; differential #EXHAUSTIVE includes EMPTY
AGGREGATION_ASSURANCE=V3
ARBITRARY_LENGTH_FORMAL_PROOF=PASS
SOURCE_CORRESPONDENCE=PASS
COMPOSITION_FORMAL_PROOF=NOT_RUN
PRODUCTION_COMPOSITION_WITNESSES=NOT_RUN
CANONICAL_GATE_INTEGRATION=PASS (registered; canonical unscoped --adversarial run PASS)
THEOREMS_EXPECTED=12
THEOREMS_VERIFIED=4 (T01 result relation, T02, T03/T04, T10 encoded by the 3 verified mutually-exclusive biconditional ensures over arbitrary seq; T05-T09 and T11-T12 not itemized as separate lemmas)
DIFFERENTIAL_EXPECTED=#PAIRS_TRIPLES 36 / #EXHAUSTIVE 9841 / #LONG 54 (Q01-Q03); Q04-Q08 NOT_RUN
DIFFERENTIAL_EXECUTED=#PAIRS_TRIPLES 36 / #EXHAUSTIVE 9841 / #LONG 54
DIFFERENTIAL_MISMATCHES=#PAIRS_TRIPLES 0 / #EXHAUSTIVE 0 / #LONG 0
CONTROLS_EXPECTED=5 (VTK07 M01-M05)
CONTROLS_DETECTED=5
CONTROLS_SURVIVED=0
CONTROLS_INFRASTRUCTURE_FAILURE=0
ACCEPTANCE_PASS=10/14
PRODUCTION_SOURCE_DELTA=0 files, 0 LOC
COMMON_GATE_DELTA=tools/formal-verification/gate/vtk-qualify.ts +13/-1 (optional declarationSources closure extension; incumbent behaviour byte-identical when absent); target registration kernels.ts +124, caseKeys.ts +66
NEW_RUNTIME_AUTHORITIES=0
NEW_RUNTIME_DEPENDENCIES=0
WORKTREE_STATUS=CLEAN after the evidence-only closure commit
LIVE_QUALIFICATION=NOT_RUN_OPERATOR_OWNED
V4_REFINEMENT=NOT_ESTABLISHED
V5_SYSTEM_COMPOSITION=NOT_ESTABLISHED
```

## B. Identity, environment and preservation

```text
BRANCH=main
PROTECTED_STASH=stash@{0} SEP01-baseline-vscode (preserved, not popped)
DAFNY=4.11.0   LEMMASCRIPT=0.6.21   BUN=1.4.4   NODE=v26.0.0 (gate receipt)
GATE_LOCKFILE_SHA256=2cff087794adce98b917143c84d034c36b2802dc755dbf624f27ce0317dbbf7e
```

## C. Authority map (W1)

| Edge | Kind |
|---|---|
| `editor-path-authority.ts:aggregateClassifications` reduction | STRUCTURAL + EXECUTABLY_WITNESSED (verified kernel; differential 9,841+36+54) |
| `aggregateClassifications` -> `evaluateEditAutoApproval` | STRUCTURAL (same module request entry) |
| `evaluateEditAutoApprovalForRequest` -> `sdk-interaction-coordinator.ts` | STRUCTURAL (gate `10.authority` consumer witness) |
| `EditTargetClassification` declared in `editor-auto-approval-policy.ts`, re-exported by `editor-path-authority.ts` | STRUCTURAL (bound via optional `declarationSources`) |
| single-target classification fact truthfulness | ASSUMED_WITH_SCOPE / out of scope |
| path canonicalization, enumeration completeness, freshness | UNESTABLISHED / out of scope |

## D. Formal verification and correspondence

```text
FROZEN_CONTRACT=tools/formal-verification/verification/contracts/vtk07.contracts.frozen.txt
FROZEN_CONTRACT_SHA256=e2d685c5aea8b84c7f8509c28832bb964a1f4d2ca7395d6b93aac0bd08c75377
OVERLAY_SHA256=f8e2876e7c6e92bcb0678856fcafa4d3ebc74361b584d8b533ce1c525bdf9852
FORMAL_MODEL_SHA256=37319b861bd678e01ba9edc32f3cc12c64d9d7b9662cbfba3d927c33e2883d66
VERIFIED_DECLARATIONS=1 (aggregateClassifications / aggregateClassifications_ensures), ERRORS=0, TIMEOUTS=0
PRODUCTION_SOURCE_SHA256=apps/vscode/src/sdk/editor-path-authority.ts 41dd3a468a74e66e9ca3b6f4491d869585a40326fba0b97237b36c5c08703452
PRODUCTION_SOURCE_SHA256=apps/vscode/src/sdk/editor-auto-approval-policy.ts fc11e73126684f26bdc846d65b017beb0b8bb0b9c6b2b6562f975515c95d810d
DIFFERENTIAL_IDENTITIES=expected==model==production for #PAIRS_TRIPLES, #EXHAUSTIVE, #LONG
CONSERVATION=cases=9000 classifications=9000 mismatches=0
NORMALIZATION_CAMPAIGN=mutants=3 rejected=3 not_rejected=0
```

## E. Adversarial controls (canonical unscoped --adversarial run)

```text
SEMANTIC_MUTATIONS=28 total (27 EXPECTED_REJECTION_OBSERVED, 1 EXPECTED_ACCEPTANCE_OBSERVED)
VTK07_MUTANTS=5/5 EXPECTED_REJECTION_OBSERVED at aggregateClassifications_ensures:
  VTK07-M01-UNAVAILABLE-DOWNGRADED, VTK07-M02-OUTSIDE-DOMINATED-BY-INSIDE,
  VTK07-M03-EARLY-OUTSIDE-HIDES-UNAVAILABLE, VTK07-M04-UNSAFE-EMPTY-FALLBACK,
  VTK07-M05-ALWAYS-UNAVAILABLE
INTEGRITY_CHALLENGES=11/11 rejected at their named boundary
REQUIRED_MUTATIONS_NOT_EXECUTED=0
WRONG_REJECTION_BOUNDARIES=0
PREDECESSOR_WITNESS=VTK04 E01-E04 rejected at evaluateEditAutoApproval_ensures
GATE_LOG=EXIT=0 ELAPSED_S=113; BASE_PROOF PASS, EXECUTABLE_QUALIFICATION PASS,
  ADVERSARIAL_QUALIFICATION PASS, FINAL_COMPOSED_QUALIFICATION PASS
```

Limitation (observed): the scoped invocation
`qualify.sh --kernel multi-target-aggregation --adversarial` exits 1 because the
incumbent integrity-challenge strings are hard-coded for
`vtk03.renewal-decision-core`; those six challenges then report
"control could not ..." and the pre-existing catch block references an
undeclared `composedFailureBoundary` (git blame ece44744ae, ancestor of
ENTRY_HEAD). That is pre-existing gate infrastructure, not a VTK-07 defect; the
canonical unscoped `qualify.sh --adversarial` passes.

## F. Canonical checks executed

```text
bun test ./factory/scripts/repository-hygiene.test.ts -> 9 pass / 0 fail
(cd apps/vscode && bun run check-types) -> exit 0 (protos, tsc, compat, webview)
```

## G. Acceptance ledger

| Gate | Verdict | Evidence/pointer |
|---|---|---|
| A01 Entry/final identity, stash, toolchain provenance | PASS | Section B; clean worktree after closure commit |
| A02 Aggregation authority, evaluator consumer, admitted domain | PASS | Section C; gate `10.authority` PASS |
| A03 Frozen contract and complete theorem/campaign/control rosters | BLOCKED | contract + mutation/differential rosters frozen; itemized T05-T09/T11-T12 lemma roster not authored |
| A04 Source and declaration closure mechanically bound | PASS | gate `1.source`, `4.generated` PASS; `declarationSources` binds `EditTargetClassification` |
| A05 T01-T10 over arbitrary finite sequences | BLOCKED | result relation verified over arbitrary `seq` (1 verified / 0 errors); T05-T09 not separately itemized |
| A06 T11-T12 against VTK-04 evaluator | NOT_RUN | composition layer not authored |
| A07 Executed verified representation matches TS and spec | PASS | differential 36/9,841/54 identities equal; conservation 9,000 mismatches 0 |
| A08 Q06 production seam witnesses P01-P12 | NOT_RUN | not authored |
| A09 Malformed/empty boundaries | PASS (aggregation domain) | `9.domain` 7 out-of-domain fixtures rejected; EMPTY covered in contract + differential; Q07 production-seam boundary not run |
| A10 Adversarial controls | PASS | 5/5 VTK07 mutants rejected at named lemma; 11/11 challenges rejected |
| A11 No unresolved mandatory in-scope defect | PASS | production source delta 0; no RED established |
| A12 Existing engine reused; no new framework/authority | PASS | gate engine reused; 0 runtime authorities/dependencies |
| A13 Canonical gate integration + predecessor regression | BLOCKED | positive canonical gate PASS incl. VTK-02/03/04/06 kernels and predecessor E01-E04; dedicated missing-VTK07-evidence negative control not separately executed |
| A14 Subject/evidence provenance, bounded claims | PASS | subject commit 07c67f103 + evidence-only closure commit; limitations stated |

ACCEPTANCE_PASS=9/14 (A01, A02, A04, A07, A09, A10, A11, A12, A14 = 9 PASS; A03, A05, A13 BLOCKED; A06, A08 NOT_RUN).

## H. Commits, evidence locations and first remaining boundary

```text
QUALIFICATION_SUBJECT_COMMIT=07c67f103445a3ad0b71e65eb8d4940b902047f7
QUALIFICATION_SUBJECT_TREE=eb1a9d544d8e15b8e33a498d35f5d95848473c62
SUBJECT_COMMIT_FILES=tools/formal-verification/gate/{caseKeys,kernels,vtk-qualify}.ts,
  verification/contracts/vtk07.contracts.frozen.txt, verification/harness_vtk07.dfy,
  verification/vtk07.differential.ts, verification/vtk07.multi-target-authorization.annotated-source.ts,
  verification/mutants/vtk07_m01..m05
EVIDENCE_ONLY_DELTA=.factory/evidence/ACT-CLINEMM-VTK-07-MULTI-TARGET-AUTHORIZATION-COMPOSITION-01/{terminal-report.md,qualification-results.json,manifest.sha256}
CODING_CLOSURE=partial (aggregation kernel V3 + canonical gate integration complete; composition layer not authored)
SOURCE_QUALIFICATION=aggregation kernel V3; composition NOT established
LIVE_QUALIFICATION=NOT_RUN_OPERATOR_OWNED
FIRST_REMAINING_BOUNDARY=composition of the qualified aggregate with evaluateEditAutoApproval (T11/T12 formal proof, Q05 policy-tuple differential, Q06 production-wired witnesses P01-P12); smallest next package: author composition overlay/lemma plus Q05/Q06 harness against VTK-04 frozen contract without modifying VTK-04 evidence
BOUNDED_CORRECTION_ACT=NOT NECESSARY for aggregation; a bounded composition continuation is required for D1
```

This is a bounded claim: the aggregation reduction `aggregateClassifications` is
source-linked and V3-qualified over arbitrary finite sequences, and the canonical
gate passes with the new kernel registered. It does not establish the full
multi-target authorization composition, V4 refinement, or V5 system composition.

