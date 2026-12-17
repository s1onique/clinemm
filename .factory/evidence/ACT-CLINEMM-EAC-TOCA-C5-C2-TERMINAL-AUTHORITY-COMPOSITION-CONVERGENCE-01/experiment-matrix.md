# ACT-CLINEMM-EAC-TOCA-C5-C2 — Experiment Matrix

Qualification subject: HEAD `448ee6f2eb9ab08f75b41d4be51de1c501afe5d8` / tree `420a0e71a8f79bed203e46f204e52c582dd29713`
Evidence class: REAL_PRODUCTION_SEAM (real consumers with scripted transport); none is LIVE.

| ID | Witness test | Source seam (symbol) | Schedule | Expected / observed | Result |
| --- | --- | --- | --- | --- | --- |
| D08-B2-A | `terminal-recovery-authority-c5c1.d08.probe.test.ts` | `sdk-session-event-coordinator.ts` (generation capture, `applyBlockedCompletionContinuationOutcome`, `enqueueCompletionContinuationIfHeld`), real `PendingPromptsController` | P paused after identity capture, S admitted, P verdict released | distinct P/S generations; no P-induced authoritative error/completed write; S phase/writer/generation conserved through quiescence | GREEN |
| D08-B2-B | same | same | repeat/reorder P result before/after S observation+commit | no extra admission, no cross-generation credit, once-only settlement | GREEN |
| D08-B2-C | same | same | same-generation stalled episode | positive control: publishes once, holds obligation | GREEN |
| D08-B2-D | same | same | authentic S commit; held-set contraction/new episode | S progresses/completes exactly once; exact +1 admission cardinality; duplicate does not advance | GREEN |
| K11-C2-A | `terminal-recovery-authority-c5c1.k11.probe.test.ts` | `background-notify-coordinator.ts` (`recordTerminalReceiptFromLifecycle`, canonical owner resolution :4451-4461, :8328-8337) | owned J loss, committed unavailable observation, baseline repeat | held set/disposition/credit/recovery epoch conserved | GREEN |
| K11-C2-B | same | same | foreign-named fact for J ingested; owner status/commit; foreign observer | `at_capacity`, secondary 0->1, `recoveryRevision` +1, held set unchanged; canonical owner `ok:true, capacity_drop`, settles once; foreign refused; no foreign credit | GREEN |
| K11-C2-C | same | same | freed slot / after settlement, wrong task/session, stale, conflicting state | no unauthorized restoration, duplicate credit or wrong-owner settlement | GREEN |
| K11-C2-D | same | same + `AgentRuntime` + `onToolResultCommitted` | authoritative same-job fact after capacity release | conditional consumer recovery settles exactly once, cleanup/rearm, containment precedence | GREEN |
| F03-B2-A | `terminal-recovery-authority-c5c1.f03.probe.test.ts` | `completion-authority-elm-authority-runtime.ts`, `sdk-session-event-coordinator.ts:2747-2805` (`checkElmCompletionAuthority`), `Authority.elm:542-645` | all-eligible receipt-backed batch, commit withheld, earliest completion attempt | hold list non-empty (`active_run`), not authorized; `REACHABLE_AFTER_PAIRED_RUN_END` | GREEN |
| F03-B2-B | same | same | release authentic commit via routed callback | permitted completion exactly once | GREEN |
| F03-B2-C | same | `vscode-runtime-builder.ts:331-343`, `vscode-session-host.ts:1096-1103` | snapshot-backed counterpart, wrong-call controls | exactly correct obligation released | GREEN |
| F03-B2-D | same | same | paired positive authorization after paired `agent_turn_done` | authorize reachable non-vacuously | GREEN |
| K12-HOST | same | `createVscodeExtraTools` deferral selection; `onToolResultCommitted` -> `commitDeferredCanonicalObservations` | five-job discharge through real `AgentRuntime` | exact five identities, per-callback settlement, no collateral credit, completion once | GREEN |
| W4/D02-C-F02 | `terminal-disposition-pressure-c4.probe.test.ts` | reservation/attachment + reclaimable disposition pressure | reserve -> attach -> fact -> pressure below/at/above cap -> register -> evict snapshot -> observe | no obligation during pressure; reservation owner/identity conserved; unprotected victim evicted | GREEN |
| W4/D03-F06 | same | containment fields and reconciliation | weaker/stronger ordering, repeated facts, foreign/wrong-PGID | `jobId`/`pgid`/`reason`/`owner` conserved; `owner_mismatch`, `stale_evidence`, `insufficient_evidence`, `resolved`; observation discharge distinct | GREEN (LIVE_UNOBSERVABLE: real process-group kill not exercised) |

## Frozen-subject gate matrix

| Gate | Command | Exit | Observed |
| --- | --- | --- | --- |
| Extension typecheck | `cd apps/vscode && bun run check-types` | 0 | protos + `tsc --noEmit` + compat + webview pass |
| Repository hygiene | `bun run verify:repository-hygiene` | 0 | PASS, 18602 tracked paths, 0 ephemeral fixtures |
| C1 Branch B | vitest 4 files (`bctl01`, `bctl01-c1` delayed-verdict, `eac-toca`, `eac02`) | 0 | 26/26 |
| hbop01 baseline | vitest `host-blocked-outcome-publication01.hbop01.test.ts` | 1 | 8 failed / 4 passed = admitted baseline |
| Witness suite | vitest 4 witness files | 0 | 38/38 |
| Regression suite | vitest 24 files (C2/C3/C4/C5 + CHRJ/BJCC/EAC10) | 0 | 139/139 |

## Inapplicable / partial arms

- C3 necessity ablation: NOT_EXECUTED — requires an isolated disposable worktree at the C3 repair-parent commit; no C5-C2 production repair exists (`NOT_APPLICABLE_NO_REPAIR`).
- D08 witness static typecheck: excluded from base tsconfig (TS6059 rootDir) and absent from the bridge include; gap documented, no config widening.
- Host verification: unavailable (`executable_evidence_unavailable:oracle_not_authorized`).
