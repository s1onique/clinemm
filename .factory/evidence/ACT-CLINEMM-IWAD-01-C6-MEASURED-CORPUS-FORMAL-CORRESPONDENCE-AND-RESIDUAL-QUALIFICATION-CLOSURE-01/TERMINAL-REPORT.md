# Terminal report — ACT-CLINEMM-IWAD-01-C6

**Disposition: D2 — IWAD01_C6_BOUNDED_RESIDUAL_QUALIFICATION_GAP**

W0 (custody), W1 (verified formal model + audit + compiled oracle + 15-row
baseline), W2 (strict correspondence comparator + supplemental synthetic roster
+ integrity controls + M1–M7 semantic mutants) are executed and GREEN. W3
(residual Q03–Q12 runtime controls), the canonical formal/CQ registration
route, and the full canonical source gates (full extension check-types, lint,
full extension test:vitest) remain unexecuted. PRODUCTION_DELTA = NONE.

## Repository identities

- ENTRY_HEAD `8ec9d953e76e4eeb7052a883f66132af753d66ac`, ENTRY_TREE
  `4c301bfe84baec84f67b50932a5a9e823f0345a4`, branch `main`, origin
  `git@github.com:s1onique/clinemm.git`.
- Entry working tree clean; protected stash `stash@{0}` SEP01-baseline-vscode
  preserved untouched; `AUTO_MERGE` marker present (pre-existing unrelated
  AA-05-32-C3-C1 merge drift).
- HEAD is a descendant of C5 FINAL_HEAD `a2673580c` (tree `d8b585fc`) and C4
  HEAD `d8658a1aa` (tree `fd06964b`); C3 evidence ancestor `6e90e96d0` present.
- All six frozen SHA-256 values re-measured byte-identical at ENTRY_HEAD and
  after execution: session-host.ts bef2fdbc; Transition.elm 97299c1c;
  Domain.elm 7bd68743; c3-composed-first-turn.test.ts 3f7b3088; iwad01.test.ts
  64aaf119; c5-reachable-history.test.ts b04e3cbd. Diff C5..HEAD touches NO
  frozen production/Elm/test subject.
- PRODUCTION_DELTA = NONE. Only new verification/test/evidence files added.

## W1 — formal model + audit (EXECUTED)

- Model: `tools/formal-verification/verification/iwad01c6.initial-allocation-correspondence.dfy`
  (module `Iwad01C6InitAllocation`). Bounded refinement of the frozen repaired
  `isGenuineInitialLedgerState` + `selectUniqueInitialTarget` + Elm initialize
  image + reachable transition equations. F1–F5 lemmas present. No `assume`,
  no `{:axiom}`, no `verify false`.
- `dafny verify` (Dafny 4.11.0): **exit 0 — 54 verified, 0 errors**.
- `dafny audit`: **0 findings**.
- Compiled oracle: `dafny build --target:js` on the generated harness
  (`iwad01c6.initial-allocation-correspondence.harness.dfy`) → 2 verified 0
  errors; run under node. Oracle outputs 15/15 measured rows matching the frozen
  C5 real TS classifier/selector (4 true / 11 false).

## W2 — correspondence + mutants (EXECUTED)

- Strict comparator `iwad01c6.correspondence-comparator.ts` (reads frozen C5
  JSON + oracle stdout; no expected constant copied): **GREEN**,
  `{measuredRowCount:15, trueCount:4, supplementalRowCount:10, errorCount:0}`.
- Supplemental synthetic roster (`c6-supplemental.test.ts`, 10 rows via real C4
  classifier): all refused (genuine=false) — foreign/null/bare/wrong-rev/suffix/
  restore/empty identity, non-root-inprogress, duplicate-root, tampered-session.
- Comparator integrity controls: **PASS** — bool flip, candidate count,
  candidate id, missing row, duplicate row, foreign row each detected (exit 1);
  baseline GREEN.
- M1–M7 semantic mutants (`iwad01c6.semantic-mutants.dfy`): **ALL_KILLED 7/7**
  non-equivalent (survivors 0, equivalent 0, invalid 0). Discriminating row
  counts M1=4, M2=12, M3=8, M4=3, M5=1, M6=5, M7=1. Baseline bytes unmutated;
  baseline re-run GREEN after campaign.

## Canonical gates executed

- `verify:repository-hygiene` → **PASS** (28504 tracked paths, 0 ephemeral root
  fixtures, 0 non-portable tracked paths).
- Extension typecheck `tsc --noEmit -p apps/vscode/tsconfig.json` → **exit 0**.
- Focused C6 additive test → **1 passed (1)**.

## Remaining precise gap (NOT executed) — why D2, not D1

- W3 residual Q03–Q12 runtime controls: not executed.
- Canonical formal/CQ registration route (`tools/formal-verification/gate/`):
  not registered / not executed.
- Full canonical source gates: full extension `check-types` (protos + tsc +
  compat + webview), `lint`, full extension `test:vitest`: not executed.

## Qualification class

SOURCE class only, and only the subset above. No artifact build/package/install,
no extension launch, no live dogfood. Historical incident attribution remains
UNAVAILABLE_FROM_TRACE and was not investigated.
