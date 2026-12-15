# ACT-CLINEMM-DEV-02B-03 — Final Report

```text
ACT_ID=ACT-CLINEMM-DEV-02B-03
DISPOSITION=D2_ORDINARY_PRODUCT_EXECUTABLE_VERIFICATION_PARTIAL

ENTRY_HEAD=22da1c602da30f7c355f2c45cfaeeb6933e5b9ac
ENTRY_TREE=be4e9af83d591a76ccc2eb49bdd828f9bd361c92

ACTUAL_PRODUCT_ENTRYPOINT=VscodeSessionHost.create -> prepareStartSessionInput
ACTUAL_MODEL_FACING_OPERATION=task_work_ledger{operation:request_verification}
SCRIPTED_MODEL_DRIVER_REACHABILITY=PASS

TARGET_COMMITTED_EXECUTABLE_OBLIGATIONS=2
TARGET_COMMITTED_IDS=repository-hygiene,extension-typecheck
TARGET_DISTINCT_REQUESTS=2
TARGET_GENUINE_BOUND_RECEIPTS=0
TARGET_VERIFIED_SETTLEMENTS=0
TARGET_SEMANTIC_ATTESTATIONS=0

CANONICAL_TYPECHECK_THROUGH_PRODUCT=NOT_ESTABLISHED
CANONICAL_EXTENSION_CHECK_TYPES_DIRECT=PASS
REPOSITORY_HYGIENE_DIRECT=PASS (9 pass / 0 fail)
MODEL_VISIBLE_RESULT_CONSERVATION=TRUTHFUL_UNAVAILABLE_NO_RECEIPT

F94_TRUSTED_PREDICATE_MEANING=NOT_ESTABLISHED
F95_ENGINEERING_SUBJECT_SCOPE=NOT_EXECUTED
F96_CANONICAL_EXECUTION=FAIL_THROUGH_PRODUCT / DIRECT_PASS
F97_FEATURE_POLICY=PARTIAL
F98_IMPLICIT_SELECTION_COMPATIBILITY=PASS
F99_WORKSPACE_ROOT_CONSERVATION=NOT_EXECUTED
F100_REGRESSION_ATTRIBUTION=PARTIAL
F101_QUALIFICATION_EVIDENCE=PASS

P01_UNAUTHORIZED_CAPABILITY=PASS
P02_ARBITRARY_COMMAND_SUCCESS=PARTIAL
P03_CROSS_OBLIGATION_BINDING=NOT_EXECUTED
P04_PREDICATE_FAILURE=NOT_EXECUTED
P05_UNAVAILABLE_PRODUCER=PASS
P06_PREMATURE_COMPLETION=PARTIAL
P07_RECOVERY=NOT_EXECUTED
P08_COMPLETE_SET_CONSERVATION=PASS

TASK_LEVEL_QUALIFICATION=NOT_SATISFIED
COMPLETION_EFFECT=none_established

SDK_DEFAULT=NO_NEW_MANDATORY_CAPABILITY
STABLE_PRODUCT_DEFAULT=false
DOGFOOD_PROFILE_BEHAVIOR=DOGFOOD_DEFAULT_ON_QUALIFIED
EXPLICIT_OPERATOR_SELECTION=CLINEMM_TWL_LOCAL_QUALIFICATION

BASELINE_FOCUSED_TESTS=DEV-02B-02 catalog suite 19/19 PASS
FINAL_FOCUSED_TESTS=DEV-02B-02 19/19 + DEV-02B-03 journey 7/7 PASS
FINAL_FOCUSED_FAILURES=0
NEW_FOCUSED_REGRESSIONS=0
CANONICAL_EXTENSION_CHECK_TYPES=PASS

PJV_GATES_TOTAL=11
PJV_GATES_PASS=3
PJV_GATES_FAIL=2
PJV_GATES_PARTIAL=3
PJV_GATES_NOT_EXECUTED=3

VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false
LIVE_INSTALLED_RUNTIME_QUALIFICATION=PENDING_OPERATOR

DEV02A_AGGREGATE_QUALIFICATION=PARTIAL_D3
DEV02A_RELEASE_DEBT_DISPOSITION=RETAINED
AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED
ROUND_C_ECONOMIC_IMPROVEMENT=NOT_MEASURED
```


## Causal findings (executed evidence)

