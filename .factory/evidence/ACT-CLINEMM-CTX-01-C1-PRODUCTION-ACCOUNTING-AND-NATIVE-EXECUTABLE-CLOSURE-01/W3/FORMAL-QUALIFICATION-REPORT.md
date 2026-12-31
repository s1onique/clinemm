# W3 — C1-FORMAL executable formal qualification (CTX-01 context accounting)

Date: 2026-12-31
ACT: ACT-CLINEMM-CTX-01-C1-PRODUCTION-ACCOUNTING-AND-NATIVE-EXECUTABLE-CLOSURE-01

## Toolchain actually resolved

| Tool | Path | Version |
| --- | --- | --- |
| Dafny | `/run/current-system/sw/bin/dafny` | `dafny --version` -> 4.11.0 |
| Bun | `~/.bun/bin/bun` | 1.4.4 |
| Node | `/opt/homebrew/bin/node` | v26.0.0 |

Z3 is resolved by Dafny itself (no separate `z3` on PATH).

## Subject

| Artifact | sha256 |
| --- | --- |
| `tools/formal-verification/verification/ctx01c1.context-accounting.dfy` | `4a22d936ffab152db9b57d995f9107ea1169073193f9fbf3f627ce4bb3b49c55` |
| `tools/formal-verification/verification/ctx01c1.correspondence-harness.dfy` (strengthened with Q16C/Q16D) | `ec32a6bfe377e61503c35cbd6c47a2d9711a180666fbbcdbbd7dd6893f7549d7` |
| `apps/vscode/src/sdk/context-accounting-report.ts` (production) | `be525ed248c9ef33e7d4cfe306e4900c35ddc96fd134cc12cb0908b8c39a6cf6` |

## 1. Proof closure (executed)

```
cd tools/formal-verification && dafny verify verification/ctx01c1.context-accounting.dfy
```
-> `Dafny program verifier finished with 114 verified, 0 errors`, exit 0.

## 2. Audit (executed)

```
cd tools/formal-verification && dafny audit verification/ctx01c1.context-accounting.dfy
```
-> `Dafny auditor completed with 0 findings`, exit 0.

## 3. Compiled executable correspondence (executed, fresh)

```
dafny translate js --include-runtime tools/formal-verification/verification/ctx01c1.correspondence-harness.dfy \
  -o tools/formal-verification/ctx01oracle_base
```
-> `Dafny program verifier finished with 16 verified, 0 errors` (verification ENABLED).

```
~/.bun/bin/bun tools/formal-verification/verification/ctx01c1.correspondence.ts \
  tools/formal-verification/ctx01oracle_base.js
```
-> `oracle exit: 0`, `oracle rows: 93`, `correspondence: compared=93 mismatches=0`, `CORRESPONDENCE OK`.

The oracle is the COMPILED VERIFIED model; the production rows are produced freshly by the
real production functions (`recordContextAccountingObservation`,
`recordContextAccountingCompaction`, `cutHostContextAccountingReportForSession`,
`resolveContextAccountingReportForSession`, `occupancyPercentage`, `renderBar`).

## 4. Semantic mutation roster

Roster frozen BEFORE execution in the two campaign scripts
(`tools/formal-verification/verification/ctx01c1.mutation-campaign.ts` and
`tools/formal-verification/verification/ctx01c1.production-mutants.ts`).

### 4.1 Production variants + integration controls — EXECUTED, 18/18 DETECTED

`~/.bun/bin/bun tools/formal-verification/verification/ctx01c1.production-mutants.ts <out.json>`
applies each mutation IN PLACE, runs the real production vitest suites, and restores
the file byte-exactly (restore sha verified after every variant).

- Baseline suites (all four) exit 0 before any mutation: apps/vscode accounting suites,
  apps/vscode bridge suite, sdk/packages/core adapter suite, webview footer suite.
- M01..M14 (production twins) and P-M01..P-M04 (integration controls): **18/18 DETECTED**.
- Post-restore accounting suite exit 0.

Full per-variant rows (target, clause, before/mutated/restored sha256, suite exits) are
in `production-mutants.json`.

### 4.2 Model variants M01-M14

`~/.bun/bin/bun tools/formal-verification/verification/ctx01c1.mutation-campaign.ts <out.json>`
applies each mutation to a DISPOSABLE copy of the verified model (or harness), runs
`dafny translate js --include-runtime` with verification ENABLED, and when the mutant
still compiles, runs the compiled ORACLE through the real production correspondence
runner. `PROOF_DETECTED` = the model's own obligation rejected the mutant;
`DIFFERENTIAL_DETECTED` = the oracle's rows diverged from real production;
`SURVIVED` = a real residual.

Roster strengthening discovered by the campaign itself (recorded honestly):

1. Q16C/Q16D added: the SAME session with TWO incarnations computed via `ScopeKey`
   (the original registry fixture used two different scope ids, so dropping the
   incarnation was not exercised).
2. Q16E/Q16F added: a CUT subject is RETIRED and a LATE delivery cannot reopen it
   (`ScopeCut` + late `ScopeIntake`), so the "reset completeness on a closed subject"
   mutant is exercised.
3. M07 re-anchored: the first two candidate mutations (`finCap := FinalOccupancy` and
   `FinalCapacity` reading `occupancy`) were EQUIVALENT mutants — `FinalCapacity` feeds
   only `complete`, which is already guarded by `capCov == CovAvailable`, and the harness
   reads capacity from the record rather than through `FinalCapacity`. The frozen
   mutation now targets the PEAK-capacity association in `ScanStep` (`peakCap := NoNat`),
   which is an emitted row field.
4. M12 re-anchored: in the immutable functional model `Peek(a)` cannot mutate its
   argument, so "freeze on peek" is structurally unexpressible as a model-function
   mutant. The frozen M12 is the POLICY mutant at the lifecycle seam (the peek trace
   freezes the accumulator after the read, so the later add is lost).

Final outcomes are recorded in `model-mutants.json` in this directory.

## 5. Honest limitations

- The model is a BOUNDED executable model; `dafny verify` proves its own obligations
  over the admitted domain, not provider adherence or production completeness.
- The compiled-oracle correspondence normalizes identities to `nat`/decimal strings and
  does not model the cache planes or the stage provenance labels (documented in
  `ctx01c1.correspondence.ts`); those are covered by the production regression suite.
- The production mutation campaign's detection is suite-level (a falsified assertion in
  the real production suite), not a per-assertion attribution.
- Mutants caught by verification (`PROOF_DETECTED`) are reported as a distinct class from
  differential kills.

