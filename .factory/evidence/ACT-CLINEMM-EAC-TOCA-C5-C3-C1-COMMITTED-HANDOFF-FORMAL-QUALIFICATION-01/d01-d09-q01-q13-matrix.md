# C5-C3-C1 — D01-D09 and Q01-Q13 matrix (honest status)

## D01-D09 (original discriminator matrix)

| ID | Status in this session | Evidence / binding |
| --- | --- | --- |
| D01 | PARTIAL | owned terminal vs running/unknown/nonzero/cancel: the composed witness covers owned terminal (exited 0, ownership via observeTerminalJob). Nonzero/cancel/unknown contrasts NOT_EXECUTED in this session. |
| D02 | EXECUTED | composed witness C03-C05: registered deferred observation (1) with J still unconsumed before commit; settlement consumes exactly J after the real callback. `raw/c5c3c1-composed-green.log`, `raw/c5c3c1-ablation-diag-11.log`. |
| D03 | EXECUTED (drop) / PARTIAL | dropped callback: four-way ablation rows 10/01/00 -> no discharge, J retained, hold survives; foreign unrelated obligation conserved. wrong toolName/isError/output/invocation negative cases NOT_EXECUTED in this session (incumbent C2 probe covers foreign observer only). |
| D04 | NOT_EXECUTED | successor/predecessor fencing contrasts not exercised beyond the same-session hold/release path. |
| D05 | NOT_EXECUTED | deferred observation capacity/eviction contrasts not exercised in this session. |
| D06 | PARTIAL | sequential hold -> continuation -> completion ordering covered by the incident-shaped continuation test (no double publication). Parallel/batched status+completion NOT_EXECUTED. |
| D07 | NOT_EXECUTED | progress vs redundant registration / exhaustion budget contrasts not exercised. |
| D08 | PARTIAL | foreign-owned obligation conservation asserted in C01/C05/C07 (foreign outstanding never discharged). Foreign session/epoch/job and stale event contrasts NOT_EXECUTED. |
| D09 | NOT_EXECUTED | automatic re-entry vs explicit Resume/new episode not exercised. |

## Q01-Q13 gates

| Gate | Status | Receipt / note |
| --- | --- | --- |
| Q01 | PASS (admitted) | Predecessor evidence root SHA-256SUMS verified in W0 (10 files). Raw incident archives not reopened (RAW_ARCHIVES_NOT_REOPENED; relied on admitted predecessor hashes). Accepted repair patch equivalence verified. |
| Q02 | PASS (composed scope) | Composed meaningful RED/ablation: four-way matrix (rows OFF/OFF, ON/OFF, OFF/ON show retained J + held completion; ON/ON green). Local RED 20-test baseline admitted. |
| Q03 | PASS | Same real composed witness GREEN: C01-C07 + incident-shaped continuation (`raw/c5c3c1-composed-green.log`). |
| Q04 | PARTIAL | L01-L03 correspondence NOT_EXECUTED (no ACT Dafny model/correspondence registered). Execution evidence: identity duplication/foreign conservation in the composed witness only. |
| Q05 | PARTIAL | L04-L06 correspondence NOT_EXECUTED; continuation/recovery truth exercised only for the same-session hold/release path. |
| Q06 | PARTIAL | L07-L08 correspondence NOT_EXECUTED; singular publication enforced in the witness (1 authoritative row, 1 transition). |
| Q07 | PARTIAL | multi-job/mixed-owner conservation: one foreign obligation conserved in composed witness; parallel tool-batch conservation NOT_EXECUTED. |
| Q08 | PARTIAL | incumbent suites not re-run except bcb01-c4 (5/5 after canonical Elm kernel build) and local 20-test baseline; terminal reason/notify/containment matrix NOT_EXECUTED in this session. |
| Q09 | PARTIAL | executed: local witness+builder 20/20 (`raw/c5c3c1-local-baseline.log`); bcb01-c4 5/5 (`raw/c5c3c1-bcb01-c4-post-elm.log`); bcb01-c4 baseline BEFORE kernel build was 3 failed / 2 passed in this environment (environment baseline, not a source regression). Other incumbent suites NOT re-run. |
| Q10 | PARTIAL | canonical Dafny/VTK gate PASS (adversarial, EXIT=0) for its registered incumbent targets (raw/c5c3c1-formal-qualify-direct.log). ACT-specific L01-L08 model/correspondence/adversarial controls NOT_EXECUTED. |
| Q11 | PASS | `bun run check-types` EXIT=0 (0 TS errors, raw/c5c3c1-check-types.log) and `bunx tsc -p tsconfig.c5c3c1.json --noEmit --listFiles` EXIT=0 with the composed witness included exactly once (raw/c5c3c1-tsc-listfiles.txt). |
| Q12 | PASS (partial scope) | `bun run verify:repository-hygiene` PASS: 18790 tracked paths, 0 ephemeral root fixtures. No VSIX packaging. |
| Q13 | PASS | Frozen subject + evidence-only closure; see terminal-report.md manifest verification. |
| Q14 | NOT_EXECUTED_OPERATOR_ONLY | VSIX/live V01-V04 operator-owned. |
