# ACT-CLINEMM-DHP-03-04 — durable admission and settlement conservation

Terminal disposition: **D1 DHP03_04_DURABLE_ADMISSION_AND_SETTLEMENT_SOURCE_QUALIFIED**

Scope: the ONE concrete supported local admission occurrence class —
an observation-bearing background-job occurrence admitted by the incumbent
`BackgroundNotifyCoordinator` (`tryReserveObservationCapacity` →
`attachReservationToJob` → `registerMarker`) — and the host-owned durable
lifecycle store (`DurableJobLifecycleStore`, incumbent persistence key
`clineDurableJobLifecycles`). No live/crash/dispatch/delivery guarantee is
claimed; no network, no provider, no real command, no DSH runtime.

## W0 — custody

- ENTRY_HEAD `be2867fe1c2ce8764e5c5556c23ff830d6c85e22` / ENTRY_TREE
  `1a71dbe8d72111ca51f6e2247325df5ff07e371b`, branch `main`, working tree
  clean at entry (0 porcelain lines).
- Protected stash `stash@{0}` (`SEP01-baseline-vscode`) preserved; foreign
  worktrees under `/private/tmp/*` (prunable, detached) untouched; no
  fetch/switch/merge/integration.
- DHP-02-C6 evidence root verified **16/16 OK**; canonical snapshot
  `factory/inventories/harness-parity/dsh/semantic.dsh02c6.json` blob
  `2fdb981aacb805f9c90e07da4072096baf6818fb`, SHA-256
  `88399856484b7443d68310271631dd7d9d57bb257d8f61992be8d47abd15ac0a`,
  matching C6 commit `6e79462870bdab4f4b11336f2426ef39af2e0f80` / tree
  `82a546ec1d92c90450548c85b58e0e2e80191659`.
- Pins unchanged. Prior DHP-03-02/03 evidence preserved byte-identically.

## W0/W1 — seam map and the gap

| Fact | Actual owner (source) | Pre-change state |
| --- | --- | --- |
| authoritative acceptance | `BackgroundNotifyCoordinator.registerMarker` (`sdk/background-notify-coordinator.ts`) | in-memory only; no durable fact |
| durable lifecycle | `sdk/durable-job-lifecycle-store.ts` + `sdk/.../durable-job-lifecycle.ts` types, key `clineDurableJobLifecycles` | written ONLY at the terminalization seam (`recordTerminalReceiptFromLifecycle`) |
| audit | `sdk/historical-admission-audit.ts` (HAA-02) | passive; `admissionFact` constant `NotEstablished` |
| settlement | `settleReceiptAsync` (two-phase, acknowledged commit) | present |
| delivery | Elm `background-notify-authority-elm.ts` + coordinator | present, separate concern |

The gap: an AUTHORITATIVELY ACCEPTED but not yet settled occurrence left NO
durable admission fact.

### W1 RED (executed pre-change)

`apps/vscode/src/sdk/__tests__/dhp0304.durable-admission.probe.test.ts` drives
only real production classes. Pre-change result: **1 test, 1 failed**
(`expect(admissionRecord).toBeTruthy()` → received `undefined`) while the
incumbent in-memory acceptance was proven (`registerMarker` returned
`registered`, `hasActiveNotify` true). Raw: `raw/w1-red-probe.log`.

## W2 — bounded additive change

1. `apps/vscode/src/shared/storage/durable-job-lifecycle.ts` —
   `DurableJobAdmissionPersistedRecord` (`recordKind: "admission"`, jobId,
   ownerSessionId, ownerTaskId, admissionIdentity, admittedAtMs,
   `reexecutionAllowed: false`), union `DurableJobPersistedLifecycleEntry`
   (legacy entries carry no `recordKind` ⇒ disposition), and
   `DurableAdmissionDurability` (`acknowledged_recorded` |
   `pending_unacknowledged`).
2. `apps/vscode/src/sdk/durable-job-lifecycle-store.ts` —
   `isDurableJobAdmissionRecord` structural guard; `recordAdmissionAsync`
   (two-phase: acknowledged only on a VERIFIED commit; `identity_conflict`
   for a foreign owner; `already_admitted` idempotent); `admissionFor`;
   `recordedAdmissionJobIds`; `snapshot()` projects ONLY acknowledged
   admission facts into the SAME records array; `restoreAdmissions`
   reconstructs admission facts independently of the opt-in live-authority
   `restore` (an admission fact grants nothing).
3. `apps/vscode/src/sdk/background-notify-coordinator.ts` — `registerMarker`
   records the admission fact AFTER the incumbent acceptance (async, fire and
   forget; cannot change the returned authority decision).
4. `apps/vscode/src/shared/storage/state-keys.ts` — the key's entry type
   widened to the additive union.
