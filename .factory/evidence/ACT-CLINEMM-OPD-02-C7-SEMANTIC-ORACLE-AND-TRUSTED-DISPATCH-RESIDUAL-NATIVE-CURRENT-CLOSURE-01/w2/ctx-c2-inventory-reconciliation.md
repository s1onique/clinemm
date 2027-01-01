# ACT-CLINEMM-OPD-02-C7 W2 item 3 — CTX-C2 INVENTORY RECONCILIATION

Observed subject: `HEAD 6a84a4c7b0bc8d74d05b34cc3e2c1d1d5affbb64`, worktree clean
(`git status --short` empty) at the time of these observations.
Every count below was OBSERVED, not assumed; historical numbers are labelled as
historical and never restated as fresh execution.

## 1. Where the historical figures actually come from (verbatim anchors)

`OPD-02-C1` REPORT (`.factory/evidence/ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01/REPORT.md`):

- `:55` — "CTX-01-C1 owning commands conserved: `apps/vscode` 4 files / **58 passed**;
  `sdk/packages/core` `runtime-event-adapter.ctx01-c1-bridge` **5 passed**;
  webview `contextAccountingFooter.c1` **4 passed**." → **58 + 5 + 4**.
- `:51` — "Affected incumbent pause/TWL regressions (pause-occurrence-authority,
  authoritative-pause-reason-projection, pause-terminal-application-authority,
  TWL connected-pause C4): **4 files / 29 passed (29)**, exit 0." → **affected 29**.
- `:49` — incumbent OPD-02 route (`vitest.config.opd02.ts`) 2 files / 24 passed.
- `:109` — "The **21 committed `opd02_m*.dfy` adverse modules are a distinct
  roster**" → this is a PROOF-MUTANT roster, NOT a test inventory.

## 2. Actual rediscovery by execution on this subject

| Group | Files | Observed | Exit | Raw |
| --- | --- | --- | --- | --- |
| CTX-01-C1 owning, `apps/vscode` | 4 | **58 passed** (7 + 33 + 16 + 2) | 0 | `w2/ctx-c1-owning-raw.txt` |
| Affected pause/TWL regressions | 4 | **29 passed** (7 + 8 + 12 + 2) | 0 | `w2/affected-inventory-raw.txt` |
| CTX-C2 `apps/vscode` suites | 4 | **19 passed** (4 + 10 + 3 + 2) | 0 | `w2/ctx-c2-suites-raw.txt` |
| C1 route, FROZEN `vitest.config.opd02c1.ts` | 2 | **3 failed / 5 passed** | 1 | `w2/ctx-c1-frozen-route-observed-5-of-8-raw.txt` |
| C1 route, C7 successor `vitest.config.opd02c7c1.ts` | 2 | **8 passed** | 0 | `w2/ctx-c1-successor-route-8-of-8-raw.txt` |
| core bridge (`sdk/packages/core`) | 1 | NOT re-executed (shell refused, `authority_not_established`) | — | historical only |
| webview `contextAccountingFooter.c1` | 1 | NOT re-executed (same) | — | historical only |

Per-file counts observed for the CTX-01-C1 owning group:
`context-accounting-c1-bridge.test.ts` 7, `context-accounting-c1-conservation.test.ts` 33,
`context-accounting-report.test.ts` 16, `context-accounting-task-footer.integration.test.ts` 2.
The three refused shell attempts are recorded as a tool-refusal limitation, not as
a defect and not as a passing run; the historical raw logs
(`.../OPD-02-C1.../w1/ctx-c1-core-bridge-after-sdk-rebuild.log`,
`ctx-c1-webview-after-sdk-rebuild.log`) remain historical precedent only.

## 3. CTX-C2 composed-phase admissibility — DECISIVE FINDING

The historical composed campaign receipt
`ACT-CLINEMM-CTX-01-C2-.../C2-FORMAL/campaign3/campaign-receipt.json` records
**26 `sourceInputs.before`** entries. Comparing those recorded digests against the
CURRENT committed bytes: **18 MATCH / 8 MISMATCH**.

| Drifted input | recorded | current |
| --- | --- | --- |
| `tools/formal-verification/verification/ctx01c1.mutation-campaign.ts` | `3572178a3e5f` | `8734bf6d5de5` |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | `6c72c2e1cd03` | `0d88673eac0c` |
| `apps/vscode/src/shared/ExtensionMessage.ts` | `c0ccaf7da6f3` | `e4477f3beb6d` |
| `sdk/packages/agents/src/agent-runtime.ts` | `f021c8d0cdef` | `e9bf7c420010` |
| `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts` | `d9a2437cedeb` | `ad527b55ea64` |
| `sdk/packages/shared/src/agent.ts` | `208eff99548c` | `59d93d9bbf7c` |
| `sdk/packages/shared/src/agents/types.ts` | `b8c550c2e805` | `a017b4c2c718` |
| `tools/formal-verification/verification/ctx01c2.composed.campaign.ts` | `3d03e1744a86` | `36b33043d15b` |

**Conclusion: the historical CTX-C2 composed phase evidence is NOT admissible for
the current closure** — the exact current source closure is NOT verified for that
receipt, so it is conserved as historical provenance only.

The CTX-C2 model/harness/correspondence files themselves ARE byte-identical to the
historical closure: `ctx01c2.bounded-lifecycle.dfy` `1a6d84d17b26…`,
`ctx01c2.correspondence-harness.dfy` `976227b648a1…`,
`ctx01c2.correspondence.ts` `231b7e5e31ae…`,
`ctx01c2.mutation-campaign.ts` `5d67e6b67d1e…`.

Historical correspondence result (for reference only): registeredCases 13,
registeredRows 37, oracleRows 37, productionRows 37, exactMatches 37,
`CORRESPONDENCE: PASS`.

