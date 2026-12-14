# ACT-CLINEMM-DEV-02B-01 — Ordinary Product Reachability of Independent Executable Engineering Verification

## Required final report

```text
ACT_ID=ACT-CLINEMM-DEV-02B-01
DISPOSITION=D3_HALT_TRUSTED_PRODUCT_CAPABILITY_POPULATION_INSUFFICIENT

ENTRY_HEAD=38acd8c46bd3133200ecd13f494fb1803b386185
ENTRY_TREE=4fd2627ef61e3a6c6e34beaa117009580ff1e5a0
SOURCE_TEST_COMMIT=b6d944c7bf22db59efcefb38287c0d5c2adc195b
SOURCE_TEST_TREE=b72539e8ea4e22d5faa815cd94e268b7b4242b20
FINAL_HEAD=see the delivery commit whose tree contains this file
FINAL_TREE=see the delivery commit
DELIVERY_COMMITS=2 (source/test/evidence commit b6d944c7; this report-identity commit)
SUBJECT_VERIFIED_BY_REPOSITORY_HYGIENE_CHECK=the committed working copy at the delivery HEAD (clean worktree), authorized check EXIT=0, 9 pass / 0 fail

COMPILED_KERNEL_SHA256=3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c (NEWLY MEASURED)
BUILD_INPUT_DIGEST=sha256:559be53c5923daaa7450c803ae08436eb8386085ee103aec554ffc93b922d76c (NEWLY MEASURED)

ORDINARY_PRODUCT_CALLER_REACHABILITY=PARTIAL
ENTRY_PRODUCT_REACHABILITY_FINDING=ENTRY_AUTHORIZED_PREDICATE_UNAVAILABLE
ACTUAL_PRODUCT_ENTRYPOINT=apps/vscode/src/sdk/vscode-session-host.ts:595-660 (VscodeSessionHost.create) -> resolveProductExecutableObligationActivation -> attachTaskWorkLedgerForStartedSession
ACTUAL_MODEL_FACING_OPERATION=task_work_ledger / request_verification (ledger-tool.ts:35,496)
AVAILABLE_TRUSTED_CAPABILITIES=1: repository-hygiene (TWL_LOCAL_QUALIFICATION_CATALOG length 1)
PRODUCT_INTEGRATION_CORRECTIONS=0 (none made; see W6)

INDEPENDENT_EXECUTABLE_OBLIGATIONS=0
DISTINCT_VERIFICATION_REQUESTS=0
GENUINE_BOUND_RECEIPTS=0
ELM_VERIFIED_EXECUTABLE_SETTLEMENTS=0
SEMANTIC_ATTESTATIONS=0

UNAUTHORIZED_PREDICATE_SELECTIONS_ACCEPTED=NOT_MEASURED
ARBITRARY_COMMAND_SUCCESS_SETTLEMENTS=NOT_MEASURED
CROSS_OBLIGATION_SUBSTITUTIONS_ACCEPTED=NOT_MEASURED
FALSE_VERIFICATIONS_ACCEPTED=NOT_MEASURED
UNAUTHORIZED_SEMANTIC_DOWNGRADES=NOT_MEASURED
PREMATURE_COMPLETION_AUTHORIZATIONS=NOT_MEASURED

MODEL_VISIBLE_RESULT_CONSERVATION=CONTRACT_PRESENT_RESULT_NOT_PRODUCED
TASK_QUALIFICATION_COMPOSITION=CONSERVED
COMPLETION_EFFECT=NOT_EXERCISED

SDK_DEFAULT=no obligation imposed
PRODUCT_DEFAULT=no obligation imposed without an explicit mandate or dogfood profile default
DOGFOOD_PROFILE_BEHAVIOR=provisions the single catalog obligation with no environment variable set

BASELINE_FOCUSED_TESTS=256 (29 suites)
FINAL_FOCUSED_TESTS=256 (29 suites)
FINAL_FOCUSED_FAILURES=0
NEW_FOCUSED_REGRESSIONS=0
CANONICAL_EXTENSION_CHECK_TYPES=PASS (EXIT 0, 0 'error TS')

OPA_GATES_TOTAL=10
OPA_GATES_PASS=3
OPA_GATES_FAIL=1
OPA_GATES_PARTIAL=3
OPA_GATES_NOT_EXECUTED=3

HOST_VERIFIED_EXECUTABLE_OBLIGATIONS=0
LEDGER_OBLIGATIONS_OUTSTANDING=settled at closure
BACKGROUND_RESULTS_OUTSTANDING=0

PATCH_HYGIENE=PASS (git diff --check clean; evidence-only delta)
PROTECTED_STASHES_CONSERVED=TRUE (stash@{0} daf01-wip, stash@{1} durable-job-observation-01-correction-02)
WORKTREE_STATUS=CLEAN at delivery

DEV02A_AGGREGATE_QUALIFICATION=PARTIAL_D3
DEV02A_RELEASE_DEBT_DISPOSITION=RETAINED_UNCHANGED (F82, F85, historical attribution, F76/F77/F80, SDK typecheck debt, orphan-lock recovery, power-loss durability)

SCRIPTED_MODEL_DRIVER_REACHABILITY=NOT_EXECUTED
AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED
ROUND_C_ECONOMIC_IMPROVEMENT=NOT_MEASURED

VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false
LIVE_INSTALLED_RUNTIME_QUALIFICATION=PENDING_OPERATOR

REMAINING_LIMITATIONS=no second trusted executable predicate exists; plural ingress unconnected to any product caller; negative controls and the two-obligation journey unexecuted
NEXT_RECOMMENDED_ACT=trusted predicate-catalog expansion (a separately authorized ACT adding a second host-declared executable check), then ordinary-product multi-obligation adoption
```

