# ACT-CLINEMM-VTK-BWA-02-C3 — Q / SJ / mutant matrix

Evidence class labels: SYNTHETIC_REAL = real tool/manager/authority with a
controlled supervisor/transport; FRESH = produced in C3; REUSED = inherited C1/C2
evidence whose source and contract were conserved (re-executed green in C3).

| Row | Claim | Class | Evidence | Receipt |
| --- | --- | --- | --- | --- |
| U01 | unavailable/error recovery at real awaitTerminal seam: one error-recovery provider request, no terminal fact/success, ownership conserved, no relaunch; success & cancel controls | SYNTHETIC_REAL FRESH | u01 test 3/3 | receipts/u01-runtime-discriminator.log |
| U02 | projection correction: neutral `not_joined`, 5-way path_class, settled=IsSettled, local_continuation=EnablesContinuation separated from runtime completion; guard bound; 32/32 cases; 19 controls; 7 proof mutants rejected | SYNTHETIC_REAL FRESH | BWA correspondence target PASS; dafny 23/0 | receipts/u02-bwa-correspondence-target.log, receipts/u02-model-reverify.log, receipts/u02-negative-control-*.log |
| Q01/Q03/Q13 | yield admits monitoring proposal while running; join cannot dispatch before terminal; zero wait admissions/debits; exactly one terminal continuation | SYNTHETIC_REAL FRESH | w2 test 2/2 | receipts/w2-plus-inherited-join-witnesses.log, receipts/bwa02c3-all-witnesses.log |
| Q02/Q04/Q05 | join stays pending across soft threshold, one launch; terminal before/after registration singular result/wake; abort timing; original deadline | SYNTHETIC_REAL REUSED (C1 w1 C01/C04/C05/C07/C08 re-executed) | w1 7/7 | receipts/bwa02c3-all-witnesses.log |
| Q06/Q07 | terminal before/during/after subscription, duplicate event, wrong owner, truthful unavailable, no duplicate resume | SYNTHETIC_REAL REUSED (C1 w1 C04) + FRESH unavailable (U01) | w1 C04, u01 | receipts/bwa02c3-all-witnesses.log, receipts/u01-runtime-discriminator.log |
| Q08 | concurrent joined + detached distinct identities, out-of-order, independent completion | SYNTHETIC_REAL REUSED (C1 w1 C07) | w1 C07 | receipts/bwa02c3-all-witnesses.log |
| Q09 | runtime-builder->shell-wrapper->manager ceiling covers manager deadline; yield unchanged | SYNTHETIC_REAL REUSED (C1 w1 C06) — known C1 gap: timeout property not full wrapper execution | w1 C06 | receipts/bwa02c3-all-witnesses.log |
| Q10 | operator/model cancellation route while joined truthful (no unauthorized detach) | SYNTHETIC_REAL REUSED (C1 w1 C08) | w1 C08 | receipts/bwa02c3-all-witnesses.log |
| Q11/Q12 | await non-OK never falls through to running envelope; in-memory interruption truthful, no stale wake/relaunch | SYNTHETIC_REAL REUSED (C1 w1 C03/C05) | w1 C03/C05 | receipts/bwa02c3-all-witnesses.log |
| Q14 | executable necessity of production join guard (bypass = equivalent to removal) | SYNTHETIC_REAL FRESH | guard bypass -> 2 TARGET fail, CONTROL green, exact source restored | receipts/q14-guard-necessity.log, q14-baseline/bypass/postrestore.log |
| Q15 | compose current production terminal authority + TWL/TOCA/RID/completion; joined + competing detached | PARTIAL — canonical gate composition/RID PASS + re-executed C1 C02/C07; no fresh C3 join-specific TOCA/TWL/RID witness authored | gate [12b]/[RID_*] PASS | receipts/canonical-vtk-gate.log |
| SJ01–SJ09 | formal core preserved; model sha unchanged 2da75493dff1 | REUSED (C2) + reverified | dafny 23 verified 0 errors; gate [14.correspondence] 32/32 | receipts/u02-model-reverify.log, receipts/canonical-vtk-gate.log |
| 7 proof mutants | DM01–DM03 (7 rejected) | REUSED (C2) + reverified in gate | gate PASS | receipts/canonical-vtk-gate.log |
| W3 | dogfood profile -> join (backgroundExec), stable/unknown/unresolved -> yield, override OFF/ON, vscodeTerminal clamp, production caller ceiling | SYNTHETIC_REAL FRESH | w3 6/6 | receipts/w3-reachability.log |
| Gate | canonical BWA-inclusive VTK gate | PASS GATE_EXIT=0 | QUALIFICATION_VERDICT=PASS incl BWA 32/32 | receipts/canonical-vtk-gate.log |
| Gate test | vtk-qualify.test.ts positive/adversarial | PASS 37/37 | 114 expect() | receipts/vtk-qualify-test.log |
| Typecheck | extension tsc --noEmit | EXIT=0 | — | receipts/extension-typecheck.log |
| Hygiene | repository hygiene | PASS 18682 paths 0 ephemeral | — | receipts/repository-hygiene.log |
| Dogfood conservation | 9 switches inventoried, join enabled in dogfood | PASS | — | receipts/dogfood-conservation.log |
| Dogfood profile | profile test | PASS 9/9 | — | receipts/dogfood-feature-profile-test.log |

## Honest gaps / limitations

- Q15 fresh C3 join-specific TOCA/TWL/RID/completion composition witness NOT authored;
  covered by canonical composition/RID gate + re-executed C1 C02/C07.
- Q06/Q07 target-terminal-eviction arm not separately authored (C04 + U01 only).
- Q09 C1 gap persists: C06 asserts timeout property, not full wrapper execution beyond 30s.
- HISTORICAL_INCIDENT_CAUSALITY = CAPTURE_INSUFFICIENT (no new historical capture).
- LIVE_QUALIFICATION = NOT_EXECUTED (operator-only).
