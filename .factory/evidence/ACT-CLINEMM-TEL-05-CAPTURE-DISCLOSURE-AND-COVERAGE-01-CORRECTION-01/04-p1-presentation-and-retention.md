# TEL-05 CORRECTION-01 — P1 — Bounded presentation and retention truth

## RED (observed with only the repairs reverted, witnesses kept)

    # reverted: the disclosure eviction + the orphan bound in the webview
    # store; the BOCOR reset accounting; the liveness shrink accounting

    cd apps/vscode
    bunx vitest run --config vitest.config.ts src/sdk/__tests__/tel05-selection-truth.test.ts
    cd apps/vscode/webview-ui
    bunx vitest run src/components/chat/task-header/buttons/ReportTaskProblemButton.tel05.test.tsx

Observed RED output (verbatim):

     x E07 the recorder RESET semantics are CONSISTENT across the two rings 5ms
     x E07 SHRINKING a ring is an ACCOUNTED eviction, not a silent drop 0ms
    Failed Tests 2
    AssertionError: expected 8 to be +0 // Object.is equality
    AssertionError: expected +0 to be 1 // Object.is equality
     Test Files  1 failed (1)
          Tests  2 failed | 20 passed (22)

     x TEL-05 U13-U14 — the capture request lifecycle > U15c the disclosure state is BOUNDED by the acknowledgements it belongs to 3ms
     x TEL-05 U13-U14 — the capture request lifecycle > U15 the disclosure-open state is evicted WITH its acknowledgement 1ms
    Failed Tests 2
    AssertionError: expected true to be false // Object.is equality
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  2 failed | 18 passed (20)

## GREEN (the same suites after the repairs were restored)

    cd apps/vscode
    bunx vitest run --config vitest.config.ts src/sdk/__tests__/tel05-selection-truth.test.ts
     Test Files  1 passed (1)
          Tests  22 passed (22)

    cd apps/vscode/webview-ui
    bunx vitest run src/components/chat/task-header/buttons/ReportTaskProblemButton.tel05.test.tsx
     Test Files  1 passed (1)
          Tests  20 passed (20)

## 1. Disclosure-open state removed when its acknowledgement is evicted

`apps/vscode/webview-ui/src/components/chat/task-header/incidentCaptureAcknowledgementStore.ts`

The disclosure state is transient presentation state FOR ONE
acknowledgement. `evictIfNeeded` now deletes the disclosure state
together with the acknowledgement it belongs to, so a disclosure can
never outlive its subject — a disclosure that survived its subject was
presentation state with no subject, and an unbounded leak that also
re-opened a panel for a capture the operator could no longer see.

Witness: U15 — the acknowledgement is evicted and its disclosure state
goes WITH it.

## 2. The pending-request eviction policy — documented AND tested

THE POLICY: a PENDING request is evicted on exactly the same terms as a
settled one — oldest-first, by the same bound, with no special
exemption. A pending entry is the oldest presentation state the store
holds, and exempting it would let the bound be exceeded by requests
alone.

THE CONSEQUENCE (stated, not hidden): an evicted pending request LOSES
ITS PRESENTATION. Its late response is then IGNORED — the entry no
longer carries its request identity, so the settle is a no-op and the
operator is never shown an acknowledgement for a capture whose
presentation was evicted. The HOST remains the authority on what was
captured; the webview only stops presenting an entry it no longer
holds.

Witness: U15b — the pending entry is evicted like any other, and its
late response is ignored.

## 3. Presentation memory stays BOUNDED

Two bounds now hold:

  - the disclosure set is a SUBSET of the acknowledgement keys
    (`setIncidentCaptureDisclosureOpen` refuses to open a disclosure
    for a task that holds no acknowledgement, because such an entry
    would have no acknowledgement to be evicted WITH and would never be
    reclaimed);
  - every disclosure entry is reclaimed together with its
    acknowledgement (see 1).

Both sets are therefore bounded by the SAME `MAX_ENTRIES` bound.

Witness: U15c — the orphan disclosure is never retained.

