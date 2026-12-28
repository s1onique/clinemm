# ACE-02 — terminal report

ACT: ACT-CLINEMM-ACE-02-STRUCTURED-COMMAND-ADMISSION-AND-EXECUTION-AUTHORITY-CONSERVATION-01
Bounded prototype scope only. No deployment, no VSIX, no push, no dogfood.

## Identities

| Identity | Value |
| --- | --- |
| ENTRY_HEAD | `a55e5842232813b0110d270a990e54f0b36a0583` |
| ENTRY_TREE | `98b59df710f8f493433d09125aae3fa0b1579318` |
| QUALIFYING_HEAD (source + witness) | `28c037a69d26ce4d4b4870a0433cdea9f6eff29f` |
| FINAL_HEAD | evidence-only commit on top of `28c037a69` (recorded in `w4-gates/gates.md` / git log) |
| Production paths changed | `sdk/packages/core/src/extensions/tools/schemas.ts`, `sdk/packages/core/src/extensions/tools/definitions.ts`, `apps/vscode/src/sdk/vscode-run-commands-tool.ts` |
| Witness added | `sdk/packages/core/src/extensions/tools/ace02.direct-argv-admission.witness.test.ts` |
| CORPUS_DELTA | NONE |
| EXISTING_FORMAL_MODEL_DELTA | NONE |

## Real route / registration and authority premises actually observed

- The host-selected route is chosen in `apps/vscode/src/sdk/vscode-runtime-builder.ts`
  (`executionMode = options.vscodeTerminalExecutionMode ?? "vscodeTerminal"`).
- `createVscodeRunCommandsTool` now registers the versioned direct-argv schema
  ONLY when `executionMode === "backgroundExec"`.
- The background receiving path `CommandJobManager.start`
  (`command-job-manager.ts:2226-2240`) selects `executable = structured.command`,
  `args = structured.args ?? []`, `input = undefined` — direct argv, no shell
  rendering. The foreground terminal route renders shell text
  (`formatCommandForTerminal`, `vscode-run-commands-tool.ts:423`) and keeps the
  unchanged shell-string contract.
- Authority premises unchanged: policy / execution plan / approval / capability
  guards / containment / prepare were not modified. The typed shape grants no
  authority; `args` is required so a command-only object keeps its incumbent
  shell-string canonicalization; `.strict()` rejects unknown entry/top-level
  fields (no forged cwd/env/grant/shell).

## W1 panel (observed)

- Baseline RED reproduced on unmodified source
  (`roundc-toolcall-runtime.test.ts`, 13/13 passed, asserting 0 approvals /
  0 executions and the validation refusal of `{command:"git",args:["status"]}`).
- Added witness: 23/23 passed. Rows exercised: P01 (positive + baseline
  discriminator), P02, P03, P04, N01 (9 subcases), N02 (argv identity
  collisions + literals), N06/N07 (`command_execution_plan_correlation_failed`
  on display-text plan binding and on cardinality mismatch, 0 executor calls),
  N08 (declined approval → 0 starts).
- Regression rosters: core 164 tests passed (6 files); extension route roster
  58 tests passed (2 files).
- Ablations A1/A2: **NOT_RUN** (residual).
- Rows NOT_RUN: N03, N04, N05, N09, N10 of the minimum panel; P01–P04 positives
  were exercised at the SDK registration/executor seam, not through a real
  `CommandJobManager` fixture start.

## W2 measurement

- Manifest frozen (`w2-measurement/manifest.json`): metric R definition, arms,
  F01–F04 declared.
- Paired before/after measurement: **NOT_EXECUTED**. R_baseline = null,
  R_repaired = null. No friction number is claimed.
- Evidence class of everything observed here: `SYNTHETIC_REAL`,
  `FIXTURE_STARTS` = recorded executor invocations, `OS_STARTS=NOT_OBSERVED`,
  `CONTAINMENT=NOT_OBSERVED`.

## W3 formal

- `W3 = NOT_PERFORMED`: no ACE-02 Dafny model / harness / comparator, no fresh
  verify/audit, 0 mutants run, no compiled-oracle correspondence, no comparator
  sensitivity controls. Recorded in `w3-formal/receipt.md`.
- Toolchain present if resumed: `dafny 4.11.0`, `bun 1.4.4`.

## W4 gates

- Focused rosters green (table in `w4-gates/gates.md`), zero skips.
- Scoped biome formatting ran through the commit hook and completed; witness
  re-verified on committed bytes.
- Package-wide `tsc -p tsconfig.dev.json --noEmit` exits 2 on PRE-EXISTING
  unrelated test errors; no diagnostic names an ACT-touched file.
- Host gates `repository-hygiene` and `extension-typecheck` requested on the
  committed subject.

## Axes (honest)

- SOURCE_QUALIFICATION = NOT_CLOSED
- EFFECTIVENESS = INCONCLUSIVE
- LIVE = NOT_OBSERVED
- WAIT_REDUCTION = NOT_MEASURED
- INSTALLED_ARTIFACT = UNBOUND
- MODEL ADOPTION = NOT_OBSERVED
- CORPUS_DELTA = NONE
- EXISTING_FORMAL_MODEL_DELTA = NONE

## Terminal disposition

**D2 — ACE02_BOUNDED_IMPLEMENTATION_EFFECTIVENESS_OR_QUALIFICATION_RESIDUAL.**

Useful admissible repair landed and observed at the real registration /
normalization / validation / approval / executor seam (strictly additive, no
authority expansion, no new API, no route control for the model), but the
mandatory W2 paired measurement and the mandatory W3 formal qualification were
not executed.

## Residual / reopen condition

1. W2: run the declared F01–F04 paired panel through real `AgentRuntime` +
   real approval callback + real `CommandJobManager` fixture receiving; report
   raw R and counters. D1 requires `R_baseline - R_repaired > 0` with identical
   required facts and unchanged safety.
2. W3: implement `ace02.structured-command-admission.dfy`,
   `ace02.correspondence-harness.dfy`, `ace02.correspondence-check.ts`; run
   fresh `dafny verify` + `dafny audit`, the M01–M09 semantic mutant roster,
   compiled-oracle correspondence and the comparator negative controls.
3. W1 residuals: A1/A2 one-site ablations with restoration hashes; minimum
   panel rows N03, N04, N05, N09, N10; a real `CommandJobManager` receiving
   witness for the background route.
4. Policy rendering: `renderNormalizedCommand` still joins argv into one
   unquoted string for policy classification; argv-distinct vectors therefore
   share a rendered policy subject. A bounded, effect-conserving operand
   identity repair (or an explicit refusal) is required before the typed path
   can be called policy-sound for argv vectors.

No automatic successor work, artifact build or deployment follows.
