# TEL-05 CORRECTION-01 — P1 — Capture request lifecycle

## The defect (RED)

The predecessor kept ONE boolean for the whole component and cleared it
ONLY when the OBSERVED TASK changed. A request that SUCCEEDED or FAILED
therefore left the button DISABLED for the rest of that task's lifetime:
the operator could capture once and never again, without switching tasks.

### Procedure

    cp apps/vscode/webview-ui/src/components/chat/task-header/buttons/ReportTaskProblemButton.tsx /tmp/tel05-button-fixed.tsx
    git checkout -- apps/vscode/webview-ui/src/components/chat/task-header/buttons/ReportTaskProblemButton.tsx
    cd apps/vscode/webview-ui
    bunx vitest run src/components/chat/task-header/buttons/ReportTaskProblemButton.tel05.test.tsx

### Observed RED output (verbatim)

     x TEL-05 U13-U14 — the capture request lifecycle > U13 the SAME mounted capture button is available again after its request settles 1050ms
     x TEL-05 U13-U14 — the capture request lifecycle > U13b the SAME mounted capture button is available again after a FAILED request 1027ms
     Test Files  1 failed (1)
          Tests  2 failed | 15 passed (17)

    AssertionError: expected true to be false // Object.is equality
    AssertionError: expected true to be false // Object.is equality

## The repair

`apps/vscode/webview-ui/src/components/chat/task-header/buttons/ReportTaskProblemButton.tsx`

  - the in-flight flag now carries the REQUEST IDENTITY
    (`{ taskId, requestId }`), not a bare task id;
  - the request's OWN outcome settles it, in a `finally` block, so it is
    cleared whether the request SUCCEEDED or FAILED;
  - the settlement is request-scoped: `settleInFlight(requestId)` clears
    the flag ONLY when the current in-flight request carries that exact
    identity, so a LATE response for an OLDER request can neither
    re-enable nor disable a NEWER request's state;
  - the request identity is minted BEFORE the request is sent, so
    CLICK-TIME TASK IDENTITY is preserved: a task switch while the
    request is outstanding cannot re-attribute the capture.

`apps/vscode/webview-ui/src/components/chat/task-header/incidentCaptureAcknowledgementStore.ts`

  - `settleIncidentCapture` now settles a request ONCE: a second settle
    for the same request id is a no-op, so an outcome the operator was
    already shown is never rewritten.

`apps/vscode/webview-ui/src/components/chat/task-header/incidentCaptureAcknowledgementText.ts`

  - a REJECTED capture RPC maps to an EXPLICIT compact failure label
    ("Capture failed") through the SAME status mapping as every other
    outcome — never the generic "Capture details" and never a claim that
    a capture happened.

## GREEN

    cp /tmp/tel05-button-fixed.tsx apps/vscode/webview-ui/src/components/chat/task-header/buttons/ReportTaskProblemButton.tsx
    cd apps/vscode/webview-ui
    bunx vitest run src/components/chat/task-header/buttons/ReportTaskProblemButton.tel05.test.tsx

    v src/components/chat/task-header/buttons/ReportTaskProblemButton.tel05.test.tsx (19 tests) 620ms
     Test Files  1 passed (1)
          Tests  19 passed (19)

## Witnesses

  - U13 — the REPEATED-CAPTURE witness: the SAME MOUNTED button accepts
    a SECOND capture after its request settles. NO task switch, NO
    header collapse and NO component remounting occur in this witness.
  - U13b — the SAME mounted button is available again after a FAILED
    request.
  - U14 — a rejected capture RPC maps to an explicit compact failure
    label.
  - U16 — an OLDER response can neither clear nor overwrite a NEWER
    request's state. Witnessed at the store level, because that is where
    the request identity lives: the component cannot produce two
    overlapping requests for one task, because its button is disabled
    while its own request is in flight.
  - U17 — the capture is attributed to the task observed at CLICK time;
    a task switch while the request is outstanding cannot re-attribute
    it, and the two tasks' entries settle independently.

## Acknowledgement conservation preserved

U05 (a completed acknowledgement survives a header collapse and
reopen), U06 (a capture requested before the collapse is still
acknowledged) and U07 (a response for task A never appears under task
B) continue to pass unchanged: the acknowledgement is held by the
task-scoped store, not by the component, so the new request-scoped
in-flight flag did not disturb the acknowledgement's lifetime.
