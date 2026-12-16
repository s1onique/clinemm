# ACT-CLINEMM-VTK-03-C2-MINIMAL-QUALIFICATION-CLOSURE — terminal report

TERMINAL_DISPOSITION=VTK_CORE_V3_AUTHORIZED_COMPOSITION_PARTIAL

ENTRY_HEAD=c924fea3392637d57be882decf21297649077bf8
SUBJECT_HEAD=0c65266c139a81b1f58655fbbbc4f938fecbacfd
SUBJECT_TREE=e34c5638a973a0326973f655a691774f03ce81f8
FINAL_HEAD=recorded in the evidence-only closure commit (see manifest.sha256)

## W0 — permanent RED witnesses

REGRESSION_REDS_REPRODUCED=RED01,RED02,RED03,RED04,RED05,RED06
REGRESSION_GREENS_PASSED=15 pass / 0 fail / 33 expect()
Suite: `tools/formal-verification/gate/vtk-qualify.test.ts`
The suite imports the **real shared validators** (`vtk-qualify.ts` now guarded by
`if (import.meta.main)`); there are no test-only copies of any acceptance condition.

## W1 — minimal qualification correction

NUMERIC_DOMAIN_CHALLENGE=PASS (discriminating)
`classifyDomainGuard(ToolResponse)` returns
`DRIVER_EXECUTION_FAILED | INVALID_FIXTURE_ACCEPTED | INVALID_FIXTURE_REJECTED`,
checked against the **intended fixture identity**
(`REJECTED (...)` lines vs `DOMAIN_EXPECTED_REJECTIONS`), not merely a count.
Only `INVALID_FIXTURE_REJECTED` authorizes adversarial success. A pass-through
certifier now yields `SEMANTIC_DOMAIN/INVALID_FIXTURE_ACCEPTED` instead of the
former self-consistent `SEMANTIC_DOMAIN` throw. Base mode observes
`[9.domain] 7 intended out-of-domain fixtures rejected by the executed guard`.

DECLARATION_CLOSURE_BINDING=PASS (AST, not token multiset)
`gate/declarations.ts` parses the selected declarations with the incumbent
TypeScript compiler API and canonicalises them through `createPrinter`
(`removeComments: true`), enforcing
`EXPECTED_DECLARATION_IDS == ACTUAL_DECLARATION_IDS`,
`MISSING=0`, `DUPLICATE=0`, `PARSE_DIAGNOSTICS=0`, kind equality and canonical
equality. Member names+types, optionality, literal values, union alternatives,
modifiers and declaration kind are preserved; unrelated tokens are not sorted.
RED02 (type swap), RED03 (optionality) and RED04 (omission) are all rejected.

CAMPAIGN_COMPLETENESS=PASS
`assertCampaignSettled(campaign, expectedIds)` — `expectedIds` is **mandatory**;
an empty expected population is refused.
`SEMANTIC_EXPECTED=14`, `SEMANTIC_EXPECTED_REJECTIONS=13`,
`SEMANTIC_EXPECTED_ACCEPTANCES=1`, `INTEGRITY_EXPECTED=11`,
`NORMALIZATION_EXPECTED=3` — all exactly enforced. Executed set must equal
declared set with no duplicates, no undeclared and no unexecuted entries.
`CHALLENGE MISSING_MANDATORY_MUTANT -> CAMPAIGN_COMPLETENESS` is discriminant.

FINITE_DOMAIN_COMPLETENESS=PASS
`gate/caseKeys.ts` builds the expected key sets **independently** of both
execution streams; the shared `assertExactCasePopulation` enforces
`EXPECTED_KEYS == TS_KEYS == DAFNY_KEYS`, `DUPLICATE_KEYS=0`,
`OUTPUT_MISMATCHES=0`. Frozen populations: 504 / 32 / 40 / 256.
Observed: budget 504/504 (sha 2b40cbc275ff), classifier 32/32 (393aa2bcd20e),
decision 40/40 (90f12252a9d8), composition 256/256 (84a5e3b02f94).
RED05 substitutes one identity **identically in both streams** (row counts and
output agreement preserved) and is still rejected.

RELEVANT_PROOF_FAILURE_BINDING=PASS
Each of the 13 semantic mutants fails with
`Error: a postcondition could not be proved on this return path` **inside the
expected declaration** (`renewalBudget_ensures`, `classifyRenewalProgressCore_ensures`
or `decideRenewalCore_ensures`); an arbitrary proof failure does not qualify.
The v1 control `B-CTRL-OVERALLOC-V1` remains `EXPECTED_ACCEPTANCE_OBSERVED`
(1 verified, 0 errors) bound to the exact historical v1 contract.

MODEL_ARTIFACT_IDENTITY=PASS
Mutated-model translation requires successful process execution and a **fresh**
artifact (`rmSync` then translator exit 0 with output). The compiled-input sha
must equal the verified-model sha (`MODEL_IDENTITY`); the compiled artifact sha
is captured. Generated → verified → compiled identities:
`vtk02.renewal-budget=3f1a9271ed8f7a9c`, `vtk03.renewal-decision-core=dddc5ac0f7b4bd75`.
The duplicate `dafny build` introduced during C1 was removed.

