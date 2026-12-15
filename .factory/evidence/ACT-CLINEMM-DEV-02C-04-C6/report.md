# ACT-CLINEMM-DEV-02C-04-C6 — Qualification Invocation Reconciliation and Final Clean-Subject Closure

```text
ACT_ID=ACT-CLINEMM-DEV-02C-04-C6
DISPOSITION=D2_DEV02_PRODUCT_SOURCE_CLOSURE_PARTIAL

ENTRY_HEAD=6b4aa5e556fff9e0beef00903caed3ff939e85ed
ENTRY_TREE=631ba5a3c90eb009d30b1e1eb813930dc786f9de
SOURCE_TEST_COMMIT=f5061fb4e8cdda5a1fba1b72ff10edf4c9f299a2
SOURCE_TEST_TREE=10cda2f14f7a348023fc080cfd1cc0fd51c8dd51
FINAL_HEAD=reported in the ACT report (a commit cannot embed its own identity)
FINAL_TREE=reported in the ACT report

F147_CAUSAL_CLASSIFICATION=FIXTURE_OMITTED_INCUMBENT_QUALIFICATION_SEQUENCE
PRODUCTION_CORRECTIONS=2 (F129 provenance anchor; F151 driver ownership context) — none required for F147

TARGET_SESSION_ID=dev02c04c5-target-session
AUTHORIZED_PREDICATE_DEFINITION_DIGEST=sha256:79e53c5186af0174e04efea383483a275ca0f2053cb190180dcd44f7ddb24520
P04_COMMAND_JOB_ID=cmd_mxowls5m4aewv6pz
P04_COMPILER_DIAGNOSTIC=src/main.tsx(13,14): error TS2322: Type 'number' is not assignable to type 'string'.
P04_RECEIPT_ID=executable-evidence:cmd_mxowls5m4aewv6pz
P04_MODEL_VISIBLE_VERDICT=unverified (cause=fail)

PREMATURE_COMPLETION_KERNEL_EFFECT=not_persisted
PREMATURE_COMPLETION_CAUSAL_REASON=hold_parent_completion; remaining mandatory work named root and extension-typecheck while repository-hygiene was already verified

P07_FRESH_RECEIPT_ID=executable-evidence:cmd_mxowngostlgn4j6v
P07_CURRENT_EVIDENCE_APPLICABILITY=applicable (currentEvidenceApplicabilityLapse() === null for both obligations)

TARGET_VERIFIED_SETTLEMENTS=2
TARGET_CURRENTLY_APPLICABLE_SETTLEMENTS=2

TASK_QUALIFICATION_CONTRACT_WORKSPACE=the fixture's disposable committed subject (reproduced the provider HEAD/TREE)
TASK_QUALIFICATION_EVIDENCE_ID=qualification invocation cmd_mxowocl8zwxs64lv (producer clinemm.task-work-ledger.local-working-copy.v1)
TASK_QUALIFICATION_CONSUMPTION_OUTCOME=pass
TASK_LEVEL_QUALIFICATION=SATISFIED
SEMANTIC_ROOT_SETTLEMENT=attested
MANDATORY_OUTSTANDING=0
COMPLETION_EFFECT=authorize_parent_completion

A01_A07=7/7_RECONCILED
P03_P04_P06_P07=4/4_RECONCILED

F129=PASS
F136=PASS
F137=CONSERVED
F148=PASS
F149=PASS
F150=PASS
F151=PASS
F152=CORRECTED

FINAL_REGRESSION_SUBJECT_CLEAN=true
DEV02C01_FINAL_POPULATION=3/4
CORE_FINAL_REGRESSION_FILES=10/10 executed
CORE_FINAL_REGRESSION_TESTS=49/50
CORE_FINAL_REGRESSION_FAILURES=1
UNRESOLVED_MANDATORY_FAILURES=1
NEW_SOURCE_REGRESSIONS=0

CANONICAL_EXTENSION_CHECK_TYPES=PASS
PERMANENT_CANONICAL_ORACLE_CONTROLS=5/5
GENERATED_KERNEL_PROVENANCE_ADMISSION=PASS

PSC_GATES_TOTAL=6
PSC_GATES_PASS=5
PSC_GATES_FAIL=1
PSC_GATES_PARTIAL=0
PSC_GATES_NOT_EXECUTED=0

EVIDENCE_COMMITTED=true
GATE_ACCOUNTING_VALIDATION=PASS
EVIDENCE_REFERENCE_VALIDATION=PASS
FIXTURE_CLEANUP=PASS
PATCH_HYGIENE=PASS
PROTECTED_STASHES_CONSERVED=true
WORKTREE_STATUS=see the ACT report

DEV02_SOURCE_DEVELOPMENT_FREEZE_ELIGIBLE=NO (mandatory residual outstanding)
DEV02A_AGGREGATE_QUALIFICATION=PARTIAL_D3

SANDBOX_ENABLED_POSITIVE_QUALIFICATION=PENDING_OPERATOR
LIVE_INSTALLED_RUNTIME_QUALIFICATION=PENDING_OPERATOR
AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED
ROUND_C_ECONOMIC_IMPROVEMENT=NOT_MEASURED

VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false
```

