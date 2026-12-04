# ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01

**Short ID:** TEL-04
**Epic:** ClineMM Observability and Flight Recorder
**Predecessors:** TEL-01, TEL-02, TEL-02-CORRECTION-01, TEL-03
**Authorization:** C1: GO
**Primary purpose:** Repair demonstrated evidence-acquisition and interpretation defects in the existing consolidated Flight Recorder.

---

## W0 — Repository authority and production reconnaissance

### W0.1 Repository entry

ENTRY_HEAD

    git rev-parse --show-toplevel  = /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
    git branch --show-current      = main
    git rev-parse HEAD             = 1f22306ea4be8e9a450254745c8e096cbb19beee
    git stash list                 = (empty)
    git worktree list --porcelain  = 1 live worktree + 2 `prunable` detached
                                     worktrees under /private/tmp (gitdir files
                                     already gone; nothing to preserve).

`git status --porcelain=v1` at entry reported an IN-FLIGHT TEL-04 delta plus the
ACT-04 named new modules. This is **not** `HALT_UNEXPECTED_TRACKED_DIRT`: the
dirt is the TEL-04 execution's own in-progress state (every path is either a
TEL-04 test file or a TEL-04 doc-commented production module). It was preserved,
inspected and continued rather than discarded.

### W0.2 Incident archive

The operator-provided archive
`clinemm-incident-manual-incident-mx8p4isl-1-xodd2q.zip`
(SHA-256 `0ff786d671cac4c8a66833f74840b25b433341d348365504d0d54bdd29a0d2a6`)
was **not present in the working tree** at entry. Per W0.2 the limitation is
recorded and the explicitly documented observations of §1 are used as the
reproduction targets. No claim of archive access is made.

### W0.3 Production seam map (actual files and symbols)

| Boundary | File | Symbol / authority |
|---|---|---|
| Webview capture action | `apps/vscode/webview-ui/src/components/chat/task-header/buttons/ReportTaskProblemButton.tsx` | `handleClick` → `UiServiceClient.reportTaskProblem({ observedTaskId })` |
| Host request | `apps/vscode/src/core/controller/ui/reportTaskProblem.ts` | `reportTaskProblem(controller, request)` |
| Command path | `apps/vscode/src/extension.ts` | `commands.CaptureTaskIncident` → `resolveActiveTaskIdForIncidentExport()` |
| Selected task resolution | `manual-incident-capture.ts` | `resolveSubject(input)` |
| Manual identity acquisition | `manual-incident-capture.ts` | `captureManualIncident` → `AutomaticIncidentIdentity` literal |
| Legacy incident collectors | `incident-evidence-seal.ts`, `automatic-incident-export-sources.ts` | `sealIncidentEvidence`, legacy source acquisition |
| Canonical evidence inventory | `automatic-incident-capture.ts` | `sealedEvidence.sources.inventory.entries` |
| Summary + coverage | `automatic-incident-capture.ts` | `buildAutomaticIncidentSummary` |
| Incident persistence | `automatic-incident-persistence.ts` | `persistAutomaticIncident` |
| Capture acknowledgement | `ReportTaskProblemButton.tsx` + `manual-incident-capture.ts` | acknowledgement text from `result.message` / `response.status` |
| Selected incident export | `automatic-incident-export.ts` | `buildAutomaticIncidentExportBundle` |

Documented searches:

* `"Capture retained with gaps"` — present ONLY as the acknowledgement string in
  `ReportTaskProblemButton.tsx`.
* `no_identity`, `exportOmissions`, `CAPTURE_INSUFFICIENT`, `model_behavior_trace`,
  `manual_operator_report` — all resolve to the modules above.

### W0.4 Bounded contract (frozen)

1. The capture request denotes **the task the operator was looking at at click
   time** (`observedTaskId`), never the host's later active task.
2. The host receives `observedTaskId`, plus its own `controller.task?.taskId`.
3. After clear + restoration the host holds **no live execution authority** for
   the task; only retained causal records remain.
4. A retained completion-incident capsule is the existing durable source that
   names a historical execution (`sessionId`, `epoch`, `coordinatorInstanceId`,
   `barrierId`).