## Causal findings

1. **The blocker is capability population, not plumbing.** The singular executable-obligation ingress IS ordinary-product-reachable: `VscodeSessionHost.create()` composes `resolveProductExecutableObligationActivation` and passes the spec to the authoritative attach boundary, and the model is given `request_verification`. What does not exist is a second trusted executable predicate.

2. **The measured capability population is exactly one.** An executed in-package probe returned `CATALOG_SIZE=1`, `CATALOG_IDS=["repository-hygiene"]`, `APPLICABLE_ENTRY=repository-hygiene`; with the mandate on, exactly one spec is produced; with it off, `requirement_not_explicit` and no spec.

3. **The plural ingress is a qualified internal capability with no product route.** `executableObligations` (`session-host.ts:4032`) is exercised by the 29-suite roster but has ZERO production callers across `apps/`, `sdk/` and `packages/`.

4. **Two obligations from one catalog entry are not independent.** The catalog `checkId` *is* the obligation identity, and the predicate, oracle and subject are fixed per entry. Duplicating the entry would bind the same predicate, the same oracle and the same subject — not independent multi-obligation adoption.

5. **The EQI-03 predicate is not an ordinary product capability.** `eqi03.fixed-regression-suite.v1` is gated behind the explicitly dedicated experimental profile (`session-host.ts:4775-4786`) and is a task-level qualification predicate.

6. **No authority was manufactured.** Connecting the plural ingress to a product caller would not create a second trusted predicate, and creating one is an unauthorized predicate-catalog expansion. The exact missing authority is retained as the blocker for the successor ACT.

## Gate detail

| Gate | Disposition | Basis |
| --- | --- | --- |
| OPA-G01 Entry and compatible baseline | PASS | HEAD/TREE match expected; worktree clean; stashes conserved; kernel rebuilt with newly measured digests; 29/256/0; check-types EXIT 0 |
| OPA-G02 Ordinary product reachability | PARTIAL | singular ingress reachable at the real caller; plural ingress has zero production callers |
| OPA-G03 Trusted capability selection | PARTIAL | selection executes and fails closed, but the population is one predicate |
| OPA-G04 Model-visible verification contract | PARTIAL | operation present and documented; no authoritative executable result produced |
| OPA-G05 Multiple independent executable obligations | FAIL | one executable predicate; two independent propositions not authorizable |
| OPA-G06 Genuine production execution and settlement | PARTIAL | producer/settlement machinery exists and is exercised by the roster; no ordinary-product settlement performed |
| OPA-G07 Negative authority and failure controls | NOT_EXECUTED | P01–P07 defined against the non-existent two-obligation journey |
| OPA-G08 Legitimate completion composition | NOT_EXECUTED | no ordinary product completion decision |
| OPA-G09 Regression and typecheck | PASS | 29 suites / 256 tests / 0 failures; check-types EXIT 0 |
| OPA-G10 Evidence and finalization | PASS | evidence retained; patch hygiene verified; stashes and operator work conserved |

## Evidence artifacts

- `evidence.json` — machine-readable evidence for every executed measurement, gate disposition and causal finding.
- Execution logs: `/tmp/dev02b-kernel-build2.log`, `/tmp/dev02b-baseline.log`, `/tmp/dev02b-checktypes.log`.
