# W4 — LIVE QUALIFICATION CONTRACT (CORRECTION-01)

ACT: `ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02-CORRECTION-01`
Artifact under test: `dist/clinemm-4.1.26-eoc02c01.vsix`
(SHA-256 `61626fb9c24094ec6bf55fd63cc09136b8810ec8bd1a00bcf38cbe019af843b3`,
built from `SUBJECT_HEAD 06860d3c478fb3149d60b79d4f2fa91a7908e95a`).

**Status: `NOT_EXECUTED`.** No live extension host, no provider turn and no natural-model
workload were available in this environment. Nothing is substituted: source qualification
is **not** live qualification and this document claims no live result.

---

## A. What a live witness MUST show (all items required)

The repaired decision is the **unknown-owner** branch. A live pass requires evidence of
that specific decision, captured from the existing flight recorder (BOCOR /
background-owner-correlation records and the task's persisted conversation, phase
transitions and job lifecycle), not from a narrative recollection:

1. **Current task / session / epoch.** The task id, session id and the minter epoch in
   force at the decision instant.
2. **Running job identity.** The background `jobId` and the asynchronous `running`
   receipt from `CommandJobManager` (the same shape as the incident:
   `status=running`, `elapsedMs`, `deadlineRemainingMs`).
3. **Unattributable owner.** `activeJobs[N].ownerSessionId` recorded as `null`/absent
   for that job at the decision instant (BOCOR `activeJobs`).
4. **Exact-owner liveness guard false.** BOCOR `guardResult === false` with
   `guardAvailable === true`, i.e. the guard really answered rather than being unwired.
5. **Outstanding autonomous work retained.** The `done` boundary did NOT commit
   `awaiting_followup`: no `streaming → awaiting_followup` commit by
   `session-event-turn-complete-resumable-straggler-preserve` for that turn, and the
   header selector does not read `awaiting_followup` while the job runs.
6. **Actual deferred ownership decision.** Evidence that a deferral was admitted rather
   than silence (the turn did not simply stall): the subsequent terminal-idle
   re-evaluation must be attributable to the deferral.
7. **Job settlement.** The job's terminal publication (`exited` / `cancelled` /
   `deadline_exceeded` / `containment_failed`) and its removal from the active map.
8. **Observation delivery or explicit reconciliation.** Either the terminal result reaches
   the agent (the command card's terminal state, the tool result / follow-up message) or
   an explicit reconciliation record explains why it did not.
9. **Valid continuation or justified ownership release.** Either the agent continues and
   reaches `completed`, or the phase settles to `awaiting_followup` **after** the
   outstanding obligation is gone (and, if it is released while a job is still running,
   the release must be justified — with the CORRECTION-01 term in place it must not
   happen for an unattributable job).
10. **Installed/running artifact identity.** The SHA-256 of the VSIX actually installed
    and the version the running extension host reports, matched against §A of
    `W3-ARTIFACT-RECEIPT.md`.

## B. What does NOT count as qualification

- **A known-owner workload that merely succeeds** is a smoke test
  (`LIVE_SMOKE_PASS_REPAIRED_BRANCH_NOT_EXERCISED`). The repaired branch requires a job
  whose owner is *observed unattributable* at the decision instant (item 3).
- A run where the ownership guard was unavailable (`guardAvailable === false`) proves
  nothing about this repair — that is the separate, still-open `OC3` gap.
- A run in which the phase reaches `awaiting_followup` while the job had already
  finished does not exercise the deferral at all.
- A run whose evidence omits the decision-instant ownership tuple (the exact gap that
  left the original incident `CONSISTENT_BUT_UNPROVEN`) cannot qualify.

## C. Operator procedure (ordinary dogfood, no new infrastructure)

1. Install the exact-head artifact:
   `code --install-extension dist/clinemm-4.1.26-eoc02c01.vsix`
   (or VS Code → Extensions → `…` → *Install from VSIX…*). Confirm the installed version
   is `4.1.26` and the running extension host's bundle identity matches §A of the W3
   receipt.
2. Start a **bounded autonomous task** whose first step launches an asynchronous
   background command that outlives the turn, e.g.
   `sleep 25; printf '%s\n' eoc02c01-live-witness`.
3. Let the provider turn end **without** `attempt_completion`.
4. Do **not** intervene. Observe:
   - header/phase must **not** become `awaiting_followup` while the job runs;
   - the command card shows the job running with its Cancel affordance;
   - after the job terminates, the agent consumes the terminal result and continues
     (or the phase settles to `awaiting_followup` only once nothing is outstanding);
   - the task can still reach `completed`.
5. Capture from the existing recorders: task id, session id, epoch, `jobId`, the running
   receipt, `activeJobs[N].ownerSessionId` at the decision instant, `guardResult`,
   `guardAvailable`, the terminal publication, the deferral/re-evaluation event, the
   continuation decision, and the final phase.

No new live test infrastructure is introduced, no private-reasoning collection is
broadened, and no polling or forced provider request is added by this procedure.

## D. The precise remaining live witness

> **A live `done` event, during an ordinary autonomous task, while a real background
> command whose `ownerSessionId` is observed as `null` is still running, must (a) not
> commit `awaiting_followup`, (b) then settle through the terminal-idle re-evaluation to
> exactly one valid disposition after the job's terminal publication, with the terminal
> result neither lost nor consumed twice.**

Until that observation exists, the ACT remains
`EXECUTION_OWNERSHIP_CONTINUITY_SOURCE_QUALIFIED_LIVE_PENDING`.
