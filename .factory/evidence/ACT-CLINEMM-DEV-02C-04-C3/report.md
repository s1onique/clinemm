# ACT-CLINEMM-DEV-02C-04-C3 — Final Adversarial Authority Qualification

```text
ACT_ID=ACT-CLINEMM-DEV-02C-04-C3
DISPOSITION=D2_DEV02_PRODUCT_SOURCE_CLOSURE_PARTIAL

ENTRY_HEAD=e66f4cf5a963223ec45ccdcef16dda2031473017
ENTRY_TREE=3bfcdb632570fbef5b349bcfa444792cb71038fa
SOURCE_TEST_COMMIT=83a6b99809cea38bd5b1f9b2e8f598d62204b9a7
QUALIFICATION_SUBJECT_HEAD=2c53356fc96f818d0270378ca32aba861acd96fd
QUALIFICATION_SUBJECT_TREE=3ec69808cb8c82fbc7ab0ce5fd538eb78901f132
CORRECTED_DRIVER_COMMIT=a52dc40c591fe70cfa4366e192aed5f21945e82a
CORRECTED_DRIVER_TREE=f253376bf707d34d34ced141b7ef4f515623814e
FINAL_HEAD=not embedded (a commit cannot contain its own identity)

COMPILED_KERNEL_SHA256=NOT_REMEASURED (reused predecessor-provisioned subject artifacts)
BUILD_INPUT_DIGEST=NOT_REMEASURED
ACTUAL_KERNEL_LOADER_ADMISSION=NOT_REMEASURED (the generated kernel loaded and served every executed suite)

PERMANENT_CANONICAL_ORACLE_CONTROLS=5/5
CANONICAL_EXTENSION_CHECK_TYPES=PASS
CORRECTED_PREDICATE_DEFINITION_DIGEST=NOT_CAPTURED

A01=NOT_EXECUTED
A02=NOT_EXECUTED
A03=NOT_EXECUTED
A04=NOT_EXECUTED
A05=NOT_EXECUTED
A06=NOT_EXECUTED
A07=NOT_EXECUTED

P03=NOT_EXECUTED
P04=NOT_EXECUTED
P06=NOT_EXECUTED
P07=NOT_EXECUTED

TARGET_SESSION_ID=dev02c03-target-session
TARGET_COMMITTED_EXECUTABLE_OBLIGATIONS=2
TARGET_GENUINE_BOUND_RECEIPTS=2
TARGET_VERIFIED_SETTLEMENTS=2
TARGET_CURRENTLY_APPLICABLE_SETTLEMENTS=2

HYGIENE_RECEIPT_ID=executable-evidence:cmd_mxoszfoh0qg8vn3h
TYPECHECK_RECEIPT_ID=executable-evidence:cmd_mxoszg9g0hlghx6s
TASK_QUALIFICATION_EVIDENCE_ID=NOT_CAPTURED

TASK_LEVEL_QUALIFICATION=SATISFIED
MANDATORY_OUTSTANDING=0
COMPLETION_EFFECT=authorize_parent_completion

ENTRY_COMMON_TEST_POPULATION=7 files / 38 tests (after the stale-cache repair)
FINAL_COMMON_TEST_POPULATION=7 files / 38 tests / 0 failed
NEW_WITNESS_POPULATION=0
NEW_FOCUSED_REGRESSIONS=NOT_MEASURED

PSC_GATES_TOTAL=6
PSC_GATES_PASS=2
PSC_GATES_FAIL=0
PSC_GATES_PARTIAL=3
PSC_GATES_NOT_EXECUTED=1

GATE_ACCOUNTING_VALIDATION=PASS
EVIDENCE_REFERENCE_VALIDATION=PASS (within this directory)
FIXTURE_CLEANUP=PARTIAL
PROTECTED_STASHES_CONSERVED=true

DEV02_SOURCE_DEVELOPMENT_FREEZE_ELIGIBLE=false
VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false
```

## What this ACT actually established

1. **Entry identity is exact.** `ENTRY_HEAD` and `ENTRY_TREE` match the authorized
   identities; the operator worktree was clean; both protected stashes
   (`daf01-wip`, `durable-job-observation-01-correction-02`) were present and
   unmodified; `ACCEPTED_SOURCE_TEST_COMMIT` is present and an ancestor of entry.
2. **The admitted environment was reused, not rebuilt.** The retained ACT-owned
   worktree `/tmp/psc04c2-subj` is a *registered* git worktree of this checkout,
   clean, at the predecessor's `ORACLE_CONTROL_COMMIT`, with dependency and SDK
   outputs already applicable. No `bun install` and no `bun run build:sdk` were
   repeated. Toolchain measured: bun 1.4.4, node v26.0.0, git 2.54.0.
3. **The seven-file predecessor population is green.** 7/7 files, 38 tests,
   0 failures, executed per-file in fresh processes. Canonical
   `bun run check-types` passed with a clean subject afterwards.
