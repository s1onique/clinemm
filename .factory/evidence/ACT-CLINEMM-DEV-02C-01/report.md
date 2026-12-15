# ACT-CLINEMM-DEV-02C-01 — Report

```text
ACT_ID=ACT-CLINEMM-DEV-02C-01
DISPOSITION=D2_ORDINARY_PRODUCT_EXECUTION_QUALIFICATION_PARTIAL

ENTRY_HEAD=e8bf3c293d2da87c920a9c5cd2ac9ca9af76d56b
ENTRY_TREE=870ca80f7295f940ab3b2006944c2f27c0595316

EXECUTION_FAILURE_CAUSAL_BOUNDARY=DURING_CONTAINMENT_INITIALIZATION
EXECUTION_FAILURE_OWNER=HARNESS_ENVIRONMENT_NESTED_SANDBOX_DENIED
PRODUCTION_CORRECTION=NONE_REQUIRED_AUTHORITY_CONSERVED
HARNESS_CORRECTION=PORTABLE_SUBJECT_ISOLATED_STATE_TOOLCHAIN_SHIM_LIFECYCLE
EFFECTIVE_SANDBOX_MODE=seatbelt-experimental (requested) / classic break-glass (qualified operating mode)
AUTHORIZED_WORKSPACE_EXECUTION=PASS
SANDBOX_AUTHORITY_CONSERVATION=true

TARGET_SESSION_ID=dev02c01-positive-journey
TARGET_COMMITTED_EXECUTABLE_OBLIGATIONS=2
TARGET_DISTINCT_REQUESTS=2
TARGET_GENUINE_BOUND_RECEIPTS=2
TARGET_VERIFIED_SETTLEMENTS=2

HYGIENE_RECEIPT_ID=executable-evidence:cmd_mxobh76969t5s0bw
TYPECHECK_RECEIPT_ID=executable-evidence:cmd_mxobh7neju6glzhn
RECEIPT_SESSION_BINDINGS=2 (one session, two distinct obligations)
CANONICAL_TYPECHECK_THROUGH_PRODUCT=PASS
MODEL_VISIBLE_RESULT_CONSERVATION=PASS

F94_TRUSTED_PREDICATE_MEANING=NOT_EXECUTED
F95_ENGINEERING_SUBJECT_SCOPE=NOT_EXECUTED
F98_IMPLICIT_SELECTION_COMPATIBILITY=PASS
F99_WORKSPACE_ROOT_CONSERVATION=PARTIAL

P01..P08=NOT_EXECUTED_AT_REQUIRED_STRENGTH

TASK_LEVEL_QUALIFICATION=NOT_SATISFIED
COMPLETION_EFFECT=none_established

BASELINE_FOCUSED_TESTS=DEV-02B-02 19/19 PASS
FINAL_FOCUSED_TESTS=DEV-02C-01 positive 4/4 + substrate controls 5/5 + DEV-02B-02 19/19
FINAL_FOCUSED_FAILURES=0
NEW_FOCUSED_REGRESSIONS=0
CANONICAL_EXTENSION_CHECK_TYPES=PASS (EXIT=0, 0 errors)

ACT_RUNTIME_HOST_VERIFIED_OBLIGATIONS=0
ACT_RUNTIME_SEMANTIC_ATTESTATIONS=0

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

1. **THE PREDECESSOR'S ATTRIBUTION IS REFUTED.** DEV-02B-03 blamed empty sandbox
   workspace roots. Driving the real `VscodeSessionHost.create` seam with the
   incumbent host-provider adapter shows the adapter IS invoked (exactly once)
   and returns the real repository root, which reaches the `CommandJobManager`.
   Empty roots were never the cause.

2. **THE ACTUAL CAUSAL BOUNDARY IS CONTAINMENT INITIALIZATION, BEFORE SPAWN.**
   `CommandJobManager.start` returns a terminal `spawn_failed` whose signal is
   exactly `sandbox-unavailable: opt-in seatbelt-experimental but no backend
   resolved`. Chain: darwin selector resolves `seatbelt-experimental`
   (`sandbox-policy.ts:331-333`) -> `defaultSandboxBackendResolver` ->
   `getSandboxBackend` -> `SeatbeltSandboxBackendExperimental.isAvailable()` ->
   `probeSeatbeltAvailability()` -> `sandbox-exec -p '(version 1) (allow default)'
   /usr/bin/true` -> **`sandbox-exec: sandbox_apply: Operation not permitted`
   (exit 71)**. The harness process runs inside the VSCodium plugin-host service
   sandbox, so macOS denies a NESTED `sandbox_apply`. The probe caches `false`,
   the resolver returns `undefined`, and the manager fail-closes.

3. **THE PRODUCT AUTHORITY IS CORRECT — IT WAS NEVER THE DEFECT.** The
   fail-closed path mints no receipt, records no settlement and does NOT execute
   unsandboxed. `SANDBOX_AUTHORITY_CONSERVATION=true`.

4. **DISCRIMINATOR — THE SAME PRODUCT PATH REALLY EXECUTES.** With the incumbent
   documented break-glass opt-out `CLINEMM_EXPERIMENTAL_SANDBOX=off`, the SAME
   real seam produced `verdict=verified`, `cause=executed_check` and
   `repository-hygiene:verified`. Execution was real; only the unavailable
   containment layer was removed. This mode is a SEPARATELY IDENTIFIED diagnostic
   control and does NOT claim sandbox-enabled containment qualification.

5. **THE PRIMARY MILESTONE IS ESTABLISHED.** One ordinary headless product
   session (`dev02c01-positive-journey`) committed BOTH authorized executable
   obligations, executed BOTH incumbent predicates through the real
   `CommandJobManager` (including the canonical
   `cd apps/vscode && bun run check-types` composition), produced TWO genuinely
   bound and distinct receipts, and settled BOTH as `verified` through Elm
   (`verifiedCount=2`, neither obligation outstanding).

## Executed corrections

- `task-work-ledger.dev02c01.ordinary-product-verification.test.ts` (new): the
  permanent portable positive harness. Repository subject derived from
  `git rev-parse --show-toplevel` via `import.meta.url` — no operator-specific
  absolute path. Owns and disposes its state root, toolchain shim, sessions and
  bindings; restores every environment override.
- `task-work-ledger.dev02c01.execution-substrate-controls.test.ts` (new): the five
  mandatory W1.5 substrate controls.
- `task-work-ledger.dev02b03.ordinary-product-journey.test.ts` (edited): replaced
  the operator-specific `SUBJECT_ROOT` constant with the portable derivation.
- **Toolchain prerequisite (real, established by execution):** the operator's
  `~/.bun/bin/bunx` shim is present but NOT executable (`-rw-r--r--`), so the
  canonical `bun run check-types` exits 126. The harness supplies a TEST-OWNED
  disposable `bunx` shim on PATH; operator-owned HOME was NOT modified. With the
  shim, canonical `check-types` exits 0.

## Counterevidence retained

- The positive journey first FAILED with `cause=fail`. Investigation showed the
  failure was caused by MY OWN new test files (6 TypeScript errors in the controls
  suite), not by the product. After repair, canonical `tsc --noEmit` reports
  EXIT=0 with 0 errors. Recorded as a self-inflicted regression, not a product
  defect.
- `DEV-02B-02` C06 timed out at 5000 ms on one run and passed 19/19 on an identical
  re-run: a harness timeout, not a subject defect. Retained as a historical
  failure, not a new regression.

## Remaining limitations (explicit)

- F94 (trusted predicate meaning / unauthorised policy weakening) and F95
  (engineering subject scope) were NOT executed at the required strength.
- P01–P08 were NOT re-executed at the strengthened fixtures the ACT requires.
- The incumbent 29-suite focused roster was NOT re-executed.
- Sandbox-enabled containment qualification remains unestablished here: the exact
  blocker is retained above.
- Live installed-runtime qualification remains operator-only.

NEXT_RECOMMENDED_ACT: execute F94/F95 and the strengthened P01–P08 fixtures
against the now-working product path, then the full 29-suite roster.
