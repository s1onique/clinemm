# MPS-04-C3 I4e — the CANCELLATION terminal publication carries the optional skill-exposure section

`I4-CANCELLED-RECEIVING-PATH|WITNESS-EXECUTED`

## Source delta

`apps/vscode/src/sdk/sdk-task-control-coordinator.ts` — at the REAL cancellation terminal
publication (the incumbent `resume_task` ask row built in `cancelTask()`), the host-owned cut is
now stamped as an INDEPENDENT OPTIONAL sibling of the ledger telemetry:

- `resumeMessage.skillExposureReport = cutSkillExposureReportForSession(sessionId, { windowComplete: false })`
- bound to `sessionId` — the session ACTUALLY cancelled, never "the active session";
- inside `try { … } catch { }`, so a throwing or absent observer can never affect the cancellation;
- the window-completeness fact stays `false`: no route-coverage authority exists yet, so the
  published section is the honest `unavailable` state with NULL totals — never a fabricated zero.

The incumbent row is unchanged: `type: "ask"`, `ask: "resume_task"`, `text: ""`. The section is a
SIBLING FIELD, so the model-visible bytes are untouched.

## Executed witness

`apps/vscode/src/sdk/__tests__/mps04c3-i4e-cancel-receiving.test.ts`
Command: `~/.bun/bin/bunx vitest run --root apps/vscode src/sdk/__tests__/mps04c3-i4e-cancel-receiving.test.ts`
Result: **3 passed (3)** — `command-job:cmd_my6y91mbpn06a9a2`.

The seam is the real `SdkTaskControlCoordinator.cancelTask()` (the same inert-option composition the
incumbent `terminal-telemetry-terminal-outcome.integration.test.ts` uses, with the production
telemetry resolver deliberately omitted). The registry scope is created through the real extension
seam (`skillExposureObserverForSession` + `recordSkillExposureSubmission`).

1. `publishes the resume_task row with an honest unavailable section and the text untouched`
   — the published `resume_task` ask row has `text === ""`, `skillExposureReport.coverage ===
   "unavailable"`, `totals === null`, `scopeId === SESSION_ID`, markdown contains `NOT zero`.
2. `releases the scope at the cancellation cut: a LATE observation cannot alter the row`
   — a genuine later submission recorded after the publication leaves the published report
   byte-identical (`JSON.stringify` equality) and a later resolve is `unavailable` with null totals.
3. `an unobserved scope still publishes the resume row with an explicit unavailable section`
   — no observed scope: the cancellation still publishes its row, `text === ""`, section explicit
   `unavailable`, `totals === null`, no throw.

## Touched check

`~/.bun/bin/bun -F clinemm check-types` → **exit 0** (`Done in 52.88 s`, `command-job:cmd_my6y96ju4xcpaejs`).

## Honest limits

- The section is `unavailable` with NULL totals BY CONSTRUCTION (no host route-completeness
  authority yet) — this increment proves the RECEIVING SEAM, not a populated report.
- Only the CANCELLATION path is wired here. The FAILED terminal (`say: "error"`) publication paths
  remain unwired for this section, and history persistence/restore of the section is NOT newly
  witnessed (the incumbent reopen path does not pass through the cancel seam, which is why a
  restored transcript cannot fabricate a section — an incumbent property, not a new receipt).
