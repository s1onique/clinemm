# C5 — W3 (c5-native-cq) executed state — BOUNDED PARTIAL, not qualified

Disposition for this child: **D2 residual** (native CQ not executed and not
ACCEPTED/CURRENT). Root stays BLOCKED/unattested. Nothing below is claimed as
passed qualification.

## Working copy / identities (clinemm-review)

| Role | Commit | Tree |
| --- | --- | --- |
| ENTRY | 8b472157fb628d0bc55486b5653ab40c5a0ef511 | fb47b2035413115889cb9e8f165d7033c63012ef |
| W2 candidate (Panel G test only) | 38129736e3691ee5262459947340b6584b927c88 | c03184c3315898aaa14e6919165f955bd9e08b27 |
| W3 candidate (SDT-02 roster +1) | 6fc5ff479a671ed10c1f620b875603a9aecda93b | 937c373b6e4c89f96e5a8a877d24e3a620b45555 |

## Measured native closure (incumbent exported probes — `measure-closure.ts`)

BEFORE the roster addition (at 38129736):

```json
{ "subject": "sdt02.revision-safe-formatter", "historicalRosterCount": 772,
  "currentRosterCount": 773, "closurePathCount": 734, "timingModuleInClosure": true,
  "completenessFailures": ["SDT02_CLOSURE_ROSTER_INCOMPLETE:apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts"],
  "inClosureNotInRoster": ["apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts"] }
```

AFTER adding exactly one genuine value-import row
(`apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts`, role
`value-import:extension-sdk`) to `SDT02_COMPOSED_SOURCE_INPUTS` — the historical
772 array is untouched:

```json
{ "subject": "sdt02.revision-safe-formatter", "historicalRosterCount": 772,
  "currentRosterCount": 774, "closurePathCount": 734, "timingModuleInClosure": true,
  "telemetryFilesInClosure": [
    "apps/vscode/src/sdk/task-work-ledger/session-host.ts",
    "apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-report.ts",
    "apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-projection.ts",
    "apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts" ],
  "completenessFailures": [], "inClosureNotInRoster": [] }
```

SDT-05 measurement (unchanged before/after):

```json
{ "subject": "sdt05.exact-content-search", "historicalRosterCount": 154,
  "currentRosterCount": 156, "closurePathCount": 132, "timingModuleInClosure": false,
  "telemetryFilesInClosure": [], "completenessFailures": [] }
```

**Applicability (measured, not inferred):**

- SDT-02 `sdt02.revision-safe-formatter` — **AFFECTED**. Its complete native
  value-import closure requires the timing module plus the changed telemetry
  modules `session-host.ts` and `terminal-telemetry-report.ts`.
- SDT-05 `sdt05.exact-content-search` — **NOT AFFECTED** by this telemetry
  change: its complete native closure (132 paths) contains no telemetry or
  timing module and reports zero completeness failures. Its mandatory
  membership and its unrelated NOT-CURRENT status are preserved, never waived.
