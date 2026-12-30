# ALM-05 W3 — exact-subject correspondence: PARTIAL (D arm only)

Date: 2026-12-31 · Short ID: ALM-05

## Arm disposition

| Arm | Meaning | Status |
| --- | --- | --- |
| **D** | freshly executed Dafny oracle over the declared named roster | **DISCHARGED** — 13 rows in `w3/D-arm-oracle-rows.txt` |
| **E** | actual production pure runtime policy / strict decoder + adapter, emitting comparable closed rows | **NOT DISCHARGED** — needs the `bun`/`node` runtime, which is absent |
| **R** | real host producer -> receiving -> refusal result -> active model-facing adapter -> recovery consumer | **NOT DISCHARGED** — same prerequisite |
| **V** | independent parser/validator comparing D/E and actual R bytes | **NOT DISCHARGED** — depends on E and R |
| **T** | incumbent selected-Learn no-card, OFF operator/ordinary-allow conservation | **NOT DISCHARGED** — same prerequisite |

## D arm — actual rows (excerpt)

```
Q01_host_pre_dispatch_refusal  POLICY_REFUSED     admitted      not_started  not_executed no_retry no_ask no_card no_escalate alt_eligible work_eligible blocker    policy_refused
Q02_operator_decline           OPERATOR_DECLINED not_admitted  unknown      unknown      no_retry no_ask card    no_escalate alt_eligible work_eligible no_blocker rejected
Q03_tool_failure               TOOL_FAILURE      not_admitted  unknown      unknown      retry    no_ask no_card no_escalate alt_eligible work_eligible no_blocker failed
Q03b_canceled                  CANCELED          not_admitted  unknown      unknown      no_retry no_ask no_card no_escalate alt_eligible work_eligible no_blocker cancelled
Q04_forged_untrusted_payload   UNKNOWN           not_admitted  not_started  unknown      ...      unknown
Q05_unknown_reason             UNKNOWN           not_admitted  not_started  unknown      ...      unknown
Q05b_stale_occurrence          UNKNOWN           not_admitted  not_started  unknown      ...      unknown
Q05c_stale_generation          UNKNOWN           not_admitted  not_started  unknown      ...      unknown
Q06_unknown_dispatch           POLICY_REFUSED    admitted      unknown      unknown      ...      policy_refused
Q06b_partial_dispatch          POLICY_REFUSED    admitted      partial      unknown      ...      policy_refused
Q06c_started_dispatch          POLICY_REFUSED    admitted      started      unknown      ...      policy_refused
Q14_admitted_unknown_exec      POLICY_REFUSED    admitted      unknown      unknown      ...      policy_refused
Q16_not_host_deny_decision     UNKNOWN           not_admitted  not_started  unknown      ...      unknown
```

Full rows: `w3/D-arm-oracle-rows.txt`. Command:
`dafny run alm05.typed-policy-refusal.oracle.dfy --target py` (dafny 4.11.0).

## Named roster coverage (Q01..Q17) — honest status

| Key | Status |
| --- | --- |
| Q01 | D-observed (admitted refusal, no retry/ask/card/escalate, blocker, policy_refused). Real R witness NOT run. |
| Q02 | D-observed (operator decline stays `rejected`, card preserved on that path). |
| Q03 | D-observed (tool failure keeps retry; cancellation distinct). |
| Q04 | D-observed (forged untrusted payload -> UNKNOWN, not admitted). |
| Q05 | D-observed (unknown reason / stale occurrence / stale generation -> UNKNOWN). |
| Q06 | D-observed (unknown/partial/started never project not_executed). |
| Q07 | NOT DISCHARGED (no R run). Code reading only. |
| Q08 | NOT DISCHARGED. |
| Q09 | NOT DISCHARGED. |
| Q10 | NOT DISCHARGED (needs the real receiving gate). |
| Q11 | NOT DISCHARGED. |
| Q12 | NOT DISCHARGED. |
| Q13 | NOT DISCHARGED. |
| Q14 | D-observed projection; real adapter byte witness NOT run. |
| Q15 | NOT DISCHARGED (renderer test needs vitest/node). |
| Q16 | D-observed (`not_host_deny_decision` -> UNKNOWN); legacy text path NOT executed. |
| Q17 | NOT DISCHARGED. |

## Frozen-corpus conservation

The 108-entry corpus, fixtures, labels, expected outcomes, manifests and frozen
qualification evidence were NOT touched by this ACT: every artifact written is
either a new ALM-05 file or an ALM-05 evidence file. A digest readback of the
corpus contents could not be produced in this session only because it requires
the same missing runtime; no corpus file was modified (verifiable from the
commit diff).

## Why E/R/V/T could not run

`bun`, `node` and `npx` are absent from the host execution environment;
`node_modules/.bin/vitest` exits with `env: node: No such file or directory`.
The Vitest suites for the tool-result adapter, the interaction coordinator, the
presentation component and the ALM-03 incumbent regression therefore cannot be
executed here. This is a recorded external prerequisite, not a finding about
the code.
