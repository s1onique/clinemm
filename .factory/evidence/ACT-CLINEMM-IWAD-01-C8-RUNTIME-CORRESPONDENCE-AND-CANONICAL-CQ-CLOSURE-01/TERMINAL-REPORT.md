# Terminal report — ACT-CLINEMM-IWAD-01-C8

**Disposition: D2 — IWAD01_C8_BOUNDED_RESIDUAL_QUALIFICATION_GAP**

Qualification-only. PRODUCTION_DELTA = NONE. Qualification class: SOURCE only.

## Repository identities
- ENTRY_HEAD `d05b59d21d1b0f37ed375b19029dd452cdf29442`, ENTRY_TREE `edc82438fdd3f7a0db395f566fb89199fdc820b5`, branch `main`, origin `git@github.com:s1onique/clinemm.git`.
- Entry working tree clean; protected stash `stash@{0}` SEP01-baseline-vscode preserved untouched.
- C7 anchor `923f22c2` present (tree `5cf6f8cd…`); HEAD is a same-message sibling (merge-base = C6 `e81bac8c7`); tree diff touches only 45 unrelated AA-05-32 files. C7 evidence SHA256SUMS verified OK. Frozen production hashes re-measured byte-identical (session-host.ts bef2fdbc…, Transition.elm 97299c1c…, Domain.elm 7bd68743…).

## Executed on the exact current subject (bun 1.4.4, dafny 4.11.0, node 26.0.0)

### W1 — real-seam F4 RECEIVING witness (EXECUTED, GREEN 6/6)
`apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c8-runtime-correspondence.test.ts`
(real resolver → real identity → real coordinator/compiled Elm kernel → real round feed → production `ensureInitialWorkAllocation` → transparently observed `coordinator.selectItem(runtimeOwnedScheduling)`; real `AgentRuntime` + `beforeModel`/`beforeTool`; real `inspect_git`; ONLY model transport scripted; observer forwards verbatim and is restored in `finally`).

Observed receiving rows (emitted `w1-runtime-rows.json`, `DECLARED_ROSTER` = R-F4A-P1, R-F4A-P2, R-F4C-bind, R-F4D-owned, R-N1, R-N2):
- R-F4A-P1 / R-F4A-P2: returnedOutcome `{kind committed, effect persist_snapshot, owner root, revision 2, transitionId SESSION:2:select_item}` equals independentReadback `{owner root, revision 2, same transitionId}` (fresh commit rev 1→2); hostAllocationCommitsAtFirstDispatch 1 (unchanged after run) → AT MOST ONCE; modelSelectProposals/modelBreakdownProposals 0; owner root at first provider dispatch; `inspect_git` admitted with owner root; 1 executor entry; charged `:turn:1`/`:turn:2`; ownerlessRounds 0.
- R-F4C-bind: real binding `{sessionId, taskId, activation 1, runId run_*, round 1}`; returned transitionId binds the session; readback agrees.
- R-F4D-owned (pre-owned): beforeStateGenuineInitial false, 0 host commits, no returnedOutcome/readback (no new credit), owner conserved root, admitted.
- R-N1 / R-N2 (IWAD OFF): owner null at dispatch, 0 host commits, `inspect_git` denied ownerless, 0 executor entries, charged 0, ownerlessRounds 2.

### W3 — formal + mutants + correspondence (EXECUTED)
- `dafny verify iwad01c7.commit-identity-binding.dfy` (includes C6): EXIT 0 — **22 verified, 0 errors** (`c8-c7-verify.log`).
- `dafny audit` on the C7 model: EXIT 0 — **0 findings** (`c8-c7-audit.log`).
- Compiled C7 mutant harness (dafny build --target:js, 5 verified/0) then `iwad01c7.mutant-analysis.ts` → **ALL_KILLED 3/3** (M7a/M7b/M7c), f4OracleRowCount 10, positiveIntact true (`w2-c7-mutant-receipt.json`).
- Compiled C6 mutant harness (2 verified/0) then `iwad01c6.mutant-analysis.ts` → **ALL_KILLED 7/7** (M1–M7), denominators separate (`w2-c6-mutant-receipt.json`, `c8-c6-mut-rows.txt`).
- C7 correspondence-admission comparator baseline over frozen C6 corpora (measured 15 + supplemental 10): GREEN, measuredRowCount 15, supplementalRowCount 10, errorCount 0 (`w2-correspondence-baseline-receipt.json`).

### Source gates (EXECUTED)
- `verify:repository-hygiene` → **PASS** (28621 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths).
- Extension `check-types` (protos + tsc + compat + webview) → **EXIT 0** (`c8-checktypes.log`).

## Remaining precise gap (NOT executed) — why D2, not D1
1. **R-F4B-refusal / R-F4B-repeat and R-F4C stale/foreign/cancel runtime controls** not captured: the declared runtime roster covers F4A-P1/P2, F4C-bind, F4D-owned, N1/N2, but not a reachable host-side refusal/latch row, same-bound redelivery/subsequent-round, or the independent-bound stale/foreign/cancel negative controls.
2. **Compiled executable runtime-row adapter** feeding the measured runtime rows (before-state, expected binding, proposed selection, disposition, returned/readback receipt) into the verified `EnsureInitialC7` was not built/run (the C6/C7 correspondence executed the frozen C6 corpora + C7 model F4 rows, not a runtime-row population).
3. **Q03–Q12** exact-source coverage map not built/executed in this ACT (C4 baseline 31/31 and C5 reachable-history retained but not re-executed/mapped here).
4. **Canonical CQ registration (W3.5):** no IWAD subject registered in `tools/formal-verification/status` (registrations/accepted-receipts.index/campaign runner); `freshness-status --strict --require <iwad>` CURRENT not obtained, no accepted receipt.
5. **Full lint** and **full `test:vitest`** not executed (focused runs only).
6. **Evidence seal / commit** of the C8 qualification-only bytes.

No production defect was demonstrated; no HALT. Historical incident effective IWAD bit remains UNAVAILABLE_FROM_TRACE. Artifact build/install/extension launch/live dogfood remain NOT_EXECUTED (operator-owned).
