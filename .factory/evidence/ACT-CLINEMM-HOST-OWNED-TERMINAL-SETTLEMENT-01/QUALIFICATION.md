# ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01 (HOTS-01-C01) - SOURCE QUALIFICATION

Terminal disposition: **HOST_OWNED_TERMINAL_SETTLEMENT_SOURCE_QUALIFIED**

This document is the incumbent canonical evidence format for this ACT (a
single `QUALIFICATION.md` beside the frozen `incident-archive/`). It is
REGENERATED for the correction and bound to the EXACT committed
implementation subject and tree.

## Identity

| Field | Value |
| --- | --- |
| ENTRY_HEAD | `1c4f9cdb2b3e83a3ad489403443a6a063c2c1e51` |
| **SUBJECT_HEAD** | **`ea42bb37d4eac3aa4abcd0ca728fb21277c5cefa`** |
| **SUBJECT_TREE** | **`eaed879e3d3d2c731a9660c027f0a1676d9bf89c`** |
| Subject commit subject line | `ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01: settle host-owned terminal observations without a model-authored command_status` |
| Parent of the subject | `1c4f9cdb2b3e83a3ad489403443a6a063c2c1e51` (= ENTRY_HEAD) |
| Incident build (from archive) | sourceHead `20112a86923307272995b25c551972eada516e30` |

The predecessor digest was DIRTY (four modified tracked files and 32
untracked files), and its reported SUBJECT_HEAD did not identify the
delivered patch. The subject above is a clean, single, self-contained
commit whose parent is exactly the entry HEAD, and whose tree contains
every delivered file.

### Subject files (the delivered patch)

Production (4 files, all under `apps/vscode/src/sdk/`):

- `SdkController.ts` - the settlement callback extracted into the exported
  production boundary `buildSdkControllerSettleOwnedTerminalObservations`;
  the production composition now calls it.
- `background-notify-coordinator.ts` - `settleTerminalObservation` and the
  observation-representation release that retains the per-job verdict.
- `sdk-session-event-coordinator.ts` - the host-owned reconciliation at
  BOTH C10 entry sites.
- `vscode-session-host.ts` - `isBackgroundJobActive`, the registry-backed
  liveness probe.

Witnesses (6 files, `apps/vscode/src/sdk/__tests__/`):

- `host-owned-terminal-settlement01.hots01-composed.test.ts` (NEW - the
  composed production witness)
- `host-owned-terminal-settlement01.hots01-settlement-contract.test.ts`
  (NEW - the bounded settlement contract)
- `host-owned-terminal-settlement01.hots01-matrix.test.ts` (T01-T20,
  corrected)
- `host-owned-terminal-settlement01.hots01-discriminator.test.ts` (D1-D3,
  D3 corrected)
- `host-owned-terminal-settlement01.hots01-green.test.ts`
- `host-owned-terminal-settlement01.hots01-red.test.ts` (unchanged: the
  RED characterization of the incumbent defective path)

Protected stash preserved: `stash@{0}` - `WIP on main: b2bf0c6c1
ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the
cross-layer type dependency`. No stash was consumed or dropped by this ACT.
(The pre-commit hook's temporary backup stash `de46afd6e` was cleaned up
by the hook itself; `stash@{0}` is the same entry as at entry.)

## Production seams

- `submit_and_exit` / C10 barrier - `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`
  - SITE A: the `submit_and_exit` hold site - the host-owned settlement is
    consulted BEFORE the C10 conjuncts are decided, and the held set is
    RE-READ afterwards (`heldObligationForC10AfterSettlement`).
  - SITE B: `reevaluateDeferredCompletionBarrier` - the host-owned
    settlement is consulted BEFORE any model prompt, and the completion
    gate is re-evaluated WITHOUT a model request.
- The settlement policy - `buildSdkControllerSettleOwnedTerminalObservations`
  in `apps/vscode/src/sdk/SdkController.ts` (exported production boundary;
  ONE implementation shared by production and the composed witness).
- The settlement decision - `BackgroundNotifyCoordinator.settleTerminalObservation`
  in `apps/vscode/src/sdk/background-notify-coordinator.ts`.
- Observation capacity / receipts / dispositions - the same file.
- Host-owned fact delivery - `apps/vscode/src/sdk/host-owned-job-observation-delivery.ts`
  (composed unconditionally at `apps/vscode/src/sdk/sdk-session-config-builder.ts:94`).
- The authoritative delivery/consumption boundary -
  `settleDeliveredNonNotifyObservations` -> `consumeNonNotifyTerminalObservation`
  (the incumbent boundary is REUSED, not replaced).
- Liveness - `VscodeSessionHost.isBackgroundJobActive` ->
  `CommandJobManager`'s authoritative active map.
- Durable containment backing - `apps/vscode/src/sdk/durable-job-lifecycle-store.ts`.
- Completion-continuation control - `apps/vscode/src/sdk/completion-continuation-control-elm.ts`.