### Fresh re-execution attempt (recorded honestly)

A fresh `ctx01c2.composed.campaign.ts` run was launched on the committed subject
(`--ref 6a84a4c7b0bc8d74d05b34cc3e2c1d1d5affbb64`, `--out-dir /tmp/c7-clinemm/w2-c2-campaign`)
under the pinned nix toolchain (observed: dafny 4.11.0, z3 4.16.0, node v22.22.3).
Outcome: the run was **terminated at the 600 s containment deadline**
(job `cmd_myd6emhycwzmdrtu`, state `containment_failed`, SIGTERM) and produced
**zero artifacts** (the output directory is empty; the raw log ends at the pinned
toolchain banner). This is an execution-containment limit — **not a PASS and not a
semantic result**, and it is NOT counted toward any formal or correspondence claim.

## 4. Explicit ID mapping — affected 29 (all conserved, none dropped)

`pause-occurrence-authority.opd01c1.test.ts` (7):
1. same-session successive run: Run B (no applicable evidence) must NOT inherit Run A's stagnation cause
2. split fields across two run_abort_requested events must NOT compose into a stagnation tuple
3. C1.2: same-session Run B with its OWN valid stagnation cause projects B's detail, not A's
4. C1.5: accepted operator interruption positive control projects 'Paused manually'
5. C1.4: no retained evidence (disabled/absent) fails closed to unavailable
6. C1.6: a duplicate re-commit of the SAME resumable pause preserves the accepted cause
7. C1.11: invalid bounded counts (non-integral/negative) are rejected, never fabricated or rounded

`authoritative-pause-reason-projection.opd01.test.ts` (8):
8. R2: an APPLIED stagnation stop projects 'Paused due to stagnation' on BOTH surfaces, with the budgets distinct
9. R1: an accepted operator interruption projects 'Paused manually' with NO fabricated stagnation detail
10. R3: an abort REQUEST that was never applied does NOT label the state as confirmed stagnation
11. R3/R6: a FOREIGN session's applied stop never attributes its cause to this session's pause
12. R4: a legacy resumable state with no reason renders the truthful fallback and does not crash
13. R5: resume then a new stop — the old pause never leaks and the new cause wins
14. R7: completion, failure, approval and streaming are never reclassified as paused
15. R6: a late duplicate resumable write is idempotent and a stale projection cannot overwrite a newer phase

`pause-terminal-application-authority.opd01c2.test.ts` (12):
16. E1: unconsumed A retained; B interrupted with NO B application => no A cause
17. E3: applied stagnation positive control (incident-shaped accounting: 5/5, 2/2, 3/4)
18. E2: consumed A retained; B has its OWN applied stop => B's cause and detail only
19. E4a: a REQUEST that did not win the application establishes no cause (status failed)
20. E4b: a REQUEST whose terminal outcome is `requested`/`not_applied` establishes no cause
21. E4c: split fields across two requests cannot compose
22. E5: missing expected occurrence, foreign run/session, ambiguity => unavailable
23. E6: accepted operator interruption is positive; a non-operator writer cannot invent it
24. E7a: duplicate of the SAME accepted application is idempotent for its explanation
25. E7b: same phase is NOT the same occurrence — a new interruption in the same resumable phase gets no old cause
26. E7c: a resumed execution clears the pause explanation; the newest accepted state wins
27. E10: invalid bounded counts are rejected (absent), never rounded or fabricated

`task-work-ledger.twl-tac01-c4.r03.connected-pause.c4.test.ts` (2):
28. E08: real ingress + real runtime + real gate termination -> truthful abort -> applied stop retained -> pause cause
29. E09: requested-only, unknown/stale/foreign identity and wrong writer resolve to unavailable; operator interruption stays conclusive

## 5. "29 vs 21" — the reconciliation, stated without inflation

- The affected inventory on this subject is **29 tests in 4 files** (observed, exit 0).
  It matches the historical 29 exactly; the historical figure is not a phantom.
- **No 21-test affected inventory exists in the evidence.** The historical composed
  campaign receipt contains **0** occurrences of the standalone number 29. The only
  **21** figure this reconciliation could locate in the CTX/OPD evidence corpus is
  the **21 committed `opd02_m*.dfy` adverse proof modules** (`OPD-02-C1` REPORT `:109`),
  which is a distinct PROOF-mutant roster and is explicitly NOT a test inventory.
- Therefore: **no 29/29 claim is made from any 21/21 run.** The 21 adverse modules are
  mapped to their own roster and are counted nowhere in the test inventory.

## 6. Conserved / new / superseded / out-of-scope

| Class | Inventory | Evidence |
| --- | --- | --- |
| CONSERVED (re-executed, identical) | affected 4 files / 29; CTX-C1 owning `apps/vscode` 4 files / 58; CTX-C2 `apps/vscode` suites 4 files / 19 | section 2 raws |
| NEW (C7) | C7 C1 successor witness 3 IDs (plus the 5 frozen BCB/ART IDs) = 8 actual IDs | `w2/ctx-c1-successor-route-8-of-8-raw.txt` |
| SUPERSEDED | none | — |
| OUT-OF-SCOPE / NOT RE-EXECUTED | core bridge (5) and webview footer (4) — shell authority refusals this pass; historical logs cited as precedent only | — |
| NOT ADMISSIBLE (stale closure) | historical CTX-C2 composed campaign phases | section 3 drift table |
| ATTEMPTED, NOT ESTABLISHED | fresh CTX-C2 composed campaign (containment deadline) | job `cmd_myd6emhycwzmdrtu` |

No production file, no existing Dafny model and no TWL file was modified by this
reconciliation; no frozen predecessor evidence was edited.