## What this ACT established

1. **The C5 witness was completed, not replaced.** The predecessor invoked
   `coordinator.evaluateCompletion()` directly and therefore never declared,
   bound, produced or consumed the task-level qualification, and never settled
   the semantic root. The incumbent sequence is
   `taskWorkLedgerCompletionGate(sessionId)` → `attest_completion(root)` →
   `evaluateCompletion()`. Once that sequence was actually invoked on the
   fixture's disposable subject **it succeeded**: requirement
   `executable_qualification_required`, qualification authority `pass`,
   semantic root `attested`, `mandatoryOutstanding = []`, committed effect
   `authorize_parent_completion`. The correct classification is therefore
   `FIXTURE_OMITTED_INCUMBENT_QUALIFICATION_SEQUENCE`, and **no production change
   was needed or made** — the hypothesis that disposable workspace-root
   resolution was defective was not required to explain anything.

2. **The premature-completion control asserts real causality.** With
   `repository-hygiene` already settled, both the kernel projection and the
   runtime gate named exactly `root` and `extension-typecheck` as the
   outstanding mandatory work, so the hold is attributable to the typecheck
   obligation rather than merely "not the authorize effect".

3. **The P04 diagnostic is job-bound.** The failed receipt's own job
   (`cmd_mxowls5m4aewv6pz`) was resolved through the incumbent command-status
   carrier and observed to terminate `exited` with exit code 2 and exactly one
   intended `TS2322` diagnostic. The verdict stayed `unverified`, no verified
   settlement was produced, and the trusted policy bytes were unchanged.

4. **Applicability is explicit.** After the repair commit the kernel marked
   `extension-typecheck = applicable` and
   `repository-hygiene = not_applicable:subject_advanced`. The stale settlement
   was therefore re-earned by a **fresh** execution (new receipt) rather than
   reused, and only then did the typed lapse authority return `null`.

5. **Two bounded tooling requirements were closed with production corrections,
   each backed by a discriminating witness** (F129 symlinked provenance
   invocation; F151 CWD-independent, realpath-normalized, fail-closed subject
   protection). F152 documentation honesty was corrected: symbolic reuse is no
   longer described as read-only enforcement, and mutated artifacts are
   disposable copies.

## Causal findings worth keeping

1. **Reuse is not enforcement.** A symbolic link into the operator's dependency
   tree is a reuse mechanism; nothing prevents a write through it. The fixture
   now says exactly that instead of claiming read-only semantics.
2. **`status()` is a discriminated result, not a snapshot.** Reading
   `{ ok, snapshot }` as a snapshot silently produced `state: undefined`; an
   unknown job is `{ ok: false, code }` and must never be read as a terminal
   observation.
3. **A committed repair advances the subject.** The earlier settlement stops
   being current the moment the repair commit lands; a green historical receipt
   is not current authority.
4. **The completion gate is the qualification seam.** Skipping it does not
   produce a hold — it produces a witness that can never pass.

## Retained residual (why D2, not D1)

`DEV02C01_FINAL_POPULATION` measured **3/4**. In
`task-work-ledger.dev02c01.ordinary-product-verification.test.ts` the
`extension-typecheck` obligation returns `verdict=unverified, cause=fail` with a
real executed-check receipt when the producer evaluates it **from inside the
fixture process**. Each of the following discriminators removed a candidate
cause:

- the same committed subject passes `bun run check-types` (exit 0);
- the authorized predicate harness passes standalone (2/2; 3.51 s warm, 80.85 s
  cold);
- it also passes under the fixture's **exact** environment (isolated `HOME`,
  `CLINE_DIR`, the same `CLINEMM_*` selection);
- it also passes with an inherited vitest worker identity
  (`VITEST_WORKER_ID=1`, `VITEST_POOL_ID=1`);
- the harness oracle is self-contained, so its expectation cannot vary with the
  repository subject.

No surviving discriminator explains the in-process failure, so **no causal
classification was invented**, and no production change was made to root
resolution, predicate staging or the producer evaluation root. That is the
precise residual this ACT hands forward.

## Process guarantees

`VSIX_PACKAGED=false`, `EXTENSION_INSTALLED=false`, `GUI_LAUNCHED=false`. No
history rewrite, reset or rebase. Both protected stashes conserved. Final
qualification ran on a **clean committed subject**, with scratch logs written
outside the repository. The evidence is committed separately from the already
qualified source/test commit.
