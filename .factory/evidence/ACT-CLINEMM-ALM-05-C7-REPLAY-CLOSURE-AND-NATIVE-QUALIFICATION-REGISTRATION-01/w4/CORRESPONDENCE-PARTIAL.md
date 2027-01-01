# ALM-05-C7 (W4) Q01–Q17 correspondence — PARTIAL, NOT a validated manifest

**Disposition of this artifact: PARTIAL / NOT_EXECUTED arms explicitly marked.**
This file records what was ACTUALLY observed under C7 and marks every arm
that was not executed. It is **not** a D/E/R/V/T manifest, it contains **no
independent validator (V) result** and **no adverse-control roster**, and it
must not be read as correspondence closure. `c7-correspondence` remains
OUTSTANDING; root is UNATTESTED (D2).

Frozen corpus (unchanged, verified at admission): 108 named occurrences,
196249 bytes, SHA-256
bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad.

## D — formal executable oracle (OBSERVED, c7-formal-mutants)

Source: `w3/oracle-rows-py.txt`, direct exit `w3/oracle-rows-py.exit` = 0,
supported Python target, confined build dir. 13 named rows, each once:
Q01_host_pre_dispatch_refusal, Q02_operator_decline, Q03_tool_failure,
Q03b_canceled, Q04_forged_untrusted_payload, Q05_unknown_reason,
Q05b_stale_occurrence, Q05c_stale_generation, Q06_unknown_dispatch,
Q06b_partial_dispatch, Q06c_started_dispatch, Q14_admitted_unknown_exec,
Q16_not_host_deny_decision. Fresh verify 33/0 (model), 1/0 (oracle);
separate audits 0 findings both; 14/14 intended mutant kills; byte-identical
restore. Model SHA-256 4a63b5c1…eade and oracle fe8e8fd4…eba1 unchanged
(MODEL_DELTA = NONE).

## E / R / T — executed witnesses on the committed subject

| Q | D row | E/R/T witnessed this session | Status |
|---|---|---|---|
| Q01 | yes | C6 q01 real-host-decision 4/4 (genuine gate, executor starts=0, no ask/card row) | R/T PARTIAL (no fresh adverse roster) |
| Q02 | yes | — | NOT_EXECUTED (genuine OFF decline path not joined in C7) |
| Q03 / Q03b | yes | — | NOT_EXECUTED in C7 (incumbent controls only) |
| Q04 | yes | C6 q04 executed-untrusted-envelope (in the 7-file/22-test roster) | R PARTIAL |
| Q05 / Q05b / Q05c | yes | C6 q05-q13-authority-freshness + q13-* (4 files/11-test generation roster) | R PARTIAL |
| Q06 / Q06b / Q06c | yes | NEW alm05c7.q06-mixed-batch-dispatch 3/3: refused@0 and refused@NON-FIRST@1 beside admitted sibling; executorCalls=1; refused=rejected_before_execution; admitted=executed; commandRows=2; refusedRows=1; command-ARRAY form NOT_EXERCISED (recorded) | R PARTIAL / Q06b,c formal-only |
| Q07 | yes | NEW alm05c7.q07-q11 4/4: toolFinished=1, executorStarts=0, approvalCallbacks=1, modelStreamCalls=2 | R OBSERVED |
| Q08 / Q09 | — (no formal row) | NEW alm05c7.q08-terminal-replay-receiving 5/5, scoped NOT_REPRODUCED (PRODUCTION_DELTA=NONE); Q09: no equivalence classifier, UNKNOWN preserved | R OBSERVED, scoped |
| Q10 / Q11 | — | NEW alm05c7.q07-q11: alternative executed once with no refusal marker; denied fallback refused again; fresh occurrence admitted; model-stream calls 2/2 | R OBSERVED |
| Q12 | — | — | NOT_EXECUTED (owner/blocker graph not observable on tested route; explicit scope UNKNOWN) |
| Q13 | — | C6 q13-held-learn-off / q13-stale-receiving / q13-admission-guard-aba in the 22-test roster | R PARTIAL |
| Q14 | yes | — | NOT_EXECUTED as a joined E/R/T arm |
| Q15 | — | C5 roster 5 files/26 tests (Q15 composition, host-gate composition, presentation, vocabulary) + C6 q04/q01 joins | R PARTIAL |
| Q16 | yes | — | NOT_EXECUTED as a joined E/R/T arm |
| Q17 | — | ALM-03 11 files/83 GREEN, ALM-04 4 files/30 GREEN; corpus/asset untouched | T OBSERVED (partial) |

## Executed conservation totals (this session, apps/vscode cwd, repo-local vitest)

ALM-05 C6 roster 7 files/22 tests GREEN; ALM-05 C5 roster 5 files/26 tests
GREEN; ALM-03 11 files/83 GREEN; ALM-04 4 files/30 GREEN; new C7 witnesses:
q08 5/5, q06 3/3, q07-q11 4/4. Zero failures, zero skips.

## What is MISSING for correspondence closure (exact)

1. A frozen machine-readable manifest (key/subkey/action/input/expected
   relation/applicable arms) bound to a source input roster — NOT produced.
2. The independent comparator (V) joining D/E semantic fields with R/T
   obligations, including its reject-on-mismatch controls — NOT produced.
3. The adversarial control roster (missing/duplicate/foreign/stale/swapped row,
   fabricated trusted refusal, false no-start, forged accepted metadata,
   invented generation/equivalence, unauthorized fallback, missing positive) —
   NOT produced.
4. Q02, Q03/Q03b, Q12, Q14, Q16 joined E/R/T arms — NOT executed in C7.
5. Q06b/Q06c, Q09 remaining variants and Q13 non-command paths —
   formal/partial only.
6. Native ALM-05 registration so a campaign can consume the same key roster —
   see c7-native-registration (OUTSTANDING).

Reopen condition: produce (1)–(3) as real artifacts, execute the missing (4)/(5)
arms on the committed subject, and register the native family so the campaign
consumes the identical key roster.
