# ACT-CLINEMM-TDP-03-C8 — Frozen-Subject Executable Qualification Closure

- ACT_ID: ACT-CLINEMM-TDP-03-C8-FROZEN-SUBJECT-EXECUTABLE-QUALIFICATION-CLOSURE-01
- Parent: ACT-CLINEMM-TDP-03-C7-VERSIONED-ECONOMICS-AND-COMPOSED-CAPTURE-CLOSURE-01
- TERMINAL_DISPOSITION: **D2 TDP03_C8_EXECUTABLE_QUALIFICATION_PARTIAL**
- TDP03_OVERALL: frozen production/proof subject conserved (one narrow RED/GREEN frozen exception); W1/W2 witnesses executed GREEN on the real host/capture/export/ZIP; the full D1 Q01–Q09 acceptance is NOT complete in this cycle.
- ENTRY_HEAD: 7b5cb9c1755744c62129196844ab457d3957e0d0
- ENTRY_TREE: 3eed63698e4c2d15fa060dec6b81852920584b4d
- SUBJECT_HEAD: 7b5cb9c1755744c62129196844ab457d3957e0d0
- SUBJECT_TREE: 3eed63698e4c2d15fa060dec6b81852920584b4d
- LIVE_QUALIFICATION: PENDING_OPERATOR
- PUSH_RELEASE_VSIX_GUI_LIVE_EXECUTION: NOT_PERFORMED

## 1. Custody and frozen subject

- Repository `s1onique/clinemm`, branch `main`, single worktree, clean tracked status at entry, protected stash preserved, no active git operation.
- C7 evidence root present (REPORT.md, manifest.json, SHA256SUMS, receipts).
- Frozen blobs verified byte-identical to the C7 inventory:
  - `dispatch-attribution.ts` = d619eb2242442442c41c8f9fcaa5ee37c739669b (UNCHANGED)
  - `dispatch-attribution-runtime.ts` = 327f89dd830b9cca074f2f54855118e8523ba5ef (UNCHANGED)
  - `allocation-evidence.ts` = f86fde9e73f2aa66ded6aae0f907672990f02077 (UNCHANGED)
  - `tdp03.dispatch-attribution.dfy` = 556a4095ce7058322faec18420897e003fa0b39f (UNCHANGED)
  - `session-host.ts` = d26755f4… -> **c19a816f7a9d7df82f63fe443f72aaabbc2fed90** (FROZEN EXCEPTION)

## 2. Frozen exception — RED/GREEN (mutation isolation)

- RED (reproduced): a test-local consumer mutated a captured nested retained `attemptEconomics` value (`knownSubtotal` 10 → 999); a subsequent recapture returned 999 — the retained cache was corrupted because the retained path served `retained.record` by reference (`session-host.ts:2347`).
- Repair (narrow): `deepFreezeRetainedRecord()` deep-freezes the retained pair's record at retention (`retainLastAttemptEconomics`). A mutation attempt is refused; the retained pair, recapture and ZIP stay unchanged.
- GREEN: `tdp03c8` W2 mutation-isolation witness passes; 13-file TDP-03 run 103/103 GREEN.

## 3. SDK artifact identity

- `@cline/agents` resolves via `apps/vscode/node_modules/@cline/agents` → `sdk/packages/agents`, entry `dist/index.js`.
- Rebuilt with `cd sdk/packages/agents && bun run build` (exit 0) from committed source; `dist/index.js` sha256 `61f400a6ff1440cbf85287c3b00e7c37d670175becb8603adf49ed1cb87d3b56`, 301360 bytes, identical before/after rebuild (deterministic). dist is gitignored (no tracked delta).

## 4. W1 — executes over the real host / capture / export / ZIP (SYNTHETIC_REAL)

All assertions read `evidence-twl-allocation.jsonl` from the real ZIP produced by real manual capture + real operator export + real ZIP writer.

