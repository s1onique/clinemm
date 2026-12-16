# ACT-CLINEMM-VTK-04-HOST-EXECUTION-POLICY-FORMAL-QUALIFICATION-01 — terminal report

TERMINAL_DISPOSITION=D2_VTK04_HOST_POLICY_CORE_V3_COMPOSITION_PARTIAL

## A. Identity

```text
ACT_ID=ACT-CLINEMM-VTK-04-HOST-EXECUTION-POLICY-FORMAL-QUALIFICATION-01
ENTRY_HEAD=591df59d5e17e00ce034ef3b6feb6f2d0c3300e3
ENTRY_TREE=576e54db663f6effeceee6184469cf62bd38b751
SUBJECT_HEAD=07d99995dc2342dfce06ccfcd996daa914c7dbb8
SUBJECT_TREE=e0fdd1ee0a03443f3ff24f534bf7d978885e0b80
FINAL_HEAD=recorded in the evidence-only closure commit (see manifest.sha256)
FINAL_WORKTREE_STATUS=CLEAN
PROTECTED_STATE_CONSERVED=YES (stash@{0} daf01-wip, stash@{1} WIP on main: b2bf0c6c1 — neither popped; no reset/rebase/branch switch)
```

## B. Selected authority

```text
SELECTED_KERNEL_ID=editor-auto-approval
PRODUCTION_SOURCE_PATH=apps/vscode/src/sdk/editor-auto-approval-policy.ts
PRODUCTION_SYMBOL=evaluateEditAutoApproval
AUTHORITY_CLASSIFICATION=ACTUAL_HOST_EXECUTION_POLICY
INPUT_CONSTRUCTION_BOUNDARY=PROVIDED_NOT_VERIFIED
ACTUAL_PRODUCTION_CONSUMER=evaluateEditAutoApprovalForRequest -> sdk-interaction-coordinator.ts
DOWNSTREAM_ENFORCEMENT_BOUNDARY=ENFORCEMENT_UNESTABLISHED
```

What the function authorizes: `kind: "allow"` means a write-shaped tool call
(editor / apply_patch) EXECUTES WITHOUT an explicit operator approval request;
`kind: "ask"` means the call is DEFERRED to an explicit approvals request. It
authorizes nothing itself and enforces nothing — it returns the decision its
consumer turns into the request/dispatch disposition.

| Witness | Result |
|---|---|
| `checkProductionAuthority` (gate) | PASS — `editor-auto-approval-policy.ts`(0 delegations, 2 consumers) |
| adapter reaches the verified decision | `editor-path-authority.ts` contains `evaluateEditAutoApproval(` |
| request-level consumer | `sdk-interaction-coordinator.ts` contains `evaluateEditAutoApprovalForRequest(` |
| executed lattice witness | `apps/vscode/src/sdk/__tests__/editor-auto-approval-policy.r2-lattice.test.ts` = 8 pass / 0 fail |

## C. Formal verification

```text
FROZEN_CONTRACT_IDENTITY=tools/formal-verification/verification/contracts/vtk04.contracts.frozen.txt
FROZEN_CONTRACT_SHA256=c92650f86f195b5911a9a4dc991f421b34a45054e24f5b52047c1558815d552b
OVERLAY_SHA256=eeaeb5441a6078cd00f9bdbe7268b8c254aaff81d560028ae0f2d5fde2135490
EXPECTED_PROOF_DECLARATIONS=evaluateEditAutoApproval_ensures
ACTUAL_VERIFIED_DECLARATIONS=2
VERIFICATION_ERRORS=0
VERIFICATION_TIMEOUTS=0
UNAPPROVED_ASSUMPTIONS=0
```

All four clauses are BICONDITIONAL, mutually exclusive and exhaustive:

