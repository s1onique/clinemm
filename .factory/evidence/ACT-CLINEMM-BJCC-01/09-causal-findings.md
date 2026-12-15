# 09 — Causal findings

Evidence classes follow §3 of the ACT. No finding claims historical attribution
to the screenshot incident unless the incident's own settlement state was
observable — it was not.

## FINDING BJCC01-F1 — the completion barrier keeps enumerating terminal identities whose results the model has already received

```
FINDING_ID: BJCC01-F1
OBSERVED_FAILURE: the TWL completion hold emitted the SAME text five times
  ("the work ledger is complete, but 2 background terminal results have not been
  observed yet") while the model performed FOUR batch drains and TWO single
  host-owned awaits, each returning every identity with ok:true and a terminal
  state (cancelled / exited 0).
EXPECTED_CONTRACT: a terminal observation of an owned terminal identity settles
  that identity's observation obligation; a settled identity cannot hold
  completion (TCD01 / BCB01 0.1).
EVIDENCE_CLASS: LIVE (transcript msgs 373-399). NOT_REPRODUCED executably here.
PRODUCTION_SEAM: BackgroundNotifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner
  (background-notify-coordinator.ts:3655-3675) read by
  ownedOutstandingTerminalObservations (task-work-ledger/session-host.ts:2495)
  via the provider registered at SdkController.ts:2344-2353.
FIRST_DIVERGENT_BOUNDARY: settlement inside the coordinator (which of
  notificationMarkers / heldTerminalResults / nonNotifyTerminalObservations
  retains the identity), NOT the hold's arithmetic and NOT scheduling. One
  accessor supplies both the batch identity list and the hold's set, so a drain
  returning ok:true for an identity the accessor still returns means the
  observation DELIVERED but settlement did not remove it.
NECESSARY_CONDITIONS: terminal identities owned by the session; a terminal TWL
  ledger; two or more outstanding identities (multi-identity branch); a
  single-job observation path returning a terminal snapshot without clearing the
  bucket that owns the identity.
CAUSAL_DISCRIMINATOR: hold the execution outcome and owner constant and vary only
  WHICH bucket owns the identity. A second discriminator: re-read the accessor
  immediately before and after one drain call; the count must fall by exactly the
  number of ok:true terminal entries returned.
ABLATION_OR_COUNTERFACTUAL: not performed; the decisive suite cannot attach a
  ledger in this checkout.
STRONGEST_COUNTEREVIDENCE: the green HCE-01 witness shows a 256-identity batch
  drain emptying the accessor, so the drain CAN settle. The incident identities
  must therefore have been owned by a bucket the drain did not clear, or by a
  second representation of the same identity.
HISTORICAL_INCIDENT_RELATION: SYMPTOM_CORRESPONDENCE_ONLY; H14 (installed runtime
  older than audited source) cannot be excluded.
PROPOSED_MINIMAL_CORRECTION: none authorized here. Successor obligation: witness
  the bucket provenance, then make settlement remove the identity from exactly the
  bucket that owns it (one settlement authority over the three representations).
  Do NOT relax the barrier.
REMAINING_UNKNOWN: which bucket retained the identities; whether held queue and
  non-notify observation represented the same logical fact; whether the installed
  4.1.26 build differs from 6b4aa5e5 in this seam.
```


## FINDING BJCC01-F2 — a terminal notification is delivered for an already-settled observation

```
FINDING_ID: BJCC01-F2
OBSERVED_FAILURE: notification msg 305 reported job cmd_mxoxbdte796fswu9
  "reached a terminal state (exited, ExitCode 0)" AFTER the model had already
  awaited that same job to exit 0 at msg 95. The delivery started a new turn.
EXPECTED_CONTRACT: a notification delivers an observation that is still owed; an
  observation already settled by an explicit await is not owed.
EVIDENCE_CLASS: LIVE.
PRODUCTION_SEAM: coordinator notify path (notificationMarkers -> wake enqueue ->
  provider handoff) versus Path B resolution from awaitTerminal
  (command-status-tool.ts L394-430).
FIRST_DIVERGENT_BOUNDARY: the wait-resolved settlement did not suppress or
  coalesce the already-queued wake for that identity at delivery time.
NECESSARY_CONDITIONS: notify-enabled job; explicit await reaching terminal state
  while a wake is already queued; delivery boundary eligible afterwards.
CAUSAL_DISCRIMINATOR: hold identity and terminal state constant; vary only whether
  the pre-delivery state is "awaited to terminal" vs "not observed". The wake must
  be discarded only in the first case.
ABLATION_OR_COUNTERFACTUAL: not performed (unit seams a2w0w1/hoba01 pass).
STRONGEST_COUNTEREVIDENCE: `discardQueuedWake` exists precisely to remove a wake
  Path B superseded; the visible redundancy may be delivery already in flight.
HISTORICAL_INCIDENT_RELATION: this redundancy IS part of the observed incident.
PROPOSED_MINIMAL_CORRECTION: successor obligation (BJCC-03): extend the existing
  `discardQueuedWake` coverage to the delivery boundary. No new counter.
REMAINING_UNKNOWN: whether the wake was queued before or after the await resolved.
```

