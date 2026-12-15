# ACT-CLINEMM-DEV-02C-04-C2 — Corrected Predicate Authority and Final Ordinary Product Qualification

```text
ACT_ID=ACT-CLINEMM-DEV-02C-04-C2
DISPOSITION=D2_DEV02_PRODUCT_SOURCE_CLOSURE_PARTIAL

ENTRY_HEAD=49189d5a51048dbe9297e4f9413a6de121078d58
ENTRY_TREE=d076774fe754d6484bba09fd2d7bc9b6d1ba3372
SOURCE_TEST_COMMIT=83a6b99809cea38bd5b1f9b2e8f598d62204b9a7
SOURCE_TEST_TREE=7c29bc8ba2e500b336c9983ccfea21dab979e093
FINAL_HEAD=the commit carrying this evidence tree (one commit after 2c53356fc)
FINAL_TREE=not embedded (a commit cannot contain its own identity)

QUALIFICATION_ENVIRONMENT_ADMISSION=PASS
COMPILED_KERNEL_SHA256=sha256:3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c
BUILD_INPUT_DIGEST=sha256:ec98d3524a5ab98f58b8c6fb9cfd911ee62c464f270f225911d1cad3eee26c2e
BUILD_METADATA_PRESENT=true
ACTUAL_KERNEL_LOADER_ADMISSION=PASS

PERMANENT_CANONICAL_ORACLE_CONTROLS=5/5
CANONICAL_EXTENSION_CHECK_TYPES=PASS (exit 0, 0 diagnostics, 4 stages)
CORRECTED_POLICY_FILE_IDENTITIES=RECORDED (6 files, see evidence.json)
CORRECTED_PREDICATE_DEFINITION_DIGEST=NOT_RECORDED

F117_TRUSTED_REAUTHORIZATION=NOT_EXECUTED
F118_LEGACY_AUTHORIZATION_RESTORATION=NOT_EXECUTED
F119_INDIVIDUAL_SETTLEMENT=NOT_EXECUTED
F120_CURRENT_APPLICABILITY=NOT_EXECUTED

TARGET_SESSION_ID=dev02c03-target-session
TARGET_COMMITTED_EXECUTABLE_OBLIGATIONS=2
TARGET_GENUINE_BOUND_RECEIPTS=2
TARGET_VERIFIED_SETTLEMENTS=2
TARGET_CURRENTLY_APPLICABLE_SETTLEMENTS=2

HYGIENE_RECEIPT_ID=executable-evidence:cmd_mxosao2xdjjb2x7e
TYPECHECK_RECEIPT_ID=executable-evidence:cmd_mxosaop5su2ek08y
TASK_QUALIFICATION_EVIDENCE_ID=qualificationAuthority.outcome=pass (incumbent taskWorkLedgerCompletionGate)

P03=NOT_EXECUTED  P04=NOT_EXECUTED  P06=NOT_EXECUTED  P07=NOT_EXECUTED

TASK_LEVEL_QUALIFICATION=SATISFIED
MANDATORY_OUTSTANDING=0
COMPLETION_EFFECT=authorize_parent_completion

CURRENT_REGRESSION_MANIFEST=EXPLICIT_CURRENT_POPULATION (per-file, fresh process)
HISTORICAL_POPULATION_EQUIVALENCE=NOT_ESTABLISHED
BASELINE_FOCUSED_TESTS=ENTRY 6 files / 35 passed / 3 failed
FINAL_FOCUSED_TESTS=38 tests / 7 files
FINAL_FOCUSED_FAILURES=0
NEW_FOCUSED_REGRESSIONS=0

PSC_GATES_TOTAL=6
PSC_GATES_PASS=3
PSC_GATES_FAIL=0
PSC_GATES_PARTIAL=2
PSC_GATES_NOT_EXECUTED=1

GATE_ACCOUNTING_VALIDATION=PASS
EVIDENCE_REFERENCE_VALIDATION=PASS
FIXTURE_CLEANUP=owned subject and owned temp state removed; driver leaves no residue
OPERATOR_CHECKOUT_CONSERVATION=PASS
PATCH_HYGIENE=git diff --check clean on every commit
PROTECTED_STASHES_CONSERVED=2/2 unchanged

DEV02_SOURCE_DEVELOPMENT_FREEZE_ELIGIBLE=false
DEV02A_AGGREGATE_QUALIFICATION=PARTIAL_D3

SANDBOX_ENABLED_POSITIVE_QUALIFICATION=PENDING_OPERATOR
AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED
ROUND_C_ECONOMIC_IMPROVEMENT=NOT_MEASURED

VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false

## 1. The load-bearing result

For the first time in this lineage one ordinary product session produced the whole
journey: two committed executable obligations (`repository-hygiene`,
`extension-typecheck`), two DISTINCT job-bound receipts from the real command
manager, two verified and currently applicable ELM settlements, INDEPENDENT
task-level qualification through the incumbent local-check contract, and the actual
kernel effect `authorize_parent_completion` with `MANDATORY_OUTSTANDING=[]`. This is
persisted execution evidence, not a coordinator label.

## 2. Three real defects, each reproduced before repair

1. **F129 — kernel provenance fail-open.** `invokedDirectly()` compared
   `path.resolve(process.argv[1])` with `path.resolve(fileURLToPath(import.meta.url))`.
   Node resolves the *module's* realpath but keeps the *caller's* spelling, and `/tmp`
   is a symlink to `/private/tmp` here. Decisive discriminator, same script and
   arguments: via the `/tmp` spelling **exit 0 and no capture file at all**; via the
   realpath **exit 0 and a 72-byte digest**. `main()` never ran, no provenance was
   published, and `build-elm.sh` under `set -euo pipefail` reported success. Repair:
   compare realpaths on both sides.
2. **Fixture toolchain.** The harness installed a `bunx` shim unconditionally, written
   as `exec "${process.execPath}" x "$@"` — inside vitest that is **node**, so the
   dispatch's `bunx tsc` became `node x tsc` (`Cannot find module '.../x'`).
   `extension-typecheck` therefore reported `verdict=unverified cause=fail` while the
   same subject passed `bun run check-types`. A working real `bunx` (mode 0755) was
   shadowed by a broken synthetic one, and `PATH` was missing from the restored
   environment keys. Repair: intervene only when the host's `bunx` is genuinely
   unusable, always exec the BUN runtime, restore `PATH`.
3. **Corrected predicate discrimination (unplanned).** The gate rejected my own
   `import { constants } from "node:constants"` with `TS2595` — the corrected
   predicate discriminating a real source error. Fixed to the project's own form and
   verified `bunx tsc --noEmit` exit 0.

## 3. Provenance admission — three executed controls

| Control | Observed |
| --- | --- |
| missing document | `generated kernel refused (metadata_missing)`, exit 1 |
| stale / different-build document | `build_input_digest_mismatch: recorded=ec98d3524… current=559be53c5…` |
| freshly produced document | admitted; both obligations settled through the ELM transitions |

The stale case was not contrived: it is exactly what the ENTRY subject produced,
because the fail-open left the *previous* build's document in place.

## 4. Canonical oracle — retained and executed, 5/5

`bun scripts/canonical-oracle-controls.ts` runs C01–C05 against the actual canonical
command: C01 exit 0; C02 `src/extension.ts(2606,14): error TS2322`; C03
`src/main.tsx(13,14)`; C04 `vite.config.ts(170,14)`; C05 exit 0, with
`FIXTURE_RESIDUE=none` and `SUBJECT_TREE_CONSERVED=true`. C03 and C04 are distinct
failures in different webview leaf projects, which a solution-file compile cannot
produce.

## 5. What is NOT established (the D2 residuals)

- F117, F118, F119/F120 and P03/P04/P06/P07 were **not** authored as new C2
  witnesses. They are covered only by pre-existing incumbent suites that pass on the
  final subject — ordinary behavioural coverage, never presented as adversarial
  control.
- `CORRECTED_PREDICATE_DEFINITION_DIGEST` is **not** recorded, so G03 cannot be PASS.
  A live producer/consumer did run, but the digest was not captured from it and is not
  derivable post hoc.
- The historical 29-suite roster was not recovered; the manifest is an explicit
  current population with no equivalence claim.
- The only ENTRY-only failure is causally attributable to the repaired fail-open, so
  `NEW_FOCUSED_REGRESSIONS=0` is measured, not assumed.

LIVE_INSTALLED_RUNTIME_QUALIFICATION=PENDING_OPERATOR
```
