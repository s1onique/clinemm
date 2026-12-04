# W2 — Causal Discrimination and Necessity

**ACT:** `ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02`
**Work item:** W2 — Causal discrimination and necessity
**Disposition:** `OWNERSHIP_CAUSAL_MECHANISM_ESTABLISHED`

---

## W2.1 Proven causal mechanism

> At the `done`-without-committed-terminal-response boundary
> (`sdk-session-event-coordinator.ts:5940-6118`), the LHOWA01 predicate collapses an
> **unknown** job-owner identity into **"no running job"** (`?? false`, `:5959`).
> The collapse licenses `awaiting_followup` — i.e. relinquishment of autonomous
> execution ownership — even though the authoritative
> `CommandJobManager.active` map still holds a `state === "running"` job for the
> task. The boundary therefore grants itself permission to relinquish on
> *missing evidence of a running owner* rather than on *evidence of no running work*.

The violated production invariant is stated by the same file, for the same kind of
authority, twelve hundred lines earlier:

> `sdk-session-event-coordinator.ts:1735-1741` — "OWNER-SCOPE FAIL-CLOSED: a
> `containment_failed` entry whose owner is UNKNOWN (no owner recorded) cannot be
> proven to belong to another session, so it is **RETAINED (fail closed)**."

Site A (containment failures) fails **closed** on an unknown owner. Site B (running
jobs) fails **open** on the same unknown owner. That asymmetry is the defect.

### Failure shape

```text
unknown job owner  --(Site A posture)-->  RETAIN      (correct; conservative)
unknown job owner  --(Site B posture)-->  RELINQUISH  (defect)
```

## W2.2 Exercised production seam

| Element | Real production component |
|---|---|
| Job admission + running receipt | `CommandJobManager.start()` → `active.set(id, job)` (`:2582`) |
| Owner stamp | `ownerSessionId: context?.sessionId` (`:2566`) |
| Liveness authority | `CommandJobManager.hasRunningBackgroundJobForOwner()` (`:3860-3870`) |
| Identity snapshot (information availability) | `CommandJobManager.getActiveJobOwnershipSnapshot()` (`:3979-3993`) |
| Decision boundary | `SdkSessionEventCoordinator` `done` handler, Site B (`:5940-6118`) |
| Commit authority | `TurnStateTracker.setWithWriter` |

No production decision logic is stubbed. The process supervisor is deterministic
(`fakeSupervisor`), which removes wall-clock flakiness without touching the
ownership decision.

## W2.3 Discriminating evidence (executed)

All four witnesses were executed in one run at `ENTRY_HEAD`
`b0a59c771354b67d53a877803c1e2d9ccb8e1e79`. They differ **only** in the job's
stamped owner identity.

| Witness | `ownerSessionId` of the running job | `hasRunningBackgroundJobForOwner(active)` | Committed phase | Writer commits |
|---|---|---|---|---|
| `EOC02-CONSERVATION-C01` | `session-eoc02` (this session) | `true` | **not** `awaiting_followup` | 0 |
| `EOC02-RED-OC1` | `undefined` (unattributable) | `false` | **`awaiting_followup`** | ≥1 |
| `EOC02-CONSERVATION-C12` | `session-somebody-else` (different, known) | `false` | `awaiting_followup` | ≥1 |
| `EOC02-CONSERVATION-C05` | *(no job at all)* | `false` | `awaiting_followup` | ≥1 |

Reading the matrix: the decision is **identical** for "owner unknown", "owner is
another session" and "no job at all". Three materially different world-states are
mapped onto one outcome. Only the first of the three is unjustified.

The observable truth that makes OC1 unjustified is asserted *before* the turn ends,
so it is not inferred from the outcome:

```ts
expect(snapshot[0]).toMatchObject({ jobId, state: "running", ownerSessionId: undefined })
```

The information required to fail closed is therefore **already authoritative and
already wired into the coordinator** (`getActiveJobOwnershipSnapshot` is consulted
at `:6058` for the BOCOR record and is wired by `SdkController.ts:3235-3250`).
The defect is not missing information — it is an unused discriminating term.

## W2.4 Necessity / ablation

Ablation was performed at the test boundary rather than by disabling a production
guard, per W2.4's prohibition on disabling legitimate guards to show participation.

| Step | Manipulation | Result |
|---|---|---|
| 1 | Reproduce defect — owner `undefined` | `awaiting_followup` committed (RED fails) |
| 2 | Invert **only** the owner identity → `session-eoc02` | defect disappears; phase retained, 0 writer commits (C01 passes) |
| 3 | Restore owner `undefined` | defect returns (RED fails again) |

The single controlled difference between step 1 and step 2 is the stamped owner
identity. `CommandJobManager.start`, the coordinator, the translator state, the
pending-prompt authority, the notify counter and the commit authority are all held
constant. Necessity is therefore established: **the unknown owner identity is the
controlling condition**, not a correlate.

Corroborating necessity from source: `hasRunningBackgroundJobForOwner` requires
`job.ownerSessionId === ownerSessionId` (`:3865`). With
`job.ownerSessionId === undefined` that predicate is unsatisfiable for any
non-empty argument, and the argument is rejected outright when empty (`:3861-3863`).
The relinquishment is thus *structurally guaranteed* whenever the producer stamp is
absent — not probabilistic.

## W2.5 Excluded hypotheses