## FINDING BJCC01-F3 — the invocation card collapses "tool invocation completed" into "command completed"

```
FINDING_ID: BJCC01-F3
OBSERVED_FAILURE: operator observed a background-command invocation presented as
  "Completed" while its returned payload reported status=running.
EXPECTED_CONTRACT: tool invocation completed != background command completed.
EVIDENCE_CLASS: LIVE (operator) + STRUCTURAL (source).
PRODUCTION_SEAM: the background launch result shape
  ({status:"running", jobId, await:{...}}) projected onto the invocation card.
FIRST_DIVERGENT_BOUNDARY: the UI projection, not the execution mechanics. The
  execution authority was truthful: the job WAS running and the invocation HAD
  completed.
NECESSARY_CONDITIONS: a background launch that returns before the job terminates.
CAUSAL_DISCRIMINATOR: hold the execution state constant (running) and vary only
  the projection; a truthful projection separates the two subjects.
ABLATION_OR_COUNTERFACTUAL: not performed (GUI drive is operator-only).
STRONGEST_COUNTEREVIDENCE: none; the collapse is visible in the result shape.
HISTORICAL_INCIDENT_RELATION: DIRECT (operator-visible symptom).
PROPOSED_MINIMAL_CORRECTION: successor obligation (BJCC-04): present job state and
  invocation state as distinct fields.
REMAINING_UNKNOWN: the exact label the webview renders for a running launch.
```

## FINDING BJCC01-F4 — the barrier's outstanding-observation provider fails open

```
FINDING_ID: BJCC01-F4
OBSERVED_FAILURE: ownedOutstandingTerminalObservations answers [] on any provider
  exception (session-host.ts:2501-2504), which RELEASES the completion hold.
EXPECTED_CONTRACT: a barrier must not release on an unreadable authority; the
  unreadable case is "not established", not "nothing owed".
EVIDENCE_CLASS: STRUCTURAL (source), not live-observed.
PRODUCTION_SEAM: task-work-ledger/session-host.ts:2495-2505.
FIRST_DIVERGENT_BOUNDARY: the provider error branch.
NECESSARY_CONDITIONS: the host provider throws while an owned terminal
  observation is outstanding.
CAUSAL_DISCRIMINATOR: inject a throwing provider with one outstanding identity and
  compare the hold decision against a provider returning that identity.
ABLATION_OR_COUNTERFACTUAL: not performed.
STRONGEST_COUNTEREVIDENCE: the fail-open is documented as preserving incumbent
  semantics for hosts without a coordinator; the harm requires a throwing host
  provider, which may be unreachable in production.
HISTORICAL_INCIDENT_RELATION: NONE (opposite direction from F1).
PROPOSED_MINIMAL_CORRECTION: recorded for BJCC-02 triage only; not authorized.
REMAINING_UNKNOWN: whether a production host provider can throw.
```

## H-classification of the incident

`H9_SETTLEMENT_OR_RECONCILIATION_FAILURE` leads for F1;
`H13_EXPECTED_DEFERRAL_MISLEADINGLY_PRESENTED` + `H11_STALE_UI_PROJECTION`
explain F3; `H5_OBSERVATION_OWNERSHIP_CONFLICT` cannot be excluded for F2. F1 is
NOT `H12_MODEL_ORCHESTRATION_INEFFICIENCY`: the model performed exactly the
action the hold demanded, repeatedly, and was refused each time.
