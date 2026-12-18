# ACT-CLINEMM-VTK-08-C6 — mutation and canonical binding ledger

## Layers (named separately)

1. MODEL LAYER (Dafny): the C5 successor model
   tools/formal-verification/verification/vtk08c5.completion-admission-qualification.dfy
   baseline sha256=d620d6ab5bfc2f29e916d746e0976a895352b13dc740ae8102721c94e243e0c6
   verified baseline: `dafny verify --warn-contradictory-assumptions --warn-redundant-assumptions`
   exit 0, "67 verified, 0 errors".
2. PRODUCTION-MAPPING LAYER: NOT EXECUTED in this run (see gap below).

## Executed model-layer campaign (isolated scratch copy, outside tracked inputs)

Runner: python3 driver under /tmp (scratch copies only; no tracked input mutated).
Each variant = one minimal textual edit mechanically derived from the baseline,
written to /tmp/vtk08c6-mutants/<id>/model.dfy, verified with the same command.
Log: logs/g07-model-mutant-campaign.log (single run, all variants + restored baseline).
First quick variant also run standalone: logs/g07-m01-model-mutant.log.

| ID | Defect introduced (delta) | Target layer | Designated oracle (theorem family) | Mutant exit | Errors | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| M01 | TwlGate drops the upstream mandatory veto (`B_TWL != {}` branch removed) | MODEL | T01 (lines 523/530/538 postconditions) + composed mapping | 4 | 8 | KILLED |
| M02 | Qualifying accepts a record that does not match the policy (`RecordValidFor` dropped) | MODEL | T02 (invalid record / wrong binding) | 4 | 2 | KILLED |
| M03 | HeldObs drops the unconsumed-observation conjunct (receipt/delivery as settlement) | MODEL | T03 (unsettled observation holds) | 4 | 7 | KILLED |
| M04a | B_TWL clears the whole remaining mandatory blocker (wrong blocker composition) | MODEL | T04/T08 | 4 | 9 | KILLED |
| M04b | LedgerFrozen always false (freeze conservation omitted) | MODEL | T08 freeze conservation | 4 | 2 | KILLED |
| M05 | Decide denies every success (no reachable positive commit) | MODEL | T05 non-vacuous success | 4 | 6 | KILLED |
| M06 | Correlated drops candidate validity and epoch (continuation alone authorizes) | MODEL | T06 stale candidate denied | 4 | 3 | KILLED |
| M07 | OutstandingAutonomousWork always false (autonomy guards dropped) | MODEL | T07 each disjunct blocks | 4 | 2 | KILLED |
| M08 | Correlated drops the session envelope identity (mismatched session accepted) | MODEL | T08 mismatched target cannot commit | 4 | 3 | KILLED |

Restored positive: the UNCHANGED baseline re-verified after the campaign, exit 0,
"67 verified, 0 errors". Baseline source tree was never modified (scratch copies only).

Every kill is a real semantic verification failure (`Error: a postcondition could not
be proved`), not a parse/compile/infra error and not a timeout.

## HONEST GAP (blocks G07)

The campaign above is MODEL-LAYER only. The ACT requires a separate PRODUCTION-MAPPING
layer: a Dafny mutant does not demonstrate that the real-seam oracle / binding validator
detects a malicious production mapping (e.g. a coordinator that ignores the mandatory
domain, or a witness/validator that accepts a wrong identity). That layer is NOT EXECUTED
yet: no production-mapping variant was constructed or run against the real harness.
G07 therefore remains PARTIAL (M01-M08 model layer KILLED; production-mapping layer
NOT_EXECUTED).

## Canonical binding (G08) — NOT_EXECUTED

The incumbent qualifier (tools/formal-verification/qualify.sh -> gate/vtk-qualify.ts,
kernels.ts) still has no VTK-08 composite target in this run; K01-K08 were not executed.

## PRODUCTION-MAPPING LAYER campaign (executed, isolated scratch copies)

Method: a single production module was copied to a scratch sibling file
(`*.c6mutant.<id>.ts`) inside the same directory so its relative imports resolve, the
mutation was applied ONLY to the copy, a copy of the C6 witness imported that mutant
module, the witness was run, and BOTH scratch files were then DELETED. The tracked
production source was never modified: `git status --short` after every run showed only
`.factory/evidence/ACT-...-C6/` and the new witness test file.

Designated oracle = the C6 real-seam witness (designated cases per row).
Restored positive after the campaign: unchanged witness 11/11 PASS, exit 0
(logs/g07-restored-positive-after-production-mapping-mutants.log).

| ID | Production delta (scratch copy only) | Designated oracle case | Result | Log |
| --- | --- | --- | --- | --- |
| M01 | session-host.ts: `taskWorkLedgerCompletionGate` misbinds its outcome -> always `return undefined` | B01 + CP04 | KILLED (2 failed / 9 passed) | logs/g07-m01-production-mapping-mutant-run.log |
| M03 | coordinator: deferred `heldObligation` forced false (held observation treated as settled) | B03 + CP10 | KILLED (B03, CP10 failed) | logs/g07-m03-m07-m08-production-mapping-mutant-runs.log |
| M04 | background-notify-coordinator: `unconsumedOwnedTerminalJobIdsForOwner` returns only the first id (remaining blockers dropped) | CP08 | KILLED (CP08 failed) | logs/g07-m04-m06-production-mapping-mutant-runs.log |
| M05 | coordinator: `outstandingAutonomousWork` forced true (deny every success) | B03, CP10, CP11a/c/d | KILLED (5 failed) | logs/g07-m05-production-mapping-mutant-run.log |
| M06 | coordinator: held candidate row dropped on marker re-registration | CP11d / candidate-retention assertions | **SURVIVED (11/11 passed)** | logs/g07-m04-m06-production-mapping-mutant-runs.log |
| M07 | coordinator: `outstandingAutonomousWork` forced false (autonomy guards dropped) | CP11a | KILLED (CP11a failed) | logs/g07-m03-m07-m08-production-mapping-mutant-runs.log |
| M08 | coordinator: epoch correlation dropped (`marker.epoch !== currentEpoch` disabled) | CP10b | KILLED (CP10b failed) | logs/g07-m03-m07-m08-production-mapping-mutant-runs.log |

### HONEST SURVIVOR — M06 (production-mapping layer)

The M06 production-mapping variant SURVIVED: dropping the held candidate row on marker
re-registration leaves all 11 C6 real-seam cases passing, because the C6 witness observes
the commit writer and the guard outcomes, NOT the promoted completion-authority row that
the dropped candidate feeds. That is a genuine ORACLE GAP in the current C6 roster, not a
production defect claim (the model-layer M06 variant, which drops candidate validity and
epoch, WAS killed). Per the ACT rule, a surviving load-bearing variant blocks V3:
G07 = PARTIAL, with the exact survivor named here.

M02 (stale/wrong qualification record) production-mapping variant: NOT_EXECUTED (the
host verification seam for the `exists:` condition was not located and mutated in this
run; the model-layer M02 was killed).

G07 SUMMARY: model layer M01-M08 all KILLED (restored baseline PASS); production-mapping
layer M01, M03, M04, M05, M07, M08 KILLED, M06 SURVIVED, M02 NOT_EXECUTED.