5. Two incumbent test files: TYPE-ONLY narrowing of persisted-entry access
   (no behavioural change): `durable-job-observation01.djo01-correction01.test.ts:1212,1215`,
   `durable-job-observation01.djo01-counterexamples.test.ts:197`.

No authority, scheduler, retry, containment, approval, resource or completion
policy was modified; no second persistence key or ledger was added.

### Identity contract

`jobId` (occurrence identity — the incumbent occurrence key) + `ownerSessionId`
+ optional `ownerTaskId` (owning session/task) + `admissionIdentity` (the
incumbent accepted-occurrence identity carried from the coordinator's
reservation) + `admittedAtMs`. A record whose owning session differs from the
requesting owner is refused `identity_conflict`; the store never re-attributes
a foreign occurrence, and identical-looking distinct occurrences stay distinct
(R3/R1 rows `DISTINCT_OCCURRENCE_A` / `DISTINCT_OCCURRENCE_B`).

### Durability semantics (honest)

- `acknowledged_recorded` — only after the incumbent `StateManager`
  `setGlobalState` + `flushPendingState()` promise resolved successfully for
  that exact candidate snapshot.
- `pending_unacknowledged` — the write is in flight or the incumbent writer
  reported failure (`persistence_failed`); the fact is NOT projected into the
  snapshot and NOT reconstructible. A failed write is never reported as
  recorded durability and never as a denial.
- Legacy/corrupt/foreign persisted entries without the admission shape remain
  dispositions (or are rejected structurally); a legacy artifact without an
  admission record is **unestablished**, never retroactively accepted.
- Claimed re-entry type: SAME-PROCESS fresh store/service instances over the
  real persisted global-state backing. No OS restart, crash-mid-write, fsync,
  atomic-filesystem or exactly-once claim.

## W2F — Dafny model and correspondence

- Model: `tools/formal-verification/verification/dhp0304.admission-settlement.model.dfy`
- Harness: `tools/formal-verification/verification/dhp0304.correspondence-harness.dfy`
- Toolchain: Dafny **4.11.0**.
- `dafny verify` → **54 verified, 0 errors** (`raw/dafny-verify-model.log`).
- Proof obligations: F1 occurrence/ownership conservation, F2 admission truth
  and persistence boundary, F3 recovery conservation, F4 authoritative
  settlement identity (incl. `ProvenGone` — settlement requires proven
  containment-gone evidence), F5 uncertainty and execution/containment
  separation, F6 delivery/completion authority conservation, F7 composed
  transitions (`Op`/`Step`/`Run`, `decreases |ops|`, `Reconstruct` clears
  owner identity for non-durable occurrences, and preserves unrelated
  established facts; reachable denied/unestablished/pending/durable/settled
  states; removal).
- Explicitly out of the model (env assumptions, separately witnessed):
  filesystem commit acknowledgment (witnessed by the real StateManager
  writer), Elm production terminal-consumption decision (witnessed by the
  real Elm authority seam), native crash/power-loss, live delivery.

### Compiled executable correspondence

`dafny translate js --include-runtime` → `/tmp/dhp0304oracle/dhp0304oracle.js`;
the compiled oracle emits 22 normalized 9-column rows
(`raw/dafny-oracle-rows.txt`). The test
`apps/vscode/src/sdk/__tests__/dhp0304.oracle-correspondence.test.ts` (6 tests,
`describe.skipIf` without `DHP0304_ORACLE_PATH`) drives the REAL TypeScript
seam (`BackgroundNotifyCoordinator` → `DurableJobLifecycleStore` →
`StateManager`-backed persistence) and compares the exact normalized row
(field by field) against the oracle row.

Matched **22 / 22**, missing **0**, mismatched **0**. Roster:
CANDIDATE_NOT_ADMITTED, LEGACY_NO_RECORD, DENIED_NOT_ADMITTED,
ACCEPTED_PENDING, PERSIST_UNAVAILABLE, ACCEPTED_DURABLE,
FOREIGN_ACCEPT_REFUSED, DISTINCT_OCCURRENCE_A, DISTINCT_OCCURRENCE_B,
ADMITTED_NOT_SETTLED, TERMINAL_SETTLED, DUPLICATE_SETTLE_IDEMPOTENT,
SETTLE_REFUSED_UNPROVEN_CONTAINMENT, UNRELATED_RECEIPT_REFUSED,
UNKNOWN_CONTAINMENT_PRESERVED, DELIVERY_UNAUTHORIZED_REFUSED,
DELIVERY_BY_INCUMBENT_DECISION, DELIVERY_AUTHORIZED_AFTER_SETTLE,
RECONSTRUCT_DURABLE_SETTLED, RECONSTRUCT_PENDING_NOT_PROMOTED,
RECONSTRUCT_REPEATED_IDEMPOTENT, RECONSTRUCT_NO_DELIVERY.

