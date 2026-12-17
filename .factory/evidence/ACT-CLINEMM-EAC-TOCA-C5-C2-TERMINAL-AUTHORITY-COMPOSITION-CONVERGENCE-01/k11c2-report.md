# W2 / K11-C2 — Foreign-fact identity contract, disposition and credit conservation

ACT: `ACT-CLINEMM-EAC-TOCA-C5-C2-TERMINAL-AUTHORITY-COMPOSITION-CONVERGENCE-01`
Subject (working tree, uncommitted witness delta): HEAD `4358585fe7bb8e1cceef92bcf031cd64f9724946`, tree `c4aa24eb1e4b5cf780823020e74cec77acdcc4ae`
Witness file: `apps/vscode/src/sdk/__tests__/terminal-recovery-authority-c5c1.k11.probe.test.ts`
Receipt: `receipt-c5c2-k11c2-vitest.full.log` (SHA-256 `3f95c422f70a4e25baf97c0783d5e8cefa12600119ceee1d66d82848c96403d3`)
Command: `cd apps/vscode && bun run test:vitest -- src/sdk/__tests__/terminal-recovery-authority-c5c1.k11.probe.test.ts` (exit 0, 8/8 tests)
Evidence class: `REAL_PRODUCTION_SEAM` (real `BackgroundNotifyCoordinator` with DEFAULT Elm consume authority, real `CommandJobManager` subprocesses, real `recordTerminalReceiptFromLifecycle`, real `createCommandStatusTool` with production deferral condition, real `SdkSessionEventCoordinator`/`TurnStateTracker`/Elm completion-authority kernel; scripted transport only).

## Producer contract (source authority)

- `recordTerminalReceiptFromLifecycle` (`apps/vscode/src/sdk/background-notify-coordinator.ts:8153`) is the lifecycle ingestion seam.
  - `command_job_terminal_committed` → `coordinator.recordTerminalReceipt` (:8326–8340). Caller owner fields (`ownerSessionId` / `ownerTaskId`) are documented FALLBACK metadata: the BCB resolves the canonical session/task from the held-obligation record (marker or non-notify observation) — the launch-time identity (:8328–8337; resolution at :4451–4461).
  - `command_job_containment_failed` → durable record + `recordTerminalDisposition({kind:"containment_failed", …})` (:8213–8257); returns `{kind:"ignored"}` and does NOT release the observation obligation.
  - `command_job_containment_reconciled` → `resolveContainmentRequirement` (:8289–8295) validating recorded ownership and ORIGINAL PGID; returns the verdict and never consumes the observation obligation.
- Retention/credit: `retainTerminalFactForLaterObligation` (:4191) records a `terminal_fact_unretained` disposition; `orphanedObligationDisposition` (:5566; call site :5210) returns the typed `observation_unavailable` without consuming the disposition, so repeats are idempotent.

Conclusion on the C5-C1 K11-C open question: a lifecycle fact naming another owner for J is canonically attributed to the true (held-obligation) owner; the resulting `capacity_drop` answer to that owner and the subsequent settlement are legitimate under this frozen identity contract, not a foreign-owner leak. Foreign observers remain refused.

## Observed results (C2-A..D)

| Arm | Decisive observation |
| --- | --- |
| C2-A | `terminal_fact_unretained` for owned J (held 129 = 128 receipts + J): two committed observations return `{ok:false, observation:"observation_unavailable"}`, `state` undefined; held set, `used` (129), `consumedCount`, `recoveryRevision` (128) and deferred count (0) all EXACTLY conserved; disposition stays `terminal_fact_unretained`; 0 completed phase writes. |
| C2-B | Foreign-named lifecycle fact for J under pressure → `{kind:"at_capacity"}`, secondary receipts 0→1, `recoveryRevision` 128→129, held set unchanged, disposition still `terminal_fact_unretained` owned by launch-time session/task, foreign owner holds nothing. Foreign observer refused before and after settlement (`unknown_job`). Canonical owner observation → `{ok:true, observation:"capacity_drop", state:"exited"}`; held 129→128, `consumedCount` 129→128, `used` 129→128, disposition cleaned up. A genuinely foreign job (`cmd_c5c2_c2b_foreign_only`) grants this owner no credit. No completion: 0 completed writes, no Elm `authorize`. |
| C2-C | After legitimately freeing one receipt slot (primary 128→127): wrong task under same session and wrong session both `unknown_job` with held set and disposition unchanged; conflicting-state foreign-named fact recorded, primary 127→128, attributed to canonical owner; canonical owner settles exactly once (`evicted_receipt`, `state:"failed"` from the retained receipt), held 128→127; duplicate observation `unknown_job`; post-settlement repeated fact `no_obligation` with held/consumed unchanged and no disposition re-created; 0 completed writes. |
| C2-D | Containment sentinel (`containment_failed`, held) co-resident. After freeing one slot: matching launch-time-owner fact for J `recorded`, primary +1, `recoveryRevision` +1; settles exactly once (`evicted_receipt`, `exited`), held/consumed/used all exactly −2 from pre-free baseline, disposition cleaned up (`null`), recovery revision advanced; duplicate observation refused; a new fact on released capacity accepted and settled (legitimate rearm). Sentinel stays held with `containment_failed` and answers `observation_unavailable` throughout; 0 completed writes. |

## Recovery-domain classification (K11-B producer reachability)

- Source reachability for a real durable/retained re-delivery producer for a `terminal_fact_unretained` capacity-dropped fact found none: `recordTerminalReceiptFromLifecycle` is the only writer that can later write a receipt for an existing jobId, and its `command_job_terminal_committed` event is produced ONCE at terminalization (`SdkController.handleCommandJobLifecycle` → manager lifecycle sink); `command_job_containment_reconciled` never consumes the observation obligation. `durable-job-lifecycle-store.ts` records the disposition for host reconciliation, not re-emission.
- Classification: `IRRECOVERABLE_BY_CONTRACT` for the capacity-dropped class, with `CONDITIONAL_REPLAY_RECOVERY_QUALIFIED` preserved: C2-D shows the supported ingestion consumer restores and settles exactly once when a matching fact is supplied. Successful same-job replay consumption is NOT autonomous recovery.
- Evidence limitations: the foreign-named and conflicting-state inputs are adversarial synthetic inputs (the real producer emits the launch-time owner); the identity contract is what is under test. No host ledger oracle is available (`executable_evidence_unavailable:oracle_not_authorized` persisted), so this receipt is independently executed and subject-bound.

## Decision-block inputs

- `K11_FOREIGN_FACT_PRODUCER_CONTRACT`: canonical owner resolved from the held-obligation record; caller owner fields are fallback only (:4451–4461, :8328–8337).
- `K11_FOREIGN_FACT_DISPOSITION`: disposition remains `terminal_fact_unretained` owned by launch-time identity through foreign-named ingestion; cleaned up only at canonical settlement.
- `K11_FOREIGN_FACT_CREDIT_AND_POSTOBSERVATION_SET`: canonical owner observation 129→128 (held, consumed, used) with `capacity_drop`; foreign observer unchanged; foreign job grants no credit.
- `K11_RECOVERY_DOMAIN`: `IRRECOVERABLE_BY_CONTRACT` (conditional replay qualified separately).
- `K11_REPLAY_PRODUCER`: none found in source reachability.
- `K11_CONDITIONAL_REPLAY`: qualified by C2-D.