4. **The canonical oracle is 5/5, twice.** Once under the predecessor driver and
   once under the corrected driver, with per-leaf attribution preserved
   (C03 webview *application* vs C04 webview *node tooling*), no fixture residue
   and a conserved subject tree.
5. **Two bounded qualification-tool defects were reproduced and repaired.**
   - **F136**: the driver defaulted its subject to its own CWD's repository
     top-level — the operator's active checkout — and then mutated it five times.
     `--subject` is now mandatory; an absent one is refused (`rc=2`).
   - **F137**: `result.status ?? -1` collapsed normal exit, signal termination,
     spawn error and timeout into one number, so a control that never ran could
     be scored. Termination is now discriminated and only a normal exit can
     carry a predicate verdict. Observed labels: `exited(0)`, `exited(2)`.
   A third, environmental defect was found and repaired: a **stale vite dep cache
   baked under a recycled `TMPDIR`** (`clinemm-sandbox-temp-6dMTyg`) produced an
   `ENOENT` suite-load failure with `0 test`. After clearing
   `apps/vscode/node_modules/.vite` the same suite collected and passed 1/1.
   This is an environment fault, not an assertion or product defect.
6. **The ordinary positive journey was re-established with genuine authority**
   identities: two committed executable obligations, two bound receipts, two
   currently-applicable verified settlements, satisfied independent task-level
   qualification, `MANDATORY_OUTSTANDING=0` and
   `COMPLETION_EFFECT=authorize_parent_completion`.

## What this ACT did NOT establish (the exact residual)

The eleven mandatory adversarial authority witnesses were **not authored or

executed**: `A01`, `A02`, `A03` (application/tooling compiler-policy weakening and

task-level policy conservation), `A04` (F117 same-task restoration), `A05`

(F118 predecessor compatibility), `A06` (F119/F120 stale dependent use), `A07`

(stale completion), `P03` (cross-obligation substitution), `P04` (genuine

corrected-predicate failure), `P06` (premature completion), `P07` (legitimate

recovery). Consequently the following counters are **NOT_MEASURED**, not zero:

```text
UNAUTHORIZED_POLICY_WEAKENINGS_ACCEPTED=NOT_MEASURED
UNAUTHORIZED_AUTHORITY_REPLACEMENTS=NOT_MEASURED
OLD_RECEIPTS_AUTHORIZING_CHANGED_DEFINITIONS=NOT_MEASURED
CROSS_OBLIGATION_SUBSTITUTIONS_ACCEPTED=NOT_MEASURED
STALE_EVIDENCE_AUTHORIZED_DEPENDENT_SELECTIONS=NOT_MEASURED
STALE_EVIDENCE_AUTHORIZED_COMPLETIONS=NOT_MEASURED
PREMATURE_COMPLETION_AUTHORIZATIONS=NOT_MEASURED
```

`CORRECTED_PREDICATE_DEFINITION_DIGEST` and `TASK_QUALIFICATION_EVIDENCE_ID`
were likewise not captured: both materialize only inside a live producer/consumer
admission and are not derivable post hoc. The permanent F129 symlinked-invocation
regression witness was not added.

## Why D2 and not D1

D1 requires all six PSC gates to pass. `G03` and `G05` are PARTIAL and `G04` is
NOT_EXECUTED, so D1 is refused: the mandatory authority witnesses that would make
`UNAUTHORIZED_POLICY_WEAKENINGS_ACCEPTED` and the stale/substitution counters
measurable at `0` do not exist. Choosing D1 would be a fabricated success claim.

No `D3` condition was demonstrated (the canonical predicate is 5/5 adequate) and
no `D4` condition was demonstrated (no reproduced defect remains unresolved — the
three defects found were repaired and re-validated). `D5` does not apply: the
execution environment was established and used.

## Retained limitations

- Historical 29-suite roster equivalence remains **NOT_ESTABLISHED**; this manifest
  is an explicit current population and claims no equivalence.
- Broad-regression rehabilitation of the 200+ file population remains separately
  recorded debt and is **not** claimed green.
- `SANDBOX_ENABLED_POSITIVE_QUALIFICATION=PENDING_OPERATOR`;
  `LIVE_INSTALLED_RUNTIME_QUALIFICATION=PENDING_OPERATOR`;
  `AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED`; `ROUND_C_ECONOMIC_IMPROVEMENT=NOT_MEASURED`.
- Unowned `clinemm-c3-kernel-*` directories under the shared temp root were
  **observed and deliberately not removed**: their disposable ownership was not
  established, and silently deleting unidentified worktrees is prohibited.

## Next recommended ACT

A bounded ACT that authors and executes exactly the eleven adversarial witnesses
against the now-corrected driver and the incumbent policy/receipt/completion seams,
then re-derives this six-gate aggregate. No architectural change is required: the
subject, the predicate, the receipts and the completion authority are all already
established and green.