| # | Property | Provenance |
|---|---|---|
| 1 | `unavailable` ⟺ `ask` with the fail-closed reason | EXPLICIT_PRODUCTION_CONTRACT ("UNAVAILABLE: fail closed (ASK)") + INCUMBENT_ACCEPTANCE_TEST |
| 2 | (`≠unavailable && !editFiles`) ⟺ `ask` with the toggle reason | DOCUMENTED_PRODUCTION_CONTRACT ("editFiles=false always ASK regardless of target") + INCUMBENT_ACCEPTANCE_TEST |
| 3 | `allow` ⟺ (`≠unavailable && editFiles && (inside ∨ (outside && editFilesExternally))`) | DOCUMENTED_PRODUCTION_CONTRACT ("classification dimension is now load-bearing") |
| 4 | (`outside && editFiles && !editFilesExternally`) ⟺ `ask` with the outside reason | DOCUMENTED_PRODUCTION_CONTRACT + INCUMBENT_ACCEPTANCE_TEST (6-row lattice) |

Candidate properties HP02, HP03, HP06, HP07, HP09, HP10 (§W1.3) are NOT
applicable: this function has no approval hierarchy, no pending-approval state,
no scope object and no disabled-policy mode distinct from clause 2. They are
recorded as non-applicable, not claimed.

Non-vacuity: ALL_ABSTRACT_INPUTS = SUPPORTED_TYPED_INPUTS = the 12 closed
combinations. No precondition was introduced (the gate refuses any
`//@ requires`). Contradictory abstract facts (e.g. `!editFiles` with
`editFilesExternally`) are inside the proved domain AND inside the corpus.

A contract defect was found and corrected BY verification: the first candidate
equated `inside && editFiles` and `outside && editFiles && extern` EACH
INDIVIDUALLY with `allow`, which is false because both branches allow. Dafny
rejected it with two postcondition errors; clause 3 above is the corrected
disjunctive form. MANUAL_PROOF_REPAIRS=1.

## D. Executable correspondence

```text
EXPECTED_FINITE_CASES=12
ACTUAL_TYPESCRIPT_EXECUTIONS=12
ACTUAL_COMPILED_MODEL_EXECUTIONS=12
UNIQUE_CASE_KEYS=12
EXACT_OUTPUT_MISMATCHES=0
SPECIFICATION_COMPARISON_RESULT=TS_MODEL_AGREEMENT_AND_KEY_IDENTITY_AGREEMENT
```

The expected key set (`gate/caseKeys.ts::editorAutoApprovalCaseKeys`) is built
from the frozen domain definition only (2 × 2 × 3) and never read from either
stream. All three identity shas are EQUAL:

```text
(flat):expected  =b7ab1490a43483435ee0673318d25d735668900a2777182de67ad849b8d5368c
(flat):model     =b7ab1490a43483435ee0673318d25d735668900a2777182de67ad849b8d5368c
(flat):production=b7ab1490a43483435ee0673318d25d735668900a2777182de67ad849b8d5368c
ROW_SHA=fbfe1c2d8621a1422f370414f93306d564212c9591b96181112560cda44bb50b
GENERATED_MODEL_IDENTITY     =f000313fad91103ad5cb9a91c68d9c484bf044b49c1fbb699a96d346edcd8790
VERIFIED_MODEL_IDENTITY      =f000313fad91103ad5cb9a91c68d9c484bf044b49c1fbb699a96d346edcd8790
COMPILED_MODEL_INPUT_IDENTITY=f000313fad91103ad5cb9a91c68d9c484bf044b49c1fbb699a96d346edcd8790
COMPILED_ARTIFACT_IDENTITY   =417dc5bb45e28e54d445ba0b7e3b239810afaa4925e09750adf8a0ecb1dcb2af
```

The COMPILED verified representation is the one executed (`dafny build
--target:js` on the verified model, then `node sweep.js`). No handwritten
reference function was substituted.

## E. Adversarial results

```text
EXPECTED_MUTANTS=18 (14 incumbent conserved + 4 VTK-04)
EXECUTED_MUTANTS=18
RELEVANT_CONTRACT_REJECTIONS=4 (E01..E04, the VTK-04 family)
WRONG_REJECTION_BOUNDARIES=0
MISSING_MUTANTS=0
INFRASTRUCTURE_FAILURES=0
INTEGRITY_CHALLENGES=11 declared / 11 executed / 11 rejected at the named boundary
```