5. Legacy and canonical acquisition diverge exactly at **identity**: the legacy
   joins require session/epoch; the canonical inventory accepts task scope.
6. The UI decides "gaps" from `response.status === "partial_capture"` only.
7. The reported behaviour still exists at ENTRY_HEAD (see W1/W2 below).

---

## Results (W1–W7)

**Terminal disposition:** `INCIDENT_CAPTURE_INTEGRITY_SOURCE_QUALIFIED_LIVE_PENDING`

### W1 exit — `HISTORICAL_IDENTITY_RECOVERABLE_AND_BOUND`

Three bounded repairs at the real seams: the resolved identity is used instead
of a hardcoded literal; the LIVE authority is actually supplied
(`SdkController.getLiveExecutionIdentity()` wired into `reportTaskProblem` and
`commands.CaptureTaskIncident`); and — after catching my own over-promotion — a
HISTORICAL binding is confined to `subject.identityResolution` and never written
into `incident.identity` nor used to seal evidence. RED `7 failed | 6 passed`,
GREEN `13 passed`.

### W2 exit

Legacy summary, canonical inventory, coverage and manifest are mutually
consistent at their scopes. Historical task-scoped facts are stated WITH their
scope and source; the legacy `completionCommitted` boolean is unchanged with an
additive typed `completionCommittedObservation`; `loss` states actual record loss
only, with the omission count preserved in `exportOmissions` and the stage still
`partial_capture`. RED `3 failed | 4 passed`, GREEN `9 passed`.

### W3 exit

Reproduced selector defect, RED-preceded and repaired. The producer never stamps
`taskId`, so the task-id join excluded every production record for every task.
Selection is now session-bound for the task-less production shape and task-bound
when a record names a task. RED `2 failed | 5 passed`, GREEN `7 passed`. Adjacent
collectors verified NOT defective.

### W4 exit

Actionable, host-authoritative acknowledgement. `buildIncidentGapAcknowledgement`
is the single interpretation, derived from the incident's own retained inventory;
the button renders the host's headline verbatim and discloses the full report. No
proto or public-contract change, no client-side evidence authority. GREEN host
`6 passed`, GREEN DOM `5 passed`.

### W5 exit

Matrix C01–C25 and adversaries executed; all rows mapped to witnesses with the
predecessor TEL-02/TEL-03 suites reused rather than duplicated. GREEN matrix
`11 passed`. **ACT-owned failures: zero**, established by differential baselining
(ENTRY_HEAD 22 failures = the same 8 non-TEL-04 plus 14 TEL-04 RED witnesses).

### W6 exit

Exact subject established; VSIX assembly blocked. SUBJECT_HEAD
`81d4bbbbcafc43a38ffee34b3164980958f4d435`, tree clean, production bundle
`apps/vscode/dist/extension.js` 27,076,723 bytes SHA-256
`767fac2514fd66b65c6673272614d380b776426e98d628c3e4ebe32b202a9f93`. VSIX not
produced: the dogfood packager hit `EPERM` on the node-gyp cache and `vsce` hit a
`secretlint` `EISDIR`. Both pre-existing and unrelated to incident capture.

### W7 exit — `SOURCE_QUALIFIED_LIVE_PENDING`

No TEL-04 artifact could be installed and no operator UI interaction was
available, so the L1–L4 sequence was not run and source witnesses were not
substituted for live evidence. Remaining live obligations are recorded in
`01-receipt.md`.

### Acceptance criteria

A01–A19 satisfied. A17 is satisfied for the exact subject and bundled artifact;
the VSIX artifact identity is recorded as NOT PRODUCED with its blockers rather
than fabricated. A18 is satisfied by the honest pending classification. Section 4
(temporary diagnostics) is NOT_APPLICABLE — none were introduced.

### Evidence

`.factory/evidence/ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01/`

- `00-terminal-report.md` — the fourteen required answers
- `01-receipt.md` — ENTRY_HEAD / SUBJECT_HEAD / artifact identity / gates
- `02-witnesses.md` — RED/GREEN evidence per workstream

