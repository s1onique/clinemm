# VCC-03N — Pending-prompt completion convergence discriminator (causal reproduction)

ACT_ID=ACT-CLINEMM-VCC-03N-PENDING-PROMPT-COMPLETION-CONVERGENCE-01
EPIC=EPIC-CLINEMM-VTK-COMPLETION-CONVERGENCE-01
TERMINAL_DISPOSITION=D3 VCC03N_REDUNDANT_CONTINUATION_NOT_REPRODUCED
PRIMARY_PURPOSE=CAUSAL_REPRODUCTION
PRODUCTION_SEMANTIC_DELTA=ZERO (test-only additions: one witness + one dedicated
vitest bridge config; no production file, no runtime API, no wire field, no
counter, no receipt-store edit, no prompt-text heuristic)

## 1. Source identity and incident evidence

ENTRY_HEAD / ENTRY_TREE (W0): `f48407a95a848d1bba621901dca01a37c99f5e6a` /
`f26a21751e9d33deae59943b448d43548f306584` (branch `main`, tracked/index clean,
accepted predecessor `696b6c129ccc6c408016ffacbd3ed044df0cddf7` is an ancestor).
Protected stashes conserved: `cb839fdfc7e47df720c924c98b9ec6a744b0226d`,
`7e501263a5a52a1793458e4d273ab29f9622461d` (list before/after identical; no
pop/apply/drop/reset/push).

INCIDENT_ARCHIVE_SHA256_VERIFIED=6bf9de7b51dd2758847fbd65b5eab97e8bc08995cf5922f77612a2881e541664
(verified on the local copy in `~/Downloads`; archive preserved outside the repo,
never committed; no provider payloads, prompt text or secrets copied here).

INCIDENT_SOURCE_HEAD=2f20eb334e0df304f5e2046174916d670e026082
INCIDENT_SOURCE_TREE=65b5c167e3fca666f3cb246af25744b8167bd252

INCIDENT_SOURCE_RELATION: the installed incident source predates VTK-06-C2 (two
locally qualified kernels + overlay synchronization) and the TANC-01-C1
settlement-boundary work now present at ENTRY_HEAD. The exercised decision
seam — `BackgroundNotifyCoordinator.resolveObligation` (Path B settlement:
`discardQueuedWake`), `commitDeferredCanonicalObservations`,
`PendingPromptsController` queue/drain and the production
`discardQueuedWakeForJobIdOnHost` adapter — was compared at ENTRY_HEAD and is
the seam the witness drives. HISTORICAL_FIXTURE_RUN=NOT_EXECUTED: the witness
runs against ENTRY_HEAD (no disposable historical worktree was needed because
the discriminator measures the CURRENT production protocol; the historical
ordering is reproduced through legitimate producer ordering inside the witness).

## 2. Authority map (discovered from source at ENTRY_HEAD)

- Terminal publication → wake producer: `BackgroundNotifyCoordinator.consumeTerminal`
  → `dispatchAndTrackWake` → `enqueueTerminalWake`. Production host transport:
  `SdkController.buildSdkControllerEnqueueTerminalWake` →
  `sdkHost.send({ delivery: "queue" })` → `PendingPromptsController.enqueue`
  (`wake_created`, `pending_prompt_enqueued`).
- Consumer / continuation admission authority: `PendingPromptsController`
  (`scheduleDrain` → `drain` → `shiftCoalescedTerminalWakes` → `deps.send`
  (`pending_prompt_dequeued`, `continuation_scheduled`) → host `runTurn`).
  Drain refuses while `!session.agent.canStartRun()`, so a wake enqueued while
  a run is in flight stays QUEUED — the live incident ordering.
- Observation authority: `command_status` with
  `deferCanonicalObservationSettlement: true` registers a deferred observation
  (`recordDeferredCanonicalObservation`); the production host hook
  `onToolResultCommitted` → `commitDeferredCanonicalObservations` settles it
  (result-must-carry-observation check) → `resolveObligation` (Path B) →
  `discardQueuedWake` → `discardQueuedWakeForJobIdOnHost` (exact
  `BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX` + `Job: <jobId>` match over the
  host `pendingPrompts` list/delete).
- Completion barrier / ELM: `SdkSessionEventCoordinator` BCB predicate
  `outstandingAutonomousWork = pendingPromptAuthorityUnknown || pendingPromptsKnown>0
  || activeNotifyCount>0 || perJobOutstandingNotifyWork`;
  `suppressOriginatingCompletion = wasWakeDelivered`. Pending-prompt count is
  wired from the host queue (`sdkHost.pendingPrompts("count")`), so the BCB's
  `pendingPromptsKnown` is the SAME physical queue the acknowledgement retires.