FAILED_RECEIPT_CONTROL=PASS (executed end-to-end through `qualify.sh --adversarial`)
An expected-rejection mutant was made correct, so the mandatory challenge could
not observe its rejection. Observed: `GATE_EXIT=1` (nonzero) and
`grep -c 'FINAL_COMPOSED_QUALIFICATION PASS' = 0`. A failed qualification
therefore cannot emit a successful current-run composed receipt. The mutation was
restored; `git diff HEAD` on the mutant is empty.

## W2 — production composition boundary

PRODUCTION_NORMALIZATION_DOMAIN=CONSERVED_3_OF_3
`[11b.normalization] NORMALIZATION_CAMPAIGN mutants=3 rejected=3 not_rejected=0`;
`[11.conservation] cases=9000 classifications=9000 mismatches=0` (existing
9,000-case population conserved).

Accessor witness (executed):

| Probe | Frozen oracle | Production wrapper |
|---|---|---|
| `classifyRenewalProgress` | `"owned_wait"` | THREW `unexpected read` |
| `decideTwlRenewal` | `ordinary_renewal/owned_wait_preserved` | THREW `unexpected read` |

The production wrapper reads `receiptCredits` eagerly (`Number.isFinite(...)`)
while the oracle short-circuits on `ownedWait`. This is a real
**evaluation-order difference for accessor-bearing input**.

PRODUCTION_CONSUMER_QUALIFICATION=PARTIAL_ACCESSOR_BEARING_NOT_REACHABLE
The single production construction site
`apps/vscode/src/sdk/task-work-ledger/coordinator.ts:1119`
(`decideRenewalFor`) builds an **ordinary inert object literal**
(`receiptCredits: scope.reduce(...)`). Accessor-bearing input is therefore not
reachable from the supported production caller; the difference is classified
`EVALUATION_ORDER_DIFFERENCE_OBSERVED_NOT_PRODUCTION_REACHABLE`, not a
consequential production defect.
Executed consumer witness:
`apps/vscode/src/sdk/__tests__/task-work-ledger.allocation-execution-coupling01.test.ts`
= 4 pass / 0 fail / 53 expect().

No production repair was performed (production algorithm delta = 0).

## W3 — exact-subject qualification

RUN1_EXIT=0  (`qualify.sh --adversarial`, QUALIFICATION_VERDICT=PASS, 51 PASS lines)
RUN2_EXIT=0  (`qualify.sh --adversarial`, QUALIFICATION_VERDICT=PASS, 51 PASS lines)
REPRODUCIBILITY=IDENTICAL
Both runs executed against the committed subject
`0c65266c139a81b1f58655fbbbc4f938fecbacfd`. Source/declaration identities,
regeneration shas, differential shas, conservation counts, normalization counts
and final dispositions are identical across the two runs.

## Deltas

PRODUCTION_ALGORITHM_DELTA=0
FROZEN_CONTRACT_DELTA=0
NEW_RUNTIME_AUTHORITIES=0
NEW_PRODUCTION_KERNELS=0
NEW_VERIFICATION_FRAMEWORKS=0
GATE_LOC_DELTA=+951 / -156, entirely inside `tools/formal-verification/gate/`
(`git diff --name-only ENTRY..SUBJECT` shows no path outside that directory).

## Gates

TYPECHECK=PASS (`bun run check-types`, package `clinemm`, exit 0 — the actual
extension package, not the predecessor's example-package misattribution)
REPOSITORY_HYGIENE=PASS (clean tree at the subject; only the untracked evidence
directory remained during the run)
MANIFEST_VERIFICATION=see `manifest.sha256`
PROTECTED_STATE_CONSERVED=YES (2 protected stashes preserved: `daf01-wip`,
`WIP on main: b2bf0c6c1`)

## Assurance

RENEWAL_BUDGET_ASSURANCE_LEVEL=V2
CLASSIFICATION_CORE_ASSURANCE_LEVEL=V3
RENEWAL_DECISION_CORE_ASSURANCE_LEVEL=V3

V3 is authorized for `classifyRenewalProgressCore` and `decideRenewalCore`:
production declaration identity, complete type-domain identity, complete frozen
contract verification, positive verification coverage, no unapproved assumptions,
exhaustive finite executable correspondence, semantic mutation discrimination,
verified/compiled model identity and correct receipt authorization all hold.

## Exact unresolved limitations

```text
GENERAL_TRANSLATOR_SOUNDNESS=NOT_ESTABLISHED
UNRESTRICTED_JS_NUMERIC_EQUIVALENCE=NOT_ESTABLISHED
UNRESTRICTED_JS_EVALUATION_EQUIVALENCE=NOT_ESTABLISHED
LIVE_QUALIFICATION=NOT_EXECUTED
V4_IMPLEMENTATION_REFINEMENT=NOT_ESTABLISHED
V5_SYSTEM_COMPOSITION=NOT_ESTABLISHED
```

A V3 finite-core proof is not a formal proof of the complete coordinator or
scheduler. The accessor-bearing evaluation-order difference is retained as an
explicit limitation of the wider JavaScript composition, not of the finite cores.

OUTSTANDING_OBLIGATIONS=none for VTK-03 closure; the accessor-bearing wrapper
domain remains an explicitly partial composition limitation and is **not**
authorized for repair by C2.

VTK04_AUTHORIZATION=GO_FOR_BOUNDED_RECON
VTK03=CLOSED
VTK03_C1=SUPERSEDED_BY_C2_QUALIFICATION
VTK03_C2=CLOSED
Preferred VTK-04 target: `HOST_EXECUTION_POLICY_PRECEDENCE`.