Negative controls inside that roster: wrong identity/foreign owner
(`FOREIGN_ACCEPT_REFUSED`, `UNRELATED_RECEIPT_REFUSED`), duplicate settlement
(`DUPLICATE_SETTLE_IDEMPOTENT`), unauthorized delivery/completion
(`DELIVERY_UNAUTHORIZED_REFUSED`), unproven containment
(`SETTLE_REFUSED_UNPROVEN_CONTAINMENT`), pending never promoted
(`RECONSTRUCT_PENDING_NOT_PROMOTED`), no recovery-triggered delivery
(`RECONSTRUCT_NO_DELIVERY`). No `skip`/`todo` in the required roster.

## W3 — real executable conservation (R1–R7)

Suite `apps/vscode/src/sdk/__tests__/dhp0304.durable-admission-settlement.witness.test.ts`,
7 tests, all passing (`raw/dhp0304-witnesses-vitest.log`).

| ID | Evidence |
| --- | --- |
| R1 | accepted occurrence records a durable admission fact; denied/candidate path records nothing; recording changes no authority decision |
| R2 | fresh store over the real persisted backing reconstructs the acknowledged admission with exact identity; pending/unacknowledged is not reconstructible; legacy/no record stays unestablished; corrupt/foreign entries rejected structurally |
| R3 | admitted-not-settled vs settled preserved; repeated reconstruction idempotent; distinct occurrences distinct; inert producer invocation count unchanged |
| R4 | real incumbent settlement; duplicate ⇒ `already_settled`; foreign owner ⇒ `identity_conflict`; unrelated job ⇒ `unknown_job`; settlement ≠ delivery |
| R5 | refused commit ⇒ `persistence_failed` / `pending_unacknowledged` (not denial, not projected); `containment_failed` + `substrate_unknown` ⇒ `evidence_unavailable`; legacy+mixed artifacts readable; admission record minimal (7 keys) |
| R6 | coordinator + Elm decision seam: recording and restore produce ZERO deliveries/notifications/completions; delivery remains the incumbent Elm decision |
| R7 | legacy disposition entries and mixed artifacts still readable; `evidenceUnavailableJobIds` observer parity; no payload copy |

Regression re-runs (all green): `durable-job-observation01.djo01-w2`,
`djo01-w3`, `djo01-production-isolation` (26 tests).

## Gates

| Gate | Result | Raw |
| --- | --- | --- |
| `bun factory/scripts/check-repository-hygiene.ts` | PASS (25433 tracked paths, 0 ephemeral root fixtures, 0 non-portable paths) | `raw/gate-repository-hygiene.log` |
| `bunx tsc --noEmit` in `apps/vscode` | EXIT=0, no diagnostics | `raw/gate-extension-typecheck.log` |
| `dafny verify` (Dafny 4.11.0) | 54 verified, 0 errors | `raw/dafny-verify-model.log` |
| targeted vitest (3 new suites) | 14 passed | `raw/dhp0304-witnesses-vitest.log` |

Limitation recorded honestly: the extension typecheck gate was executed as
`bunx tsc --noEmit` in `apps/vscode` after the earlier full `bun run
check-types` attempt surfaced the diagnostics that were then fixed; the
`protos`/`check-types:compat`/`check-types:webview` steps are not part of the
recorded pass and no generated file is left modified (`git status` shows only
ACT-owned paths).

## Profile and authority

- No new runtime capability switch, environment variable or dogfood registry
  entry: the change is an additive persistence fact on an ALREADY-EXISTING
  seam, gated by the incumbent `DurableJobLifecycleStore` already constructed in
  the operation's own lifecycle. Effective status: reachable wherever the
  incumbent coordinator and store are used; no default change, no authority
  delta.
- Because DJO-01 keeps `SdkController.durableJobLifecycle` UNBOUND in the
  production host, this qualification is a **REAL_PRODUCTION_SEAM**
  qualification of the seam itself (real classes, real persisted backing),
  NOT a claim of production activation, crash durability, OS restart or
  exactly-once delivery.

## Unobserved runtime boundaries / reopen conditions

1. Production host binding of the store (`DurableJobLifecycleStore` unbound by
   `SdkController` per DJO-01) — reopen when that binding is authorized.
2. OS restart / power-loss / crash-mid-write durability — requires a separate
   qualification; no fsync or journaling subsystem was added.
3. Live model-facing delivery and exactly-once semantics — Elm decision is
   witnessed in-process only.
4. Broader admission classes (inbox/pending-prompt admission, work-plane
   admission, HAA-02 audit promotion) — explicitly out of scope; the HAA-02
   audit remains passive and `NotEstablished`.