## 3. The matched production witness (N01 / N02 / N03)

File: `apps/vscode/src/sdk/__tests__/pending-prompt-completion-convergence-vcc03n.witness.test.ts`
Config: `apps/vscode/vitest.config.vcc03n.ts` (mirrors the incumbent
TANC-01-C1-W2 bridge config; the incumbent configs were NOT modified).
Run: `cd apps/vscode && bun x vitest run --config vitest.config.vcc03n.ts`

Composition (all REAL, only the model transport and the deterministic ordering
are scripted):
`LocalRuntimeHost` → `AgentRuntime` → REAL background `CommandJobManager`
subprocess (`printf 'VCC03N_OK\n'`) → REAL `command_status` tool with
`deferCanonicalObservationSettlement: true` → REAL runtime conversation commit
→ REAL `onToolResultCommitted` hook → `commitDeferredCanonicalObservations`
→ Path B settlement → REAL `discardQueuedWakeForJobIdOnHost` over the host
`pendingPrompts` list/delete → REAL `PendingPromptsController` queue and drain
→ REAL host continuation admission (`runTurn({ delivery: "queue" })`).

ONE variable between N01 and N02: whether the authoritative terminal
publication (`consumeTerminal`, wake creation) precedes the observation
settlement.

| Arm | Publication | Observation committed | Queue while run active | Queue after settlement | Runs | Wake-driven runs | Discard outcome | Notify decision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| N01 | AFTER settlement | yes (authentic) | 0 | 0 | 1 | 0 | `not_found` | `no_marker` |
| N02 | BEFORE settlement (during the active run) | yes (authentic) | 1 (exact wake prompt for the observed job) | 0 | 1 | 0 | `discarded` (jobId + promptId) | `drained` |
| N03 (conservation control) | BEFORE, observation NEVER made | n/a | 1 (same authentic wake) | 0 | 2 | 1 | none | `drained` |

Measured facts (actual console output of the passing witness; job/prompt ids
are per-run identities, not stable constants):