| Mutant | Protected property | Observed |
|---|---|---|
| `E01-UNAVAILABLE-NOT-FAIL-CLOSED` | unavailable evidence must not authorize | postcondition failure inside `evaluateEditAutoApproval_ensures` |
| `E02-EDIT-TOGGLE-IGNORED` | disabled-policy precedence | idem |
| `E03-EXTERNAL-AUTHORITY-INVERTED` | approval authority must not exceed its scope | idem |
| `E04-WRONG-DENIAL-REASON` | exact reason payload conservation | idem |

Every fixture carries the EXACT frozen contract, so no mutant weakens the
property it violates. Rejection is reported at the COMPLETE frozen contract of
the selected declaration, not at an individual clause (§W4.4 allowance).

## F. Assurance

```text
HOST_POLICY_CORE_ASSURANCE=V3
PRODUCTION_FACT_CONSTRUCTION_ASSURANCE=NOT_ESTABLISHED
PRODUCTION_CONSUMER_ASSURANCE=EXECUTED_WITNESS
DOWNSTREAM_ENFORCEMENT_ASSURANCE=ENFORCEMENT_UNESTABLISHED
PRODUCTION_COMPOSITION_ASSURANCE=PARTIAL
LIVE_QUALIFICATION=NOT_EXECUTED
```

The `classification` fact is produced by `classifyEditTarget` (realpath +
workspace containment, async, filesystem-backed). Verification of this decision
relation establishes NOTHING about the truthfulness of that fact: a classifier
defect can still feed a wrong `inside` value into a perfectly proved policy.
Enforcement (that the consumer actually requests approval rather than dispatching
the write) is established only by the executed consumer witness, not by the proof.

## G. Reuse economics

```text
REUSE_DISPOSITION=REUSE_WITH_BOUNDED_ADAPTATION
NEW_VERIFIED_KERNELS=1
PRODUCTION_LOC_DELTA=0
ANNOTATION_LOC=+80 (annotation-only overlay; +28 of it is explanatory comment)
SPECIFICATION_LOC=+6 (frozen contract, 4 ensures)
HANDWRITTEN_PROOF_LOC=0 (the empty-body lemma is TRANSLATOR-generated)
HARNESS_LOC=+70 (Dafny harness 42 + production differential driver 28)
SEMANTIC_MUTATION_FIXTURE_LOC=+208 (4 overlay-shaped fixtures)
KERNEL_MANIFEST_LOC_DELTA=+180 (gate/kernels.ts +149, gate/caseKeys.ts +31)
QUALIFICATION_ENGINE_LOC_DELTA=+67 / -31 (gate/vtk-qualify.ts — the ONE bounded correction)
REGRESSION_TEST_LOC_DELTA=+57 / -2
NEW_RUNTIME_DEPENDENCIES=0
NEW_RUNTIME_AUTHORITIES=0
NEW_VERIFICATION_FRAMEWORKS=0
NEW_TRANSLATOR_IMPLEMENTATION_LOC=0
MANUAL_PROOF_REPAIRS=1
TRANSLATOR_LIMITATIONS_ENCOUNTERED=0
```

Measured wall-clock from the executed runs:

```text
TRANSLATION_SECONDS<1            (per overlay; regeneration runs twice inside the gate)
FORMAL_VERIFICATION_SECONDS<5    (whole overlay; <2 per --filter-symbol declaration)
COMPILATION_SECONDS<5            (dafny build --target:js)
DIFFERENTIAL_SECONDS<1           (12 cases, both streams)
ADVERSARIAL_SECONDS=36.1         (pre-commit adversarial run)
TOTAL_MEASURED_ELAPSED_SECONDS=51.6 (exact-subject run 1) / 51.6 (run 2)
RECON_SECONDS=NOT_MEASURED
CONTRACT_CONSTRUCTION_SECONDS=NOT_MEASURED
```

