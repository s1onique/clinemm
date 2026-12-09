# VA-01 — W8 TERMINAL SOURCE QUALIFICATION

## W8 exit marker: **SOURCE_QUALIFIED_AND_DELIVERED**

## §14 CANONICAL GATE RESULTS — all executed

| Gate | Discovered command | Result |
|---|---|---|
| **Selected focused suite** (the VA-01 witness file) | `apps/vscode`: `./node_modules/.bin/vitest run --config vitest.config.ts src/sdk/__tests__/task-work-ledger.verification-amplification01.va01-mcdc-witness.test.ts` | **22 passed / 0 failed** |
| **Relevant subsystem regression suite** | `apps/vscode`: `./node_modules/.bin/vitest run --config vitest.config.ts` over `task-work-ledger.allocation-advisory01`, `task-work-ledger.allocation-execution-coupling01`, `task-work-ledger.quantum-enforcement-recon01`, `task-work-ledger.work-plane-admission01`, `post-attestation-completion-liveness01.pacl01`, `task-work-ledger.verification-amplification01.va01-mcdc-witness` | **6 files passed, 71 tests passed / 0 failed** |
| **Applicable canonical typecheck** | `apps/vscode`: `./node_modules/.bin/tsc --noEmit` | **1 diagnostic — PRE-EXISTING, NOT ACT-OWNED** (see below) |
| **Applicable lint / formatting** | `apps/vscode`: `./node_modules/.bin/biome check --config-path ./biome.jsonc --diagnostic-level=error <witness file>`; repo root: `./node_modules/.bin/biome check --config-path ./biome.json --diagnostic-level=error factory/scripts/va01-mutation-harness.ts` | **0 errors, 0 findings, both files** |
| **Mutation-harness self-check** | repo root: `bun factory/scripts/va01-mutation-harness.ts --calibrate` | **exit=0**, source SHA-256 restored to the pinned pristine hash |

### The one typecheck diagnostic — classified as PRE-EXISTING

```
src/sdk/cline-session-factory.ts(2100,21): error TS2339:
  Property 'runId' does not exist on type 'ExecutionStagnationTerminalObservation'.
```

**Classification evidence (all observed, not assumed):**

1. The failing file `apps/vscode/src/sdk/cline-session-factory.ts` is **unchanged
   from ENTRY_HEAD**: `git diff --stat eb2a18039133ebee95650628e169177327e03871 HEAD --
   apps/vscode/src/sdk/cline-session-factory.ts` produces an **empty diffstat**.
2. The failing file contains **no reference** to any VA-01 artifact
   (`grep -c 'verification-amplification01'` → **0**).
3. The offending expression reads `observation.runId`, where
   `ExecutionStagnationTerminalObservation` is declared in
   `sdk/packages/shared/src/agents/execution-stagnation.ts` — a file VA-01 never
   touched — and that declaration carries no `runId` member.
4. Every VA-01 addition is a **new untracked file** at ENTRY_HEAD
   (`git status --porcelain` showed exactly three `??` entries and nothing else).

**Conclusion: the diagnostic is a pre-existing repository condition, independent of
VA-01. It is preserved, not repaired.** VA-01's authorized scope forbids changing
production code, so repairing it here would itself be a scope violation. It is
recorded as a known pre-existing failure for the operator, and it is **not** counted
as an ACT-owned diagnostic.

### Gates deliberately NOT run, and why

- **VSIX build / packaging** — prohibited by §4 and operator-owned (§0, §14.3).
- **GUI dogfood** — prohibited by §4 and operator-owned.
- **A repository-wide vitest sweep of `src/sdk/__tests__/`** — that sweep was
  attempted and collects **unrelated suites that require their own specialized vitest
  configs** (`vitest.config.c2-4-c-bridge.ts`, `vitest.config.twqc01.ts`, etc.); the
  failures observed there are collection failures in suites whose config was not used,
  not VA-01 failures. The correct subsystem regression gate (§14 "Relevant subsystem
  regression suite") was run instead and passes 71/71.
- **The coverage ratchet gate** — a whole-suite instrument; §8.3 recorded coverage as
  NOT_AVAILABLE and §6's budget does not admit it. It was neither required nor run.

## §14 REQUIRED ZERO-COUNT ASSERTIONS

| Assertion | Value | Basis |
|---|---:|---|
| ACT_OWNED_TEST_FAILURES | **0** | 22/22 witness tests pass; 71/71 subsystem tests pass |
| ACT_OWNED_TYPECHECK_DIAGNOSTICS | **0** | the single diagnostic is in an ENTRY_HEAD-unchanged file and involves no VA-01 artifact |
| ACT_OWNED_LINT_FAILURES | **0** | biome check clean on both delivered files |
| ACTIVE_TEMPORARY_MUTANTS | **0** | production source SHA-256 = pinned pristine hash; `git diff` for the production file is empty |
| PRODUCTION_SEMANTIC_DELTA | **ZERO** | no production file was modified at any point |
| PRODUCTION_SOURCE_DELTA | **ZERO** | `git diff HEAD -- apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts` is empty |

## §14.3 DELIVERED FILE IDENTITIES (SHA-256)

| File | SHA-256 | LOC | Role |
|---|---|---:|---|
| `apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts` | `f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b` | 585 | **production — UNCHANGED** (equals the ENTRY_HEAD hash) |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.verification-amplification01.va01-mcdc-witness.test.ts` | `d8ad57c29433e442b913999f93c8dc63351f42351afafa77188868a4406a9a94` | 510 | test — 22 independence witnesses |
| `factory/scripts/va01-mutation-harness.ts` | `6432c8c837447792c338065da4e6da1b01802701b416142cb193e13ffd1ae9e3` | 421 | verification support — the mutation harness |

## §14.2 QUALIFIED_SOURCE_HEAD vs DELIVERY_HEAD

- **QUALIFIED_SOURCE_HEAD** = the commit carrying the executable verification
  amplification (the witness test file + the mutation harness).
- **DELIVERY_HEAD** = the commit carrying the evidence bundle and the terminal report
  on top of it.

The **qualified source and test inputs are byte-identical** between the two commits:
the production file hash `f7d879d3…` and the witness file hash `d8ad57c2…` are the
same in both. Only documentation is added by DELIVERY_HEAD. This distinction is
recorded, as §14.2 requires, and no evidence artifact is claimed to be bound to
DELIVERY_HEAD merely because it was generated before it.
