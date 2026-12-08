# CORRECTED baseline — 12 real executions (CORRECTION-01 semantics)

Machine-generated from `corrected-baseline.json` (same historical input set as the original
FEM-01 baseline; nothing was re-run and no new telemetry was captured).
Cost is ESTIMATED (catalog-priced `clineUsage.totalCost`); no invoiced cost exists in any captured surface.

## Headline

| quantity | corrected value |
|---|---|
| corpus usage record files | 8678 = parsed 8674 + rejected 4 (reconciles=True) |
| parsed records | 8674 = analysed 4532 + outside selection 4142 |
| selected executions | 12 of 48 discovered |
| selected physical attempts | 4532 |
| estimated spend | $81.254019 (costComplete=True) |
| attempt conservation | charged==physical -> True |
| cost conservation | sessionSum $81.254019 == activitySum $81.254019 -> True |
| current-quantum rounds used (sum) | 36 — CURRENT-quantum counters, NOT cumulative |
| cumulative charged rounds | unavailable (None) |
| usage missingness | complete=True, missingClineUsage=0, missingCost=0 |

## Correlation quality (separate axis, NOT activity classification)

| quality | attempts |
|---|---|
| AUTHORITATIVE | 0 |
| HEURISTIC_UNIQUE | 4470 |
| HEURISTIC_AMBIGUOUS | 0 |
| UNMATCHED | 62 |
| **total (conserved=True)** | 4532 |
| fingerprint unavailable | 0 |

| six required outcomes | count |
|---|---|
| authoritativeMatch | 0 |
| uniqueHeuristicMatch | 4470 |
| ambiguous | 0 |
| unmatched | 62 |
| matchedButUnknownActivity | 343 |
| matchedGenuinelyMixed | 211 |

## Activity partition (COMMAND_EXECUTION_PROXY is a PROXY for execution, not verification)

| activity | attempts | cost (est.) | share |
|---|---|---|---|
| discovery | 149 | $1.990723 | 2.4% |
| implementation | 586 | $8.741462 | 10.8% |
| COMMAND_EXECUTION_PROXY | 2393 | $46.395358 | 57.1% |
| governance | 671 | $11.532349 | 14.2% |
| recovery | 0 | $0.000000 | 0.0% |
| delivery | 117 | $2.528671 | 3.1% |
| mixed | 211 | $2.853862 | 3.5% |
| unknown | 405 | $7.211594 | 8.9% |

## Per session — four INDEPENDENT outcome axes

| sessionId | attempts | cur.quantum rounds | cost est. | executionStatus | exitCode | exitCodeZero | ledgerDisposition | verifiedOutcome | terminalDisposition |
|---|---|---|---|---|---|---|---|---|---|
| 1796565898843_8rc28 | 1418 | 6 | $32.893423 | cancelled | 0 | True | completed | UNKNOWN | execution:cancelled |
| 1796537490278_cg9xv | 415 | 1 | $7.351490 | completed | 0 | True | completed | UNKNOWN | execution:completed |
| 1796590700956_s3qh4 | 363 | 2 | $6.541043 | completed | 0 | True | completed | UNKNOWN | execution:completed |
| 1796533808263_qste1 | 335 | 1 | $6.312382 | completed | 0 | True | completed | UNKNOWN | execution:completed |
| 1796593574764_apr31 | 319 | 3 | $4.779667 | completed | 0 | True | completed | UNKNOWN | execution:completed |
| 1796687007803_mr74v | 299 | 6 | $4.606838 | cancelled | 0 | True | completed | UNKNOWN | execution:cancelled |
| 1796495264234_zu6tv | 251 | 1 | $4.325163 | failed | 1 | False | None | UNKNOWN | execution:failed |
| 1796689989154_zrce1 | 277 | 3 | $3.794797 | completed | 0 | True | completed | UNKNOWN | execution:completed |
| 1796625478499_86jo5 | 243 | 6 | $3.033887 | completed | 0 | True | completed | UNKNOWN | execution:completed |
| 1796683953762_7zbad | 212 | 3 | $2.662854 | completed | 0 | True | completed | UNKNOWN | execution:completed |
| 1796692808257_wkfz3 | 212 | 2 | $2.627279 | completed | 0 | True | completed | UNKNOWN | execution:completed |
| 1796629111260_5pjp3 | 188 | 2 | $2.325197 | completed | 0 | True | completed | UNKNOWN | execution:completed |

> The two `execution:cancelled` sessions are the headline semantic correction: the original
> analyzer turned `exitCode === 0` into `completed` and reported both as successful. Exit code
> is a PROCESS status and never an engineering verdict, so `verifiedEngineeringOutcome` is
> `UNKNOWN` for every session rather than fabricated.

## Declared unavailable (not zero)

- **cost.actualUsd** — no invoiced provider bill is present in any captured surface; clineUsage.totalCost is a catalog-priced estimate
- **timeToFirstDecisiveEvidence** — no persisted marker records when evidence became decisive; deriving it from message order would invent a causal identity
- **timeToLastAcceptedVerification** — verification acceptance lives in work-ledger item state, not in a per-session timestamped stream
- **postVerificationExecutionTail** — requires timeToLastAcceptedVerification, which the captured surfaces do not timestamp per session
- **twl.cumulativeChargedRounds** — the persisted work-ledger snapshot records `quantum.roundsUsed` for the CURRENT quantum only, and the kernel resets that counter to 0 on every quantum expiry (see apps/vscode/src/sdk/task-work-ledger/session-host.ts), so no persisted surface carries a cumulative charged-round total; per-ITEM `renewalCount` / `expiryCount` / `yieldCount` ARE persisted, but they are item-scoped and are never added up as a session round total
- **twl.roundsChargedToOwner** — the snapshot carries the quantum counter but not which item was charged for each round, so rounds cannot be attributed to an obligation offline
- **commandTerminalOutcome** — command text and tool results ARE persisted in the session messages and join to their tool_use EXACTLY by tool_use_id, but they are not joined to the CHARGED attempt: that join is the heuristic fingerprint correlation. The result envelope also carries `is_error` rather than a uniform process exit code, so `COMMAND_EXECUTION_PROXY` states that a command ran and nothing about whether it verified anything
- **outcome.verifiedEngineeringOutcome** — no captured surface records a verification verdict joined to the session; a zero exit code is a process status, not an engineering verdict, so success is not claimed
- **wallTime.interAttemptGapComposition** — inter-attempt gaps mix tool execution, operator latency, harness waiting and retry backoff; captured surfaces do not attribute gap time to any of them