| Witness | Result |
|---|---|
| Baseline v2 | GREEN — input 10 vs 100 (diff 90), output 5, cacheRead 2, cacheWrite 1; normalization `complete_prompt_tokens_including_cache_read_subset`; schemaVersion 2; populationBasis certified; comparable denominator |
| Mixed retry (real SDK retry) | GREEN — eligible 2 / known 1 / unknown 1 / subtotal 10 / partial; `unknownReasons.attempt_usage_absent=1`; provider_reported semantics; ownerRef present |
| Mixed cert (one logical prep, two submissions) | GREEN — eligible 2 / known 1 / unknown 1 / subtotal 10 |
| Adapter loss | GREEN — 35 submissions → `attemptObservationDrops=3`; coverage not complete |
| Unknown conservation | GREEN — usage-less submitted attempt is UNKNOWN (knownCount 0, unknownCount 1, partial), never zero |

## 5. W2 — scope/cut, timing, noninterference (REAL_PRODUCTION_SEAM)

| Witness | Result |
|---|---|
| Mutation isolation | GREEN (after frozen-exception repair) |
| Timing | GREEN — first-accepted interval (100→140, delta 40), replay stable (not 900), 2-attempt invocation has no logical terminal, missing endpoint explicit unknown |
| Noninterference | GREEN — normal/absent/throwing: provider cardinality 1, identical committed revision, activeItemId, chargedRounds |

## 6. Q06 export budget / exact UTF-8

- GREEN — emitted `attemptEconomics` subrecord within 8192 exact UTF-8 bytes; ASCII-only (no multibyte structural canary); `exactUtf8ByteLength` counts multibyte; tight budget 700 omits metrics; budget 10 → typed absence.

## 7. Q matrix (honest partial)

| Gate | Result |
|---|---|
| Q01 | PARTIAL — artifact/source binding + production composition established; real-ZIP dispatch witnesses GREEN |
| Q02 | PARTIAL — mixed/retry/unknown/certification GREEN |
| Q03 | PARTIAL — adapter loss scoped GREEN; retained/live scope+cut covered by predecessor C7 (in 13-file run) |
| Q04 | PARTIAL — real ZIP numeric + mixed population GREEN |
| Q05 | PARTIAL — controlled monotonic timing GREEN |
| Q06 | PARTIAL — real ZIP UTF-8 budget + multibyte + min-envelope GREEN (partial: no raw member-level SHA manifest) |
| Q07 | PARTIAL — new schema v2 via real ZIP GREEN; legacy v1 real-ZIP reader NOT newly re-executed in C8 |
| Q08 | PARTIAL — normal/absent/throwing noninterference GREEN |
| Q09 | PARTIAL — Dafny unchanged 106/0 re-verified; explicit TS↔Dafny + captured/exported correspondence document NOT authored |

## 8. Gates (executed on this subject)

- `cd apps/vscode && bun run check-types` — exit 0.
- `bun factory/scripts/check-repository-hygiene.ts` — PASS (exit 0).
- scoped `biome lint` (tdp03c8 + session-host.ts) — exit 0.
- `git diff --check` — exit 0.
- TDP-03 C1–C8 (13 files, including restored C1 discriminator + C3 composition) — 103 passed, exit 0.
- Canonical regressions (TEL-03 / evolution-timeline / export / CE, 9 files) — 48 passed, exit 0.
- `dafny verify tdp03.dispatch-attribution.dfy` — Dafny 4.11.0, **106 verified, 0 errors**, exit 0 (FORMAL_QUALIFICATION=PROVED_ABSTRACT_CONTRACT).

## 9. Exact reopen condition

Complete the Q09 TS↔Dafny + real captured/exported correspondence mapping, re-execute the Q07 legacy v1 real-ZIP reader, capture member-level artifact hashes, then re-run the frozen-subject Q01–Q09 matrix on committed SUBJECT_HEAD.

