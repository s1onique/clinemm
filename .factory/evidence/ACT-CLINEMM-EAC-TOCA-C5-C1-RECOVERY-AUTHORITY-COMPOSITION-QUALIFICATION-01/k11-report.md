# ACT-CLINEMM-EAC-TOCA-C5-C1 — W2 / K11 availability feasibility and legitimate recovery

Date: 2026-12-17. Evidence class: REAL_PRODUCTION_SEAM (scripted transport — NOT live).
Authority: DEFAULT Elm consume policy (no `legacyConsumeTerminalPolicy` injected), real
`CommandJobManager`, real `recordTerminalReceiptFromLifecycle`, production `command_status`
factory with the production deferral condition, real committed handoff, real BCB + real Elm
completion-authority kernel.

## Unavailable classification domain (source inventory, frozen before running)

| Class | Producer | Ordinary same-job recovery |
| --- | --- | --- |
| `terminal_fact_unretained` | background-notify-coordinator.ts:4223-4230 (`retainTerminalFactForLaterObligation`: terminal fact BEFORE obligation at capacity) and :4135-4141 (`reclaimRetainedUnbackedFact`) | Only via a RE-DELIVERED terminal lifecycle fact for the same jobId (`recordTerminalReceiptFromLifecycle` → `recordTerminalReceipt` :8326). Production emits that event once at terminalization, so the restoration producer is a duplicate/replayed fact, not a new lifecycle event. |
| `containment_failed` | :8248-8256 (`command_job_containment_failed`) | NONE for the observation obligation. The distinct legitimate mechanism is `command_job_containment_reconciled` → `resolveContainmentRequirement` (:8260-8295), which validates ownership + the ORIGINAL PGID and deliberately does NOT consume the observation obligation (source comment :8280-8282). The stronger containment authority is preserved. |
| `capacity_refused` | :4610-4616 | Not a typed unavailable class: `orphanedObligationDisposition` returns undefined (:5674-5682) — the answer stays `unknown_job`; the host owns the disposition. |

`orphanedObligationDisposition` (:5684-5701) returns `observation_unavailable` for
`terminal_fact_unretained` WITHOUT consuming the disposition, so the obligation stays held and
the answer is idempotent.

## Experiment matrix (executed; 4/4 GREEN)

Command: `cd apps/vscode && bun run test:vitest -- src/sdk/__tests__/terminal-recovery-authority-c5c1.k11.probe.test.ts`
Exit 0, tests 4 passed (4). Receipt: `receipt-c5c1-k11-vitest.log` (+ `.full.log`).

| ID | Schedule | Observed |
| --- | --- | --- |
| K11-A | genuine `terminal_fact_unretained` for owned J (receipt store at cap, lifecycle before obligation, obligation registered, real FIFO snapshot eviction) | answer `observation_unavailable` (ok:false, no state/exitCode), idempotent on repeat; disposition retained (`terminal_fact_unretained`); outstanding stays 129 (J held); deferred 0 |
| K11-B | SAME job J, one protected receipt slot released by a legitimate observation, then J's terminal lifecycle fact re-delivered | redelivery kind `recorded`; `command_status` for J answers ok:true, `observation: evicted_receipt`, `state: exited`; outstanding 129 → 127 (J + freed identity settled); **disposition cleaned up (`null`)**; duplicate observation ok:false; completion attempt still held (127 held) and 0 completed writes |
| K11-C | foreign-named lifecycle ingestion for J + foreign observer | ingestion kind `at_capacity` (no primary slot; secondary disposition only); foreign observer gets `unknown_job` and settles nothing; the OWNER-side answer became `capacity_drop` — the BCB resolves the canonical owner from the held obligation, not from the caller (:8328-8337), so the fact is attributed to the true owner |
| K11-D | `containment_failed` for owned J2, snapshot evicted | answer `observation_unavailable`, obligation held, disposition `containment_failed` retained; foreign reconciliation → `containmentResolution: owner_mismatch`; wrong-PGID reconciliation → `containmentResolution: stale_evidence` (recordedPgid 4242 vs evidencePgid 9999); obligation NOT consumed in any case |

## Decision

K11_RECOVERY_DOMAIN = CLOSED, three classes documented above.
K11_SAME_JOB_RECOVERY = ESTABLISHED for `terminal_fact_unretained` only through a re-delivered
terminal lifecycle fact for the same jobId (K11-B: exact settlement, disposition cleanup,
barrier conjunct released). No other ordinary same-job producer exists in the source.
K11_IRRECOVERABLE_INTERVENTION = `containment_failed` remains held (K11-D); the distinct
legitimate resolution mechanism is the PGID/owner-validated reconciliation, which does not
discharge the observation obligation. `capacity_refused` is host-owned (not a typed
unavailable class). No recovery architecture was invented; no private map was restored.
Limitations: K11-C does not assert a post-settlement duplicate arm (covered by K11-B's
duplicate observation and by F03-C); the completion attempt did not reach the Elm `authorize`
branch (the barrier still held 127 obligations). An attested item is not host-verified.
