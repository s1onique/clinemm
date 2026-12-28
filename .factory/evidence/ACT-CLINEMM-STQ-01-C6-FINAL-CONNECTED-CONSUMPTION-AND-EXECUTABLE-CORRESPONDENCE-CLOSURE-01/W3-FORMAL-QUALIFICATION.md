# STQ-01-C6 W3 — fresh Dafny qualification on the qualifying subject

Subject: `b04f2a010acaf14362a4352f4c2fedd9bd005c78` (clean working tree at run time).
Toolchain observed: `dafny --version` = **4.11.0**; `~/.bun/bin/bun --version` = **1.4.4**;
`node` **ABSENT** (`which node` → not found).

## 1. `dafny verify` (fresh, exit 0 each)

| model | result |
| --- | --- |
| `tools/formal-verification/verification/stq01c1.stale-terminal-qualification.dfy` | **24 verified, 0 errors** |
| `tools/formal-verification/verification/stq01c3.completion-commit-eligibility.dfy` | **12 verified, 0 errors** |
| `tools/formal-verification/verification/stq01c5.c4-epilogue-conservation.dfy` | **20 verified, 0 errors** |
| `tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.dfy` | **22 verified, 0 errors** |

These coincide with the C5 reported counts, but were re-executed here; C5's
numbers were NOT substituted for fresh evidence.

## 2. `dafny audit` (fresh)

| model | result |
| --- | --- |
| `stq01c5.e31-entitlement-conservation.dfy` | `Dafny auditor completed with 0 findings` |
| `stq01c5.c4-epilogue-conservation.dfy` | `Dafny auditor completed with 0 findings` |
| `stq01c1.stale-terminal-qualification.dfy` | `Dafny auditor completed with 0 findings` |
| `stq01c3.completion-commit-eligibility.dfy` | `Dafny auditor completed with 0 findings` |

No added axiom, assume or disabled verification was observed (the auditor reports
zero findings).

## 3. Semantic mutants

| file | result | reading |
| --- | --- | --- |
| `stq01c1.semantic-mutants.dfy` | **8 verified, 0 errors** (exit 0) | the M1–M6 mutant lemmas are PROVED, i.e. each mutant property is refuted at the exact diverging row |
| `stq01c3.semantic-mutants.dfy` | **exit 4 — 0 verified, 10 errors** | the file documents that `dafny verify` on it is EXPECTED to report errors; the 10 postcondition failures are N1, N2, N3, ReleaseN3, N4a, N4b×2, N5, N5b, N6 → the N1–N6 mutants are killed |

**OPEN RESIDUAL.** C5's receipt claims five C4-epilogue semantic mutants and
eight E3.1 semantic mutants, but no committed mutant artifact exists for them in
the working tree (`grep -c mutant` over
`stq01c5.c4-epilogue-conservation.dfy` and
`stq01c5.e31-entitlement-conservation.dfy` returns 0). They were NOT re-located
or re-executed by this ACT. This is an unresolved W3 residual.

## 4. Fresh executable oracles (bound to the fresh build)

Because `node` is absent, the canonical route used is
`dafny translate js --include-runtime --output <artifact> <harness>.dfy`
followed by `bun <artifact>.js` from the repository module path.

| harness | artifact (local, REMOVED before the seal) | observed run |
| --- | --- | --- |
| `stq01c5.e31-entitlement-conservation.oracle-harness.dfy` | `c6-e31-oracle.js` | `TOTAL=512`, `ADMIT=6`, `DENY_STALE=344`, `DENY_ENTITLEMENT=128`, `DENY_EMPTY_HELD=4`, `DENY_GUARD=30` |
| `stq01c1.oracle-harness.dfy` | `c6-c1-oracle.js` | `STQ01C1_TOTAL=54` |
| `stq01c3.oracle-harness.dfy` | `c6-c3-oracle.js` | `DECISIONS=36`, `RELEASES=18`, `TOTAL=54` |

Rows captured verbatim through `stq01c5.oracle-capture.ts` into
`./w3/stq01c5.e31.oracle-rows.fresh.txt` (520 non-empty lines),
`./w3/stq01c1.oracle-rows.fresh.txt` (57 lines),
`./w3/stq01c3.oracle-rows.fresh.txt` (59 lines).

## 5. Comparators against the FRESH rows

`stq01c1.correspondence-check.ts` →
`{"denominator":54,"expectedDenominator":54,"mismatches":0,"missingKeys":[],
"duplicateKeys":[],"extraKeys":[],"oraclePartition":{"incumbent":27,
"incumbent_hold":25,"terminate":1,"defer_to_drain":1},
"productionPartition":{same},"negativeControlDetected":true,"ok":true}`
(receipt: `./w3/stq01c1.correspondence-receipt.fresh.json`) — the original
27/25/1/1 partition is preserved.

`stq01c3.correspondence-check.ts` →
`{"ok":true,"denominator":54,"decisionCount":36,"releaseCount":18,"compared":21,
"mismatches":0,"partitionOk":true,
"decisionPartition":{"commit_success":10,"hold_deferred":10,
"deny_unqualified":10,"withhold_resumable":6},
"releasePartition":{"no_marker":12,"commit":5,"withhold":1},
"negativeControlDetected":true}` (receipt:
`./w3/stq01c3.correspondence-receipt.fresh.json`) — the registered production
helper projection is compared separately from the abstract rows.