## 4. Ring-global eviction information in the EXISTING host gap explanation

`apps/vscode/src/sdk/incident-gap-report.ts` — `renderGapLine` now
carries the eviction clause:

    the recorder has evicted N record(s) (ring-global; whether any
    belonged to this subject is unknown, so no subject-specific loss is
    established);

The count is RING-GLOBAL: it never establishes that this subject lost
a record, and it never claims the subject produced none.

Witness: E05 — the host-generated gap explanation contains "ring-global"
and "evicted", and does NOT contain "subject-specific loss established".

## 5. The FOUR retention states are distinguishable

  1. NO RETAINED RECORDS — the canonical reason `no_records`;
  2. NO MATCHING RETAINED RECORDS — the canonical reason
     `no_matching_records`;
  3. GLOBAL RECORDER EVICTION — the published `evictedRecordCount` and
     the ring-global eviction clause;
  4. UNKNOWN SUBJECT-SPECIFIC RETENTION LOSS — the clause's explicit
     "whether any belonged to this subject is unknown".

Witnesses: E11 (states 1 and 2) and E12 (states 3 and 4).

## 6. Zero retained records never claims zero EMITTED events

`renderGapLine` adds, when both the retained and the selected counts
are zero:

    zero retained records does not establish that no record was emitted;

The retained count describes what the ring still holds; it says nothing
about what the subject ever produced.

Witnesses: E11 (the clause is present for the no-records case) and E12
(the clause is ABSENT when records ARE retained but none match — the
absence there is a "no matching retained records" absence, not a
"nothing retained" one).

## 7. The recorder test-only reset semantics are CONSISTENT

`background-owner-correlation.ts` — `clearBackgroundOwnerCorrelationCaptureRecords`
now resets the eviction counter, exactly as
`clearBackgroundJobLivenessAuthorityCaptureRecords` already did. The
counter is part of the ring's observable state: it is what separates a
legitimate absence from an unknown one. A reset that cleared the
records but LEFT the counter behind would make a freshly cleared ring
report evictions that never happened, and would let one test's
evictions leak into the next one's report.

SHRINKING a ring is also an ACCOUNTED eviction: both
`setBackgroundJobLivenessAuthorityCaptureBufferSize` and
`setBackgroundOwnerCorrelationCaptureBufferSize` now count the dropped
records. An unaccounted drop is exactly the defect the counter exists
to close.

Witnesses: E07 (the reset is consistent across the two rings, and the
published inventory agrees) and E07 (shrinking a ring is an accounted
eviction, not a silent drop).

## 8. The owner-session identity CANNOT span multiple task identities in production

THE QUESTION: the liveness source binds records by their OWNER SESSION
(no production producer stamps a task id). Does that binding preserve
TASK attribution, or can one owner session span multiple tasks?

THE PRODUCTION FACT: it cannot. In the VS Code host the task identity
IS the session identity:

  - `createTaskProxy(sessionId, ...)` derives `taskId` from the session
    id it is constructed with (`get taskId() { return currentSessionId }`);
  - `SdkTaskStartCoordinator.createAndSetTask(startResult.sessionId)`
    constructs it with the STARTED session's id; and
  - `SdkTaskStartCoordinator` also assigns `task.taskId =
    startResult.sessionId`.

So a task's id and its owner session are the SAME value, and an owner
session therefore names exactly ONE task. The owner-session binding
preserves TASK attribution, the source's `TASK_SCOPED` label is
truthful, and NO session-scoped relabelling is required. No
speculative per-task retention infrastructure was introduced.

Witness: E13 — against the REAL production factory, `proxy.taskId` and
`proxy.ulid` are the session id, and the source's `TASK_SCOPED` scope
with one selected record is preserved.

## The production boundary is the PRODUCTION one

E05 and E06 were moved off a shrunken test seam (a 4-record ring) onto
the ACTUAL production bound (the liveness ring holds 256 records), so
the witnesses exercise the real retention boundary rather than a
test-only approximation.
