# ACT-CLINEMM-CTX-01-C2 — C2-RED FROZEN ROSTER (admission, preimage, RED witnesses)

Date: 2026-12-31
Admitted checkout: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth

## Custody (observed, read-only git)

| Fact | Observed |
| --- | --- |
| root | /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth |
| HEAD | 4dbb6f256fb304813d53dcbea107bb2e6501211f |
| tree | 1629dbc0dd4c621c18048833fd27eedb9da25655 |
| branch | main |
| origin | git@github.com:s1onique/clinemm.git |
| stashes | stash@{0}: On main: SEP01-baseline-vscode (PRESERVED, untouched) |
| in-progress markers | none (no MERGE_HEAD/REBASE/CHERRY_PICK/BISECT/index.lock) |
| worktrees | primary + 4 prunable historical (untouched) |

Lineage: integrated C1 source `900f3713c547d48e5a9238c7c87b13373f6b9df7` IS an
ancestor of HEAD; C1 evidence-only report `cae266f88de040b3e4ec9c1653e4d4dcb139acfe`
IS an ancestor of HEAD. HEAD carries `4dbb6f256` — the C2 bounded
lifetime/coverage/capacity repair commit itself.

## Toolchain (resolved, not pinned)

| Tool | Identity |
| --- | --- |
| bun | /opt/homebrew/bin/bun 1.3.14 (same version the independent reviewer used) |
| node | /opt/homebrew/bin/node v26.0.0 |
| dafny | /run/current-system/sw/bin/dafny 4.11.0 |

## Tracked working-tree delta at admission

`apps/vscode/src/shared/ExtensionMessage.ts` — modifies ONE line
(`ClineContextAccountingSnapshot.reportedInput.coverage`) to admit `"partial"`.
This is IN-SCOPE C2 work (D04/D05 truthful expenditure coverage) required by the
already-committed production projection in `context-accounting-report.ts`, which
emits `reportedInputCoverage: "available" | "partial" | "unavailable"`.
It is NOT unexpected foreign dirt; it is preserved and carried forward.
Untracked: `tools/formal-verification/verification/ctx01c2.correspondence-harness.dfy`
(in-scope C2 harness, preserved).

## Frozen preimage identities

| Role | Path | SHA-256 |
| --- | --- | --- |
| C1 preimage accumulator (executed RED) | evidence/context-accounting-report.c1-preimage.ts (= git show 900f3713c:apps/vscode/src/sdk/context-accounting-report.ts) | aead6eb57bdd3447e37908aba80b6d27c0b7d75aa4c27e9585f683accb5ac4fd |
| C1 preimage runtime producer | evidence/agent-runtime.c1-preimage.ts (= git show 900f3713c:sdk/packages/agents/src/agent-runtime.ts) | c087fc517eda9d2aedc490c96502825944fee4e721b462e83e2b75b0dd4e99de |
| Repaired accumulator (HEAD) | apps/vscode/src/sdk/context-accounting-report.ts | 76abd6ef1b8019166b95b0b0180d49c3ead009084ee422ea6c794eb9fd2b7901 |
| Repaired coordinator | apps/vscode/src/sdk/sdk-session-event-coordinator.ts | 91516f9c8a288368884886e24f39482030cab8d9afed6292eb70c09195840dbe |
| Repaired runtime producer (HEAD) | sdk/packages/agents/src/agent-runtime.ts | 6afa92194145414b937ba51644f4bfd7a14a5f11f50d7b8b9dd546696e247336 |
| Event adapter | sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts | 1537dc103cab17d89ba951ac71382599ec6be7bdabc56a9417e52229ead4c513 |
| Shared message types (with the in-scope delta) | apps/vscode/src/shared/ExtensionMessage.ts | 6fcfefea066fd17da2cf72e38c1a4ac3227fc8fecf73e2fd6dae09c1c27f1e7f |
| C2 bounded model | tools/formal-verification/verification/ctx01c2.bounded-lifecycle.dfy | b840207cf40edb451a45d2bcaa1144d06aecbd7a2cb1de27fb326ab7fd0174f2 |
| C2 correspondence harness | tools/formal-verification/verification/ctx01c2.correspondence-harness.dfy | a2a5261d668c005eb45ca41a60bb873b2484bf20c74646e2167920eda69ab8e7 |

## Frozen D01–D06 witness roster (REAL_PRODUCTION_SEAM, synthetic input)

Class: REAL_PRODUCTION_SEAM reducer/API probes with SYNTHETIC input. NOT a live
provider/UI measurement. Probe binds the frozen reviewer occupancy authority
K = {state:"single", attemptCount:1, value:90}, effectiveCapacity 500.

| ID | Preimage (C1) observed | Repaired (HEAD) observed | Discriminator |
| --- | --- | --- | --- |
| D01 | closed incarnation republished input 100 -> 999, coverage complete | coverage unavailable, inclusiveTotal null | reopenedToLateValue true -> false |
| D02 | evicted live scope reset to complete with input 999 | coverage partial, inputCoverage partial | resetComplete true -> false |
| D03 | overall complete with unidentified delivery | overall partial | unidentified delivery no longer complete |
| D04 | complete, reportedInput available, inclusiveTotal 100 | reportedInput coverage partial | missing final observation |
| D05 | complete, inclusiveTotal 5000 (max of a 5000 -> 10 sequence) | reportedInput coverage partial | no exact max of decreasing sequence |
| D06 | producer supplies NO denominator (effectiveCapacity undefined) | producer supplies effectiveCapacity 500 | producerSuppliesDenominator false -> true |

Protocol detail: D01 actually exceeds BOTH bounded caches (1,025 cut subjects,
terminal snapshots bound 256, retired identities bound 1,024). D02 actually
exhausts the live-registry bound (1,100 concurrent live scopes against bound 64)
with the original subject still live.

## Executed regression baseline on the admitted subject

`bunx vitest run` over the six CTX suites in apps/vscode:
6 files passed, 73 tests passed, 0 failed.