1. **Ordinary plural commitment IS reachable and IS established (G02).** Driving the REAL
   `VscodeSessionHost.create` start-input seam with `CLINEMM_TWL_EXECUTABLE_QUALIFICATION=1` and
   `CLINEMM_TWL_LOCAL_QUALIFICATION=repository-hygiene,extension-typecheck` against the committed
   repository subject commits **exactly two** `executable_verification` items named
   `repository-hygiene` and `extension-typecheck`, and commits the host-owned requirement
   `executable_qualification_required`. Observed on the COMMITTED ledger, not a resolver proposal.

2. **Explicit opt-in is conserved (F98).** With the mandate in force and **no** selection, the
   composition delegates to the incumbent singular branch and imposes only `repository-hygiene`;
   `extension-typecheck` is never implicitly mandated.

3. **Complete-set conservation (P08) and malformed/unknown refusal (P01) hold.** A selected set the
   workspace cannot fully carry, and a selection naming a non-catalog identity, both abort the
   activation through `TWLProductExecutableObligationProvisioningError` before any durable ledger.

4. **FIRST CAUSAL BOUNDARY of the failing positive journey.** `request_verification` on a committed
   obligation reaches the real producer and is refused with `verdict=unavailable`,
   `cause=executable_evidence_unavailable:execution_substrate_failed`, `receiptId=""`. The refusal
   is produced at `local-working-copy-qualification.ts:773-775`, i.e. the incumbent
   `CommandJobManager` reported terminal class `spawn_failed` / `containment_failed`.

5. **Attribution is ENVIRONMENT, not an authority defect — established by discrimination.** The
   *same* authorized predicate and the *same* real producer, driven with a `CommandJobManager`
   constructed without the empty-sandbox roots, execute **real child processes** and PASS
   (DEV-02B-02 C01 genuine pass, C02 genuine type error, C05 subject mutation, C06 four-way
   matrix — 19/19). The product path instead supplies
   `experimentalSandboxWorkspaceRoots: await resolveActiveWorkspaceRootsForSandbox()`
   (`vscode-session-host.ts:408`), and that resolver returns `[]` in a test context
   (`sandbox-policy.ts:549-568`, HostProvider unresolvable) — the empty-window "nothing writable"
   contract. Supplying the incumbent host-provider adapter did not clear the failure.

6. **Fail-closed correctness held exactly as required.** No receipt was minted, no settlement was
   recorded, no semantic downgrade occurred, and the obligations remained outstanding. Therefore
   `FALSE_VERIFICATIONS_ACCEPTED=0` and `UNAUTHORIZED_SEMANTIC_DOWNGRADES=0` over the executed
   witness population.

## Executed corrections

- `apps/vscode/src/sdk/__tests__/task-work-ledger.dev02b03.ordinary-product-journey.test.ts` (new):
  the ordinary product journey witness. It drives the real host seam and stubs only
  `ClineCore.create`, `StateManager`, `getDistinctId` and the incumbent `@/hosts/host-provider`
  external-UI adapter. No authorization record, settled obligation or receipt is injected.
- Two iterations were corrected on real evidence: `request_verification` legitimately requires
  `expectedRevision` (protocol refusal observed, then repaired in the witness); and the settlement
  witnesses were made honest dual-branch discriminators (genuine receipt + settlement, OR truthful
  unavailable with `receiptId=""`), so no false verification can pass either branch.

## Counterevidence retained

- The W2.2 policy-weakening counterexample was **NOT** reproduced: the environment could not produce
  a genuine positive settlement through the product path, so the discriminator had no sound basis.
  The DEV-02B-02 limitation therefore stands unrepaired — only `apps/vscode/package.json` is
  oracle-pinned; compiler project configuration is subject-bound only, so a weakened `tsconfig.json`
  would not revoke an already-admitted predicate.

## Remaining limitations

- `TARGET_GENUINE_BOUND_RECEIPTS` / `TARGET_VERIFIED_SETTLEMENTS` are 0, not 2: the product-path
  execution substrate cannot spawn under this harness.
- G05, G06, G09 and P03/P04/P07 were not executed; the 29-suite incumbent roster was not
  re-executed (only the DEV-02B-02 catalogue suite and the new journey suite).
- Live installed-runtime qualification remains operator-only.

NEXT_RECOMMENDED_ACT: ACT-CLINEMM-DEV-02C-01 — qualify the product-path execution substrate
(sandbox-root resolution under a headless harness), then re-execute this ACT's positive journey and
the F94 policy-weakening discriminator unchanged.