## Historical causal classification

**HISTORICAL_CAUSE_UNPROVEN** - preserved.

The archive self-reports `evidence.classification = CAPTURE_INSUFFICIENT` with 1615 records of
established loss (16 of 23 sources report `recordLoss`). The held job `cmd_mxebrpnjj5oobfa6`
appears in NO trace-supported member. `containment-provenance.json` reports
`UNAVAILABLE_FROM_TRACE`. `bcb_observation_unavailable_capture` was EVICTED.
`dogfood_feature_configuration` was EVICTED, so HOJO enablement in the affected session is
not trace-supported. `reconciliation-timeline.jsonl` is EMPTY and
`continuation-summary.json` reports `unavailable` / `no_matching_records` - the host's bounded
reconciliation machinery never engaged. The captured model trace records ZERO `command_status`
calls (against the operator report's repeated invocations), so the operator report and the
capture describe different moments or runs. The historical job cannot be safely classified as
abandoned.

The frozen `incident-archive/` (27 files) was NOT modified by this correction.

## The causal discriminator (corrected)

**The discriminator is the CONTAINMENT POSTCONDITION, not the receipt.**

`CommandJobManager` produces a compact terminal receipt ONLY when the containment postcondition
was PROVEN (`gone`); an UNPROVEN postcondition (`alive` / `eperm` / `unknown` / no PGID) is
classified `containment_failed` and NEVER emits `command_job_terminal_committed`, so NO receipt
exists. The receipt is therefore a CONSEQUENCE of the containment verdict, not an independent
cause - and the predecessor's D3 claim of "receipt-only necessity" is NOT asserted here.

D3 now pins the discriminator to the job-specific, verbatim containment verdict
(`containmentFailed === "substrate_alive"`), shows the durable store recording the same verdict,
and shows the receipt following from it.

## Settlement state transitions

| Disposition | Settled? | Basis |
| --- | --- | --- |
| `terminal_with_retained_result` | NO | A compact receipt (or capacity-drop receipt) exists: the terminal fact IS recoverable. Settling would DISCARD an essential result. |
| `terminal_with_unavailable_result` | YES | The job terminalized with an UNPROVEN containment postcondition: the terminal fact is permanently unrecoverable. The observation credit is released; the per-job `containment_failed` verdict is RETAINED as the containment guard's backing. |
| `explicitly_authorized_abandonment` | YES | The host owns the disposition: the capacity-drop receipt is gone (the observed fact is no longer recoverable by any path), or the durable store records a permanently unrecoverable fact. The per-job verdict is RETAINED. |
| `still_running` | NO | The job is still live in the registry. |
| `unknown_execution_state` | NO | The host cannot establish the lifecycle: FAIL CLOSED. |
| `retryable_observation_failure` | NO | The observation itself failed transiently. |
| `not_owned` | NO | The obligation belongs to another owner. |

### The abandonment-authorization equivalence (C2)

`evidenceUnavailableJobIds` MEMBERSHIP and CAPACITY REFUSAL are NOT treated as explicit
abandonment authorization. The authoritative contracts say:

- The `capacity_refused` disposition means "the terminal fact was OBSERVED but could not be
  ADMITTED because both bounded receipt stores were at cap. The obligation remains held; the
  host owns the disposition." So the fact was OBSERVED - it is not an essential result that
  must be preserved for the model.
- The durable store's `evidenceUnavailable` is set "when the containment verdict is NOT `gone`
  - that class of job NEVER produced a terminal fact, so the evidence is permanently
  irrecoverable." So it records a PERMANENTLY UNRECOVERABLE FACT, not an operator-granted
  abandonment.

Neither is evidence that the model authorized dropping an essential result; both are evidence
that no essential result exists to drop. The per-job verdict is RETAINED across the settlement
in both cases (the settlement releases the OBSERVATION representation, not the host's audit
trail), so the deficiency is preserved rather than silently erased.

## Model continuation cardinality

| Scenario | Model requests for observation bookkeeping |
| --- | --- |
| Bookkeeping-only host settlement | **0** |
| Unchanged terminal observation | **0** |
| New material output | 1 (justified semantic continuation, carrying the actual facts) |
| Pre-repair livelock | unbounded (RED-01) |

## Executable evidence (bound to SUBJECT_HEAD `ea42bb37d` / SUBJECT_TREE `eaed879e`)

All gates below were executed against the COMMITTED subject (HEAD =
`ea42bb37d4eac3aa4abcd0ca728fb21277c5cefa`, tree =
`eaed879e3d3d2c731a9660c027f0a1676d9bf89c`) with a clean tracked working
tree.

| Gate | Result |
| --- | --- |
| HOTS-01 targeted suite (settlement-contract + composed + matrix + green + red + discriminator) | **44 passed / 6 files** |
| DJO regression (6 files) | **50 passed** |
| HOJO regression (7 files) | **40 passed** |
| Containment / held-terminal / cancel regressions (6 files) | 109 passed, **6 pre-existing failures** |
| BCB / observation-unavailable (6 files) | 54 passed, **10 pre-existing failures** |
| `tsc --noEmit -p tsconfig.json` (apps/vscode) | **exit 0**, no diagnostics |
| `tsc --project tsconfig.vscode-compat.json --noEmit` | **exit 0**, no output |

### Pre-existing failures (NOT caused by this ACT) - non-blocking baseline residue

Each of the 16 failures above was **isolated by reverting ONLY the four production files to
the parent commit `1c4f9cdb2`** and re-running the same suites. The IDENTICAL failures
reproduce, so none is caused by this ACT:

- `held-terminal-eviction-conservation02.htec02.test.ts` - 5 failures
  (integration-01/02/03, ABLATION-REAL-01, POST-START-FAILURE-01)
- `held-terminal-eviction-conservation01.htec01.test.ts` - CAP-CONSERVATION-01/02
- `background-completion-barrier01-correction02.bcb01-c2.test.ts` - BCB-21..BCB-25
- `background-completion-barrier01.bcb01.test.ts` - BCB-INT-01, BCB-INT-02
- `background-completion-barrier01-correction03.bcb01-c3.test.ts` - BCB-27, BCB-29
- `bcb-observation-unavailable-capture.bcapt01.test.ts` - BCAPT-CMD.2.1

Per the ACT, scope was NOT expanded to repair them.

The predecessor's QUALIFICATION.md additionally recorded six deferred-completion failures and
one execution-stagnation alias failure as entry-HEAD baseline residue. Those are likewise
non-blocking and out of scope.

## Repository hygiene at handoff

| Check | Result |
| --- | --- |
| Discovered implementation commit | `ea42bb37d4eac3aa4abcd0ca728fb21277c5cefa` |
| Discovered implementation tree | `eaed879e3d3d2c731a9660c027f0a1676d9bf89c` |
| Parent of the subject | `1c4f9cdb2b3e83a3ad489403443a6a063c2c1e51` (= ENTRY_HEAD) |
| Clean tracked working tree at handoff | **YES** (`git diff HEAD` empty; `git status --short` shows only the untracked evidence directory) |
| Unintended untracked ACT files | **NONE** - the only untracked path is `.factory/evidence/ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01/` (this ACT's own evidence) |
| Protected stash identities preserved | **YES** - `stash@{0}` is the same entry as at entry |
| New production environment variables | **NONE** - `git diff` over the four production files contains **0** added `process.env` reads |
| VSIX build / packaging / GUI dogfood | **NOT PERFORMED** (per the ACT's non-goals) |
| New testing framework | **NONE** - the incumbent vitest suite is used |
| Telemetry field names / schema | **UNCHANGED** - no telemetry field was added, removed or renamed |

## Remaining limitations

1. Historical causal attribution remains HISTORICAL_CAUSE_UNPROVEN (see above).
2. The `containment_failed` arms inject the manager's `terminalPostconditionProbe` to report an
   unproven postcondition. They establish that the postcondition was UNPROVEN, not that the
   process group survived.
3. The witnesses use dependency injection at EXISTING production boundaries (the exported
   production settlement boundary, the controller-level containment projection accessors, the
   registry-backed liveness probe, the host-owned fact-delivery seam, and the phase/writer
   accessors). They do not instantiate the whole `Controller`/`VscodeSessionHost` object graph,
   because the settlement policy now lives in the exported production boundary that both the
   production composition and the witness call - so there is exactly ONE implementation of the
   settlement policy under test.
4. Live qualification remains operator-owned; no VSIX build, packaging or GUI dogfood was
   performed, per the ACT's non-goals.
5. The 16 pre-existing failures above are baseline drift carried on the entry HEAD.
6. The retained-result path was NOT migrated: the incumbent
   `settleDeliveredNonNotifyObservations` / `consumeNonNotifyTerminalObservation` consumption
   boundary is REUSED as-is, which is the C2-required behaviour.

## Operator handoff

The corrected completion boundary is effective under the ordinary dogfood configuration: the
host-owned settlement is reached through the normal barrier path, with **no new environment
variable**.

Live qualification steps for the operator:
1. Launch the dogfood extension at SUBJECT_TREE `eaed879e3d3d2c731a9660c027f0a1676d9bf89c`.
2. Reproduce the incident shape: launch a background command, cancel it with an unproven
   containment postcondition, let the registry's bounded FIFO reclaim its backing, then request
   completion.
3. Observe: the host settles the observation obligation itself, the completion is released with
   ZERO model requests, and the containment guard still holds the C10 commit on the retained
   `containment_failed` disposition.
4. Confirm no `command_status` invocation is required for settlement and no unbounded
   `completion_continuation_control` repetition occurs.