| ID | Hypothesis | Verdict | Discriminating evidence |
|---|---|---|---|
| H1 | Provider turn completion is incorrectly interpreted as task-level completion | **REFUTED** | Site B explicitly consults `outstandingAutonomousWork` before committing; C01 proves an owned running job suppresses the commit. Turn completion is not blindly equated with task completion. |
| H2 | A running background job loses its execution owner after the initial tool receipt | **REFUTED as stated / REFINED** | The job does not *lose* an owner: the record is intact and still `running` in the active map. The owner was **never established** (`ownerSessionId === undefined`). The refinement matters for the repair: nothing needs re-attaching; the decision must tolerate absence. |
| H3 | A terminal observation is registered but not delivered/consumed | **REFUTED (not implicated)** | The failure occurs entirely **before** any terminal event — the job is still `running` at the commit instant. Site A (the terminal-idle consumer) is never reached in the witness. |
| H4 | A valid continuation is rejected, lost or incorrectly deduplicated | **REFUTED** | No continuation is ever admitted or rejected. `deferredContinuation` is simply never created because `outstandingAutonomousWork` evaluates false. There is no candidate to lose or dedupe. |
| H5 | A resumable-straggler preservation branch releases ownership despite actionable continuation | **REFUTED (name-induced misattribution)** | The straggler-preserve guard at `:4942` *preserves* `resumable` and is not taken here. The release happens in the LHOWA01 **else** branch (`:6108-6117`). The writer id names its origin, not its semantics — see `W0.1`. |
| H6 | No-progress recovery exhausts and incorrectly maps the outcome to user follow-up | **REFUTED (not implicated)** | No no-progress recovery path participates. The witness reproduces on the first `done` event. |
| H7 | Session/task/epoch correlation invalidates an otherwise valid continuation | **REFUTED** | Identity is current and matching in every witness: C01 defers correctly under the *same* sessionId/taskId/epoch, so correlation does not invalidate. `marker.epoch`/`taskId`/`sessionId` checks are not reached. |
| H8 | A genuine model-requested stop or follow-up is misclassified | **REFUTED (for this defect)** | The witness has no `attempt_completion` and no explicit stop request. Legitimate follow-up (C05) still commits `awaiting_followup`, so the genuine path is conserved — the defect is that an *illegitimate* case is treated identically to it. |

## W2.6 Remaining unknowns

| Unknown | Status | Why it does not block the repair |
|---|---|---|
| Which producer condition made the owner unknown in the original incident: OC1 (absent `AgentToolContext.sessionId`) / OC2 (identity drift) / OC3 (guard unwired) | **UNRESOLVED** | The repair makes the decision fail-closed on the *observation* "running job with unattributable owner", which is correct under all three. Discriminating the producer is a separate P1 finding. |
| Whether the historical job was alive at `2026-12-04T09:14:06.765Z` | `UNAVAILABLE_FROM_TRACE` (incident liveness source selected 0/256) | The repair is justified by the invariant, not by the historical job's state. |
| Site A vs Site B in the original incident | Site B consistent (`previousPhase: "streaming"`), not proven | Both sites consult the same fail-open owner read; the W3 repair corrects the shared predicate term. |
| Whether an unwired/liveness-unavailable guard should also fail closed (OC3) | **Deliberately out of scope** | `BCAFG01-BYPASS` freezes "guard omitted ⇒ unchanged behaviour" and Hub/Remote omit the method by design. Flipping that is a larger blast radius than the proven cause, so it is recorded as a separate finding, not repaired here. |

## W2.7 Exact repair boundary

**Single location:** the LHOWA01 predicate at
`apps/vscode/src/sdk/sdk-session-event-coordinator.ts:6009-6013`.

**Single added term:** a fail-closed "unattributable running job" term, computed
from the **already-wired** `getActiveJobOwnershipSnapshot` option:

```text
unattributableRunningJob =
    ∃ job ∈ snapshot : job.state === "running" && job.ownerSessionId == null

outstandingAutonomousWork =
       ownerStillRunning
    || unattributableRunningJob        // <-- new fail-closed term
    || pendingPromptAuthorityUnknown
    || pendingPromptsKnown > 0
    || activeNotifyCount > 0
```

Boundaries the term must respect (pinned by the passing controls):

- a job owned by a **different known** session must **not** count (C12 preserved);
- a job owned by **this** session already counts via `ownerStillRunning` (C01 preserved);
- **no** job ⇒ no change (C05 preserved).

**What the repair is not:**

- not a new ownership registry (it reads the existing authoritative map through an
  existing, already-wired option);
- not a new protocol field or wire type;
- not a second decision-maker — it adds a term to the one existing predicate;
- does not suppress `awaiting_followup` generally (C05/C12 still commit it);
- does not force a provider request (it sets the existing `deferredContinuation`
  marker, which Site A already re-drives);
- does not alter Site A's containment posture, cancellation, approval, epochs,
  deduplication or TWL policy.

## W2.8 Historical incident causality

**Classification: `ORIGINAL_INCIDENT_MECHANISM_CONSISTENT_BUT_UNPROVEN`.**

The reproduced mechanism is consistent with the incident record on every checkable
point — same writer id, same `previousPhase: "streaming"`, same async running
receipt shape with a stable `jobId`, same unfinished autonomous obligation, and the
incident's own BOCOR capture (1/1 record) exists precisely to classify OC1/OC2/OC3.
But `ORIGINAL_INCIDENT_CAUSE_ESTABLISHED` is **not** claimed: host-ownership
diagnostics were disabled in the incident, the background-job-liveness source
selected 0 of 256 records, and the incident manifest lacks resolved
session/epoch/barrier identities. The precise missing observation that would settle
it is: **the `ownerSessionId` of the incident job at the commit instant**, plus
whether `AgentToolContext.sessionId` was populated at admission.


