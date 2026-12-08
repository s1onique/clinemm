# W1 historical baseline — 12 real executions (machine-generated from historical-baseline.json)

Source: `/Volumes/UserData/Users/chistyakov/.vscodium-clinemm4/cline-data`; generated 2026-12-08T03:58:51.710Z. Cost is ESTIMATED (catalog-priced `clineUsage.totalCost`); no invoiced/actual cost exists in any captured surface.

| # | sessionId | provider/model | phys / logical / retry | rounds | inputs (cacheRead) | outputs (reasoning) | cost est. | wall span | non-inf. gap ms | op/sys/resume | outcome |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 1796565898843_8rc28 | minimax/MiniMax-M3 | 1418 / 1418 / 0 | 6 | 527134470 (524550565) | 537681 (0) | $32.893423 | 408.0m | 12209185 | 69/16/1 | completed |
| 2 | 1796537490278_cg9xv | minimax/MiniMax-M3 | 415 / 415 / 0 | 1 | 117163502 (116531584) | 141683 (0) | $7.351490 | 44.1m | 0 | 0/4/0 | completed |
| 3 | 1796590700956_s3qh4 | minimax/MiniMax-M3 | 363 / 363 / 0 | 2 | 103882046 (103312128) | 142783 (0) | $6.541043 | 33.9m | 0 | 1/3/0 | completed |
| 4 | 1796533808263_qste1 | minimax/MiniMax-M3 | 335 / 335 / 0 | 1 | 100114468 (99571072) | 145916 (0) | $6.312382 | 38.9m | 98215 | 0/3/0 | completed |
| 5 | 1796593574764_apr31 | minimax/MiniMax-M3 | 319 / 319 / 0 | 3 | 74933044 (74439552) | 137705 (0) | $4.779667 | 28.8m | 0 | 0/3/0 | completed |
| 6 | 1796687007803_mr74v | minimax/MiniMax-M3 | 299 / 299 / 0 | 6 | 72914867 (72485632) | 107441 (0) | $4.606838 | 27.6m | 0 | 8/4/0 | completed |
| 7 | 1796495264234_zu6tv | minimax/MiniMax-M4 | 251 / 251 / 0 | 1 | 60946825 (60295352) | 153837 (100749) | $4.325163 | 199.4m | 8930313 | 32/6/1 | failed |
| 8 | 1796689989154_zrce1 | minimax/MiniMax-M3 | 277 / 277 / 0 | 3 | 59870183 (59505920) | 95969 (0) | $3.794797 | 25.9m | 0 | 0/3/0 | completed |
| 9 | 1796625478499_86jo5 | minimax/MiniMax-M3 | 243 / 243 / 0 | 6 | 47084994 (46718720) | 100735 (0) | $3.033887 | 21.7m | 0 | 1/4/0 | completed |
| 10 | 1796683953762_7zbad | minimax/MiniMax-M3 | 212 / 212 / 0 | 3 | 41459963 (41110144) | 76083 (0) | $2.662854 | 19.5m | 0 | 0/3/0 | completed |
| 11 | 1796692808257_wkfz3 | minimax/MiniMax-M3 | 212 / 212 / 0 | 2 | 39595771 (38943616) | 79180 (0) | $2.627279 | 28.0m | 670430 | 0/16/5 | completed |
| 12 | 1796629111260_5pjp3 | minimax/MiniMax-M3 | 188 / 188 / 0 | 2 | 35911113 (35585536) | 76993 (0) | $2.325197 | 13.6m | 0 | 0/3/0 | completed |

## Fields not recoverable from the captured surfaces (declared per session)

- **cost.actualUsd** — no invoiced provider bill is present in any captured surface; clineUsage.totalCost is a catalog-priced estimate
- **timeToFirstDecisiveEvidence** — no persisted marker records when evidence became decisive; deriving it from message order would invent a causal identity
- **timeToLastAcceptedVerification** — verification acceptance lives in work-ledger item state, not in a per-session timestamped stream
- **postVerificationExecutionTail** — requires timeToLastAcceptedVerification, which the captured surfaces do not timestamp per session
- **twl.renewals** — the persisted work-ledger snapshot carries a cumulative quantum.roundsUsed counter only; no renewal event log is captured
- **wallTime.waitingVsToolExecution** — non-inference gaps mix tool execution, operator latency and harness waiting; captured surfaces do not attribute gap time

## Correlation / classification quality per session

| sessionId | matched by payload identity | ambiguous | unmatched (charged to unknown) | retry cost (subset) |
|---|---|---|---|---|
| 1796565898843_8rc28 | 1405 | 0 | 13 | $0.000000 |
| 1796537490278_cg9xv | 411 | 0 | 4 | $0.000000 |
| 1796590700956_s3qh4 | 362 | 0 | 1 | $0.000000 |
| 1796533808263_qste1 | 331 | 0 | 4 | $0.000000 |
| 1796593574764_apr31 | 314 | 0 | 5 | $0.000000 |
| 1796687007803_mr74v | 295 | 0 | 4 | $0.000000 |
| 1796495264234_zu6tv | 234 | 0 | 17 | $0.000000 |
| 1796689989154_zrce1 | 274 | 0 | 3 | $0.000000 |
| 1796625478499_86jo5 | 235 | 0 | 8 | $0.000000 |
| 1796683953762_7zbad | 211 | 0 | 1 | $0.000000 |
| 1796692808257_wkfz3 | 211 | 0 | 1 | $0.000000 |
| 1796629111260_5pjp3 | 187 | 0 | 1 | $0.000000 |

## Totals across the selected 12

- physical attempts: 4532; logical requests: 4532; retry attempts: 0
- tokens: input 1281011246 (cacheRead subset 1273049821), output 1796006 (reasoning subset 100749)
- estimated cost: $81.254019; actual cost: unavailable
- TWL charged rounds: 36
- conservation: sessionSum $81.254019 == activitySum $81.254019 -> True
