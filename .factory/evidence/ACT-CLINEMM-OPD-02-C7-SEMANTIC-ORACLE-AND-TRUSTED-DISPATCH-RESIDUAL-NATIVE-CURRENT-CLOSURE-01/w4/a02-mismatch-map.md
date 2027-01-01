# ACT-CLINEMM-OPD-02-C7 W4 — A02 MISMATCH MAP (rediscovered on the current committed subject)

A02 verdict REDISCOVERED BY EXECUTION (not assumed): `A02_OK=false`,
`A02_CHECKED=56`, `A02_MISSING=0`, `A02_EXTRA=0`, `A02_DUPLICATE=0`,
`A02_MALFORMED=0`, `A02_MISSINGFILES=0`, **`A02_MISMATCHES=9`**.
Raw: `w4/a02-rediscovered-current-9-mismatches-raw.txt`; probe: `w4/a02-probe.ts`.

The nine subjects are the historical nine. Each row below records the manifest
EXPECTED digest (the frozen C5-C5 authority), the ACTUAL current digest, the
committed change whose bytes produced the current digest (`git log -1 --format`
on the path — observed, not inferred), and the conservation witness that
survives on the current subject.

| # | Subject key | Path | expected → actual | committed change that produced the current bytes | conservation witness (executed) |
| --- | --- | --- | --- | --- | --- |
| 1 | production:SdkController | apps/vscode/src/sdk/SdkController.ts | `74971fc505170d97` → `cdd423c590613b19` | `83e093c33` OPD-03-C3 W2c — durable terminal disposition + HOST Resume guard | OPD02 route 24/24, C3 route 6/6 |
| 2 | production:agent-runtime | sdk/packages/agents/src/agent-runtime.ts | `b0b365442da9a362` → `e9bf7c420010992c` | `7f2c25c44` OPD-03-C3 — I11 fault fail-closed + I12 bounded owner-bound reconciliation; runtime_hook applied-stop carrier | C1 integrated successor 8/8, CTX C1 58 |
| 3 | production:message-translator | apps/vscode/src/sdk/message-translator.ts | `d0852183bb4303f0` → `7ea5dc81dd513ce6` | `c5dbc3b8e` OPD-03-C3 W2a P0-A — trace-independent applied-stop authority | OPD02 route 24/24 |
| 4 | production:pause-reason | apps/vscode/src/shared/pause-reason.ts | `2a8bacba1adfa7c3` → `9e8fb3a5fafce4ec` | `519eba85c` OPD-02 — total typed pause authority (Elm kernel + strict bridge + atomic commit) | C7 roster 137/137 baseline fields, C7-semantic 12/12 |
| 5 | production:runtime-event-adapter | sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts | `bee114990d48d297` → `ad527b55ea648ab7` | `c5dbc3b8e` OPD-03-C3 W2a P0-A — trace-independent applied-stop authority | CTX-C1 core bridge (historical), C7 baseline |
| 6 | production:sdk-session-event-coordinator | apps/vscode/src/sdk/sdk-session-event-coordinator.ts | `33b276c09f9af540` → `0d88673eac0c7521` | `d495d9cc6` OPD-03-C3 — scope the strict applied-stop evidence policy to the lifecycle route (fixes 15 incumbent OPD-01 regressions) | C1 integrated successor 8/8 (accepted runtime-start route), CTX C1 58 |
| 7 | production:turn-abort-origin | apps/vscode/src/sdk/turn-abort-origin.ts | `3a29d52cfb8170c5` → `c144a37e3703c444` | `d495d9cc6` OPD-03-C3 — same change as row 6 | OPD02 route 24/24, C3 route 6/6 |
| 8 | production:turn-state-tracker | apps/vscode/src/sdk/turn-state-tracker.ts | `ad4499ac164e65e1` → `91738f7d8a844e54` | `01d5e9c4a` feat(opd-03-c1) — terminal non-success lifecycle cutover for applied completion dead ends | C1 successor BCB/ART 5 (frozen, conserved), C4 route 9/9 |
| 9 | production:turn-state-writer-provenance | apps/vscode/src/shared/turn-state-writer-provenance.ts | `be4e52e6d0c192cb` → `5ea0a78ce9ca7703` | `aba817e53` OPD-03-C3 W2b — ordered finalization: nonterminal finalizing before the terminal commit | OPD02 route 24/24, C7 wrapper-publication 9/9 |

## Cross-checks (independent agreement, not assumption)

Three of the actual digests agree with the drift independently observed during
W3 while comparing the stale historical CTX-C2 campaign closure against current
bytes: `agent-runtime` `e9bf7c42…`, `runtime-event-adapter` `ad527b55…`,
`sdk-session-event-coordinator` `0d88673e…`. Two independent observations agree.

## What the engine currently expects (from the gate source, observed)

`tools/formal-verification/gate/kernels.ts:3458-3600` binds `OPD_TARGET`
(`targetId: opd01-canonical-adversarial-gate`) to the FROZEN C5-C5 manifest
`opd01c5c5.correspondence.manifest.json`, the frozen models c3c3 / c8 / c5c5 /
c10 / c13 with their pinned sha256 and verified counts (70 / 32 / 61 / 22 / 9),
the oracle `opd01c3c3.oracle.ts` (`25cbe6ac…`), driver
`opd01c5.formal-verify.ts`, roster `opd01c5.witness.roster.ts`, admission
`opd01c5.source-admission.ts`, AFV route `apps/vscode/vitest.config.opd01c3c9.ts`,
25 mutant ids, forbidTokens (assume / axiom / {:verify false} / {:axiom} /
decreases *), `expectedCorpRows 27`, `expectedSeamWitnesses 33`, and the
correspondence gate markers `OPD_C5_CORRESPONDENCE=PASS` and `A02_MISMATCHES=0`.

Because the engine still expects the frozen C5-C5 manifest, a **versioned C7
successor admission/registration** is required — exactly as the ACT states — and
the native route must consume the SAME W1b C7 dispatcher rather than reading the
local GREEN or calling the older C4 route.

## No production change

No production file was modified by this mapping. The nine mismatches are the
result of already-committed integrated OPD-02 / OPD-03 changes; adjudicating them
is a qualification act, not a production repair.