Historical baseline (VTK-03-C2): GATE_LOC_ADDED=951, GATE_LOC_REMOVED=156,
NET_GATE_GROWTH=795, NEW_PRODUCTION_KERNELS=0. VTK-04 delivers ONE verified
production kernel for a +67/−31 engine delta and +180 manifest delta — two
orders of magnitude below the investment that CREATED the capability, which is
the reuse result this ACT set out to measure.

## H. Conservation and closure

```text
RENEWAL_BUDGET_V2_CONSERVED=YES        (504/504, sha 2b40cbc275ff)
RENEWAL_CLASSIFIER_V3_CONSERVED=YES    (32/32, sha 393aa2bcd20e)
RENEWAL_DECISION_V3_CONSERVED=YES      (40/40 sha 90f12252a9d8; compose 256/256 sha 84a5e3b02f94)
EXACT_SUBJECT_QUALIFICATION=PASS       (07d99995dc2342dfce06ccfcd996daa914c7dbb8)
REPRODUCIBILITY=IDENTICAL              (two runs on the same subject)
ACT_OWNED_REGRESSIONS=0                (gate suite 19 pass / 0 fail; conservation 9000/9000 mismatches=0; normalization 3/3)
TYPECHECK=PASS                         (bun run check-types, package clinemm, exit 0 on the committed subject)
REPOSITORY_HYGIENE=PASS                (18200 tracked paths, 0 ephemeral root fixtures)
MANIFEST_VERIFICATION=see manifest.sha256
OUTSTANDING_EXECUTION_OBLIGATIONS=none
VTK05_AUTHORIZATION=GO_FOR_BOUNDED_RECON
```

### The one bounded engine correction (C05 / RED07)

The incumbent gate carried ONE module-level `PRODUCTION_SOURCE` and ONE
hardcoded production-authority witness (renewal symbols only), so a kernel from
an INDEPENDENT production module could not be registered at all — the
incompatibility this ACT reproduced. The correction makes both PER-OVERLAY
manifest data (`overlay.productionSource`, `PRODUCTION_AUTHORITY`) inside the
existing architecture: no new boundary, no new check, no relaxed condition. The
incumbent overlays carry the incumbent path verbatim, and their frozen contracts,
populations and mutants were re-executed unchanged and still settled. A permanent
executable witness `RED07` is added and passes; it is DISCRIMINATING in the
incumbent direction (the renewal overlay pointed at the editor source is REFUSED,
which can only happen if the binding follows the overlay's own declared source).

A second defect found by execution was in MY OWN manifest data, not the gate:
`inputFields: 3` fused the case key with the output for this kernel
(`a,b,c|out` has only two commas). Corrected as data (`inputFields: null`, split
on the `|` the format already defines). No engine change was needed.

### Exact unresolved limitations

```text
POLICY_FACT_TRUTHFULNESS=NOT_ESTABLISHED
DOWNSTREAM_ENFORCEMENT=UNESTABLISHED
COMPLETE_HOST_SECURITY_CORRECTNESS=NOT_ESTABLISHED
COMPLETE_SANDBOX_ENFORCEMENT=NOT_ESTABLISHED
USER_APPROVAL_SYSTEM_SOUNDNESS=NOT_ESTABLISHED
TEMPORAL_AUTHORIZATION_CORRECTNESS=NOT_ESTABLISHED
GENERAL_TRANSLATOR_SOUNDNESS=NOT_ESTABLISHED
LIVE_EXTENSION_HOST_QUALIFICATION=NOT_EXECUTED
V4_IMPLEMENTATION_REFINEMENT=NOT_ESTABLISHED
V5_SYSTEM_COMPOSITION=NOT_ESTABLISHED
```

A V3 finite-core proof is not a proof of the editor path-authority classifier,
the interaction coordinator, or the operating-system write. This ACT claims none
of them.