- N02 `queueWhileRunActive[0]` is the real formatted wake prompt
  (`A background command you asked to be notified about … Job: <jobId> …`),
  created while the run was in flight, so the quantized drain could not start
  a run (mirrors the live incident's queued-but-undrained state).
- In N02 the committed `command_status` handoff carried the authentic terminal
  observation (`ok: true`, `jobId`, `state: "exited"`), the deferred record was
  settled at the commit (`markersAfterSettlement = 0`,
  `deferredAfterSettlement = 0`), and the settlement's Path B arbitration
  RETIRED the queued wake: `discardOutcome = { kind: "discarded", jobId,
  promptId }`, physical queue = 0, and NO wake-driven run was admitted
  (`wakeDrivenRuns = 0`, `modelRuns = 1`).
- N03 shows the control: the SAME queued wake, left UNOBSERVED, is NOT
  discarded; the drain starts exactly one continuation run
  (`wakeDrivenRuns = 1`, `modelRuns = 2`). So the witness does not blanket
  discard background prompts and does not treat terminal jobs as automatically
  acknowledged.

INTERPRETATION (honest classification): under the exercised production
composition the state "a queued wake for an already authoritatively observed
terminal result still drives an additional model run" is NOT reachable — the
acknowledgement retires the queue entry before the drain. Primary pair
N01/N02 + conservation control N03 ⇒ TERMINAL_DISPOSITION = D3
(VCC03N_REDUNDANT_CONTINUATION_NOT_REPRODUCED). No repair is authorized by
this evidence. N04 (new authorized user work), N05 (repeated identical
notification) and N06 (enqueue/claim race) were NOT built: the primary pair
was already decisive for the exercised protocol, and the ACT forbids a
sprawling fixture campaign. They remain explicit unexecuted controls.

## 4. Gates actually executed (exit status observed, not wrapper success)

| Gate | Command | Result |
| --- | --- | --- |
| VCC-03N witness | `cd apps/vscode && bun x vitest run --config vitest.config.vcc03n.ts` | PASS 1 file / 1 test (N01+N02+N03), exit 0 |
| Incumbent continuation/host seam | `bun x vitest run --config vitest.config.tanc01c1-w2.ts` | PASS 1 file / 2 tests |
| Incumbent conservation (VCC-03R / VCC-03S / TANC-01 RED) | `bun x vitest run --config vitest.config.ts src/sdk/__tests__/cancellation-observation-settlement-vcc03s.real-seam.test.ts src/sdk/__tests__/runtime-abort-commit-vcc03r.real-seam.test.ts src/sdk/__tests__/terminal-await-notification-coalescence01.tanc01.red.test.ts` | PASS 3 files / 10 tests |
| Extension typecheck | `cd apps/vscode && bun run check-types` | exit 0 (`TYPECHECK_EXIT=0`) |

The witness file was added to the `apps/vscode/tsconfig.json` exclude list
(the same RBE01 exclusion the incumbent TWQC01 / TANC-01-C1 bridge witnesses
carry, because it imports the bridge-only `@cline-internal/core/...` surface).
This is test-infrastructure only: no production source changed.

Deliberately NOT run: the full test suite, Dafny/proof regeneration, VSIX
packaging or installation. PRE-EXISTING failures: none encountered in the
executed selection; the VTK-06 restoration STALE/RECOVERY fixture is separate
backlog and was not touched.

## 5. Live incident relation (honesty boundary)

LIVE_DUPLICATE_SUBMISSION=ESTABLISHED (two submit_and_exit tool calls recorded
at 07:22:10.496 and 07:22:16.757).
LIVE_DUPLICATE_AUTHORITATIVE_COMMIT=NOT_ESTABLISHED (one
`task_completion_committed` at 07:22:16.808, origin `deferred_continuation`).
HISTORICAL_INCIDENT_REPAIR=NOT_CLAIMED.

The live export contains `terminal_observation_deferred` (registered) and
`terminal_observation_publication decisionClass=delivered` records for both
jobs but NO `terminal_observation_commitment` rows, and no identity joins the
specific queued prompt to the second run (`pending_prompt_drain` origin does
not establish prompt kind). Capture loss (BJLA evictions 921, truncations 508,
export omissions 2) is material. Therefore the live second run cannot be
attributed from this evidence to an acknowledged-but-retained queue item; the
executed discriminator shows the CURRENT production protocol retires that
queue item at the acknowledgement, so the live observation would require
either an unrecorded failed/absent settlement or a different mechanism.

PENDING_PROMPT_CAUSAL_IDENTITY_LIVE = NOT OBSERVED (highest-value missing
discriminator: producer-to-prompt causal id + observation commitment /
revision in the export). PENDING_PROMPT_CAUSAL_IDENTITY_FIXTURE = the exact
typed queue-wake identity (`jobId` + `promptId` in the N02 `discardOutcome`;
the wake prompt text bound to the observed `jobId`).

OBSERVATION_ACK_AUTHORITY / IDENTITY / REVISION = production
`commitDeferredCanonicalObservations` → `resolveObligation` (Path B) →
`discardQueuedWakeForJobIdOnHost`; identity = `(sessionId, jobId, promptId)`
from the host queue; revision = the deferred-record revision carried by the
committed handoff (observed = settled to 0 pending records after commit).

OUTSTANDING_AUTONOMOUS_WORK_CAUSE (live, first submission) = the BCB predicate
was true ONLY because `pendingPromptsKnown > 0`; all other inputs
(`pendingPromptAuthorityUnknown`, `activeNotifyCount`,
`perJobOutstandingNotifyWork`, unconsumed owned terminal jobs) were false/zero.
Under the exercised composition, that pending prompt is retired by the
observation settlement before the BCB can read it.

FIRST_COMPLETION_INTENT_VALIDITY = the first submission was HELD
(`suppress_originating_completion`), not rejected for substantive reasons and
not proven to have reopened a completed task.

## 6. Required terminal account

```
ACT_ID=ACT-CLINEMM-VCC-03N-PENDING-PROMPT-COMPLETION-CONVERGENCE-01
TERMINAL_DISPOSITION=D3 VCC03N_REDUNDANT_CONTINUATION_NOT_REPRODUCED
ENTRY_HEAD / ENTRY_TREE=f48407a95a848d1bba621901dca01a37c99f5e6a / f26a21751e9d33deae59943b448d43548f306584
SUBJECT_HEAD / SUBJECT_TREE=the commit carrying this evidence record (FINAL_HEAD reported in the terminal report)
PROTECTED_STASHES_CONSERVED=yes (cb839fdfc7e47df720c924c98b9ec6a744b0226d, 7e501263a5a52a1793458e4d273ab29f9622461d)
INCIDENT_ARCHIVE_SHA256_VERIFIED=6bf9de7b51dd2758847fbd65b5eab97e8bc08995cf5922f77612a2881e541664
INCIDENT_SOURCE_RELATION=incident source 2f20eb334 predates VTK-06-C2 and TANC-01-C1; witness runs at ENTRY_HEAD over the same decision seam
HISTORICAL_FIXTURE_RUN=NOT_EXECUTED
PRODUCTION_SEMANTIC_DELTA=ZERO
EVIDENCE_CLASS=executable matched production-seam characterization witness + frozen incident archive review
ACTUAL_QUEUE_PRODUCER / CONSUMER / ADMISSION_AUTHORITY=consumeTerminal→enqueueTerminalWake→host pendingPrompts enqueue / PendingPromptsController.scheduleDrain→drain→shiftCoalescedTerminalWakes→deps.send / host runTurn
FIRST_COMPLETION_INTENT_VALIDITY=held (suppress_originating_completion); not a substantive rejection; not proven reopened
OBSERVATION_ACK_AUTHORITY / IDENTITY / REVISION=commitDeferredCanonicalObservations→resolveObligation(Path B)→discardQueuedWakeForJobIdOnHost; identity (sessionId, jobId, promptId); revision = deferred record settled at the committed handoff
N01=one run, 2 provider dispatches, queue 0, discardOutcome not_found, no wake, no phantom debt
N02=queue 1 (authentic wake) while run active → settlement retires it (discarded) → queue 0, 1 run, 0 wake-driven runs
N03=queue 1 (same authentic wake) unobserved → not discarded → 2 runs, 1 wake-driven run (conservation preserved)
N04=NOT EXECUTED (primary pair decisive)
N05=NOT EXECUTED (primary pair decisive)
N06=NOT EXECUTED (primary pair decisive)
MATCHED_DISCRIMINATOR=publication-before-settlement (N02) vs settlement-before-publication (N01) + unobserved-wake conservation control (N03)
FIRST_FAILED_OR_UNAVAILABLE_TRANSITION=none reproduced in the exercised protocol; live: observation-commitment transition unobservable in the export
OUTSTANDING_AUTONOMOUS_WORK_CAUSE=live first submission: pendingPromptsKnown>0 only; the reproduced-state analog is retired by the acknowledgement before the barrier reads it
PENDING_PROMPT_CAUSAL_IDENTITY_FIXTURE=typed queue identity (sessionId, jobId, promptId) in N02 discardOutcome; wake prompt bound to the observed jobId
PENDING_PROMPT_CAUSAL_IDENTITY_LIVE=NOT OBSERVED (missing commitment rows / prompt→run join)
CONTINUATION_ADMISSION_REASON=only N03 (genuine unobserved result): PendingPromptsController drain dispatch; none in N01/N02
MODEL_RUNS / REQUESTS / SUBMISSIONS / COMMITS_BY_ARM=N01 runs=1 requests=2 submissions=0 commits=1(observation)/N02 runs=1 requests=2 submissions=0 commits=1/N03 runs=2 requests=2 submissions=0 commits=0(no observation)
GENUINE_WORK_AND_NOTIFICATION_CONSERVATION=N03 proves an unobserved terminal result is still delivered; N02 proves the acknowledged redundant wake is retired, not silently lost
REMAINING_QUEUE / OBSERVATION_DEBT=0 / 0 in all arms after settlement or drain
HISTORICAL_CAUSALITY=CAPTURE_INSUFFICIENT for full live attribution; no historical repair claim
LIVE_DUPLICATE_SUBMISSION=ESTABLISHED
LIVE_DUPLICATE_AUTHORITATIVE_COMMIT=NOT_ESTABLISHED
HISTORICAL_INCIDENT_REPAIR=NOT_CLAIMED
FORMAL_PROOF_EXPANSION=NOT_EXECUTED
INSTALLED_ARTIFACT / LIVE_QUALIFICATION=NOT_EXECUTED
GATES=witness PASS (1/1); tanc01c1-w2 PASS (2/2); vcc03s+vcc03r+tanc01 PASS (10/10); check-types exit 0
REOPEN_CONDITION / SUCCESSOR_AUTHORIZATION=reopen only with a witness in which an acknowledged (settled) terminal observation still leaves a live queue entry that drains into a run, or with the live producer-to-prompt causal id + observation commitment row; no repair authorized by D3
```

## 7. Formal successor boundary (record only, not modelled)

Freeze-able production inputs/effects discovered for a later VCC-04B: completion
intent identity/validity (submit path validity, not just acceptance), pending
prompt identity/class (`promptId`, `jobId`, delivery), authoritative
observation status/revision (deferred record + settlement outcome), queue
admission/claim/drain outcomes (`wake_created`, `pending_prompt_enqueued`,
`pending_prompt_dequeued`, `continuation_scheduled`), legitimate work/recovery,
runtime admission (`runTurn`), completion commit and terminal publication.
Candidate invariants remain candidates, not proofs — notably: an observed
terminal result must not produce an additional model run unless an independent
authoritative obligation exists (N03 defines the legitimate case), and
notification conservation must hold in both directions. No LemmaScript/Dafny
change in this ACT.


