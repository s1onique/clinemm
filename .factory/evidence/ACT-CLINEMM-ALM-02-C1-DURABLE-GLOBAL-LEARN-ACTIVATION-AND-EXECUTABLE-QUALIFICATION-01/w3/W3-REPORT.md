# ALM-02-C1 W3 — fresh measured receiving-boundary panel (F01 / F02)

Witness: `apps/vscode/src/sdk/__tests__/alm02c1.w3.measured-panel.test.ts`
Run on the repaired C1 bytes: 4/4 GREEN (job `cmd_my9doskgviykg726`).

## Predeclared before capture (frozen corpus; existing ALM-02 fixture infra)

* F01 primary metric — approval CARDS published (real registered approval-card
  events) over ONE applicable discretionary ASK of the same authorized
  objective `{command:"echo", args:["ALM02 RECEIVED"]}`.
* F02 primary metric — accepted operator ACTIONS = accepted preview events +
  accepted confirm events + accepted settings writes, observed from the real
  handlers (accepted return / durable bytes), over THREE new tasks including
  ONE genuine fresh StateManager reconstruction from real ClineFileStorage
  bytes.
* Occurrence keys: F01.ordinary-all, F01.global-learn, F01.unsupported-learn,
  F01.neutral-allow, F02.baseline, F02.repaired.

## F01 — paired arms (raw observed rows)

| key | cards | starts | delivered | admissions | prepare | startCalls | learnRecords | decisionSource |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F01.ordinary-all | 1 | 1 | true | 1 | 1 | 1 | 0 | host_mode_all_argv_projection_indeterminate |
| F01.global-learn | 0 | 1 | true | 1 | 1 | 1 | 1 | host_mode_all_argv_projection_indeterminate |

* Objective equivalence: both arms delivered the same stdout fact
  (`delivered: true`), same admissions (1), prepare (1), startCalls (1),
  fixture starts (1), approved (true) and identical decisionSource.
* Primary metric: cards 1 -> 0 (Delta -1) with completion preserved; the
  suppression recorded its occurrence first (`learnRecords: 1`).
* Negative control F01.unsupported-learn (global ON, backend unavailable):
  cards 1, starts 0, learnRecords 0 — no false-card suppression, no start.
* Neutral control F01.neutral-allow (ordinary ALLOW): base cards 0 / starts 1 /
  learnRecords 0; repaired cards 0 / starts 1 / learnRecords 0 — identical.

## F02 — operator interaction burden (raw counts)

| arm | preview events | confirm events | settings writes | confirmations (cards) | task transitions | delivered |
| --- | --- | --- | --- | --- | --- | --- |
| F02.baseline (per-task preview+confirm) | 3 | 3 | 0 | 0 | 3 | 3 |
| F02.repaired (one global enable) | 0 | 0 | 1 | 0 | 3 | 3 |

* Accepted operator actions: baseline 3 + 3 = 6; repaired 1 (strict reduction
  6 -> 1); per-task confirmations in the repaired arm: 0.
* Both arms completed all three objectives (`delivered: 3`), three task
  transitions each.
* The repaired arm persisted the preference through the REAL settings RPC +
  real StateManager + real ClineFileStorage, then reconstructed a fresh
  StateManager from those persisted bytes (`hydrated: true`).

## Denominators and exclusions

* F01: 2 compared arms x 1 objective = 2 compared occurrences; 2 controls
  (unsupported negative, neutral) x their arms; excluded: none.
* F02: 3 new tasks per arm x 2 arms = 6 task occurrences; excluded: none;
  incomparable: none.

## Capture class and limitations

REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (fixture backend + fixture supervisor;
fixture starts only). LIVE=NOT_OBSERVED; MODEL_ADOPTION=NOT_OBSERVED;
OS_STARTS=NOT_OBSERVED; WAIT_REDUCTION=NOT_MEASURED; LIVE_RESTART=NOT_OBSERVED
(a fresh StateManager reconstruction is not an extension-host restart);
INSTALLED_ARTIFACT=UNBOUND; CORPUS_DELTA=NONE.