## 5A. C5 SEMANTIC MUTANTS — COMMITTED INLINE AND RE-VERIFIED

The C1/C3 route committed mutants in a separate `*.semantic-mutants.dfy`. C5 inlined
them in the frozen models, which is why a case-SENSITIVE `grep -c mutant` on those two
files returns 0. Case-insensitive measurement on the committed bytes:
`grep -c -i mutant` = 9 (`stq01c5.e31-entitlement-conservation.dfy`) and 6
(`stq01c5.c4-epilogue-conservation.dfy`); `grep -c Rejected` = 8 and 5.

- E3.1: `DecideM1`..`DecideM6`, `SettleM7`, `GrantsCompletionM8` with the proved
  rejection lemmas `M1Rejected`..`M8Rejected`.
- Epilogue: MUTANT E1..E5 with five proved rejection lemmas.

Fresh execution on the committed subject (single commands, `--cores 1`):

| command | exit | output |
| --- | --- | --- |
| `dafny verify --cores 1 tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.dfy` | 0 | `Dafny program verifier finished with 22 verified, 0 errors` |
| `dafny verify --cores 1 tools/formal-verification/verification/stq01c5.c4-epilogue-conservation.dfy` | 0 | `Dafny program verifier finished with 20 verified, 0 errors` |

Both counts INCLUDE the rejection lemmas, so the five epilogue and eight E3.1 mutants are
rejected from committed, reproducible bytes. No new mutant family was authorized or used.

## 5B. NATIVE STQ REGISTRATION — RE-CHECKED, STILL NOT_APPLICABLE

`grep -rn 'stq01' tools/formal-verification/gate/kernels.ts` → no match (empty);
`grep -rln 'stq01' tools/formal-verification/gate tools/formal-verification/status` → no
files. No STQ-01 formal kernel is registered in the native roster on the current subject,
so there is no registration/currentness to restore. No roster entry, waiver or gate policy
change was created.

## 5C. G06 POSITIVE RECOVERY CLAUSE — ADDED AND GREEN

Added to the parent STQ witness (no new file, no policy change)
`apps/vscode/src/sdk/__tests__/task-work-ledger.stale-terminal-qualification-dead-end01.stq01.test.ts`
as the test `G06 POSITIVE RECOVERY: a real local PASS on a non-terminal subject A is
recovered by a fresh executable PASS bound to B, then completes`. It exercises the
lifecycle the existing G06 witness does not:

1. a GENUINE LOCAL PASS while the ledger is still NON-terminal (the gate executes the
   authorized local check through the real `CommandJobManager` and consumes the real
   receipt; the ledger has not terminally completed because the root is unsettled);
2. a REAL git subject advancement A → B with every relevant file byte unchanged;
3. the recorded PASS is fail-closed and the gate stays in the incumbent HOLD — and is
   NOT the stale-terminal termination (the ledger was never terminally completed);
4. the incumbent AUTHORIZED RECOVERY re-executes the check and records a genuinely fresh
   executable PASS whose subject digest is B and differs from A;
5. eventual VALID COMPLETION once the root is settled (gate permits; kernel status
   terminal/completed).

Command:
`~/.bun/bin/bunx vitest run --root apps/vscode --config vitest.config.stq01c3.ts src/sdk/__tests__/task-work-ledger.stale-terminal-qualification-dead-end01.stq01.test.ts`
Result: **7 passed (7)** (the previous six plus the new clause), 3320 ms test time.

Re-run after the clause landed (HEAD `249d60dd4`):
`~/.bun/bin/bunx vitest run --root apps/vscode --config vitest.config.stq01c3.ts src/sdk/__tests__/task-work-ledger.c6.w1-connected-result-chain.test.ts src/sdk/__tests__/task-work-ledger.c5.w3.2-correspondence.test.ts src/sdk/__tests__/task-work-ledger.c5.w3.3-correspondence.test.ts`
→ **3 files passed, 5 tests passed**; the C5 comparators still report their unchanged
residuals (W3.2 `compared:7` with 5 documented residual rows; W3.3
`{"oracleRows":512,"compared":128,...,"knownDivergence":[]}`).

## 6. NOT DONE in W3

- W2.1 (512-row E3.1 extension) and W2.2 (12×6 epilogue comparator) were NOT
  extended; the C5 comparators were re-executed unchanged and still report their
  C5 residuals: W3.3 `{"oracleRows":512,"compared":128,...,"knownDivergence":[]}`
  and W3.2 `compared:7` with 5 documented residual rows.
- Native STQ contract registration was not re-checked in this session (C5
  recorded NOT_APPLICABLE).
- **G06's genuine fresh-PASS recovery clause was NOT added.** The parent STQ
  suite was executed once unchanged and passes 6 tests, which is the *existing*
  G06 witness (nonterminal subject advance does not trigger a stale-terminal
  abort) — not the missing positive-recovery lifecycle.
