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
