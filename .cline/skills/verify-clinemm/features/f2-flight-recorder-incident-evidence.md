# F2 — Flight Recorder incident evidence

## Purpose

When a task goes wrong, the user must be able to obtain **correlated** evidence about *that* task:
which causal records were captured, what was missing, and whether a retained incident belongs to
this subject at all. The value is in the correlation and in the honest classification of gaps — not
in "an export file appeared".

## How the user reaches it

In the extension: the task header's **Report Task Problem** button
(`apps/vscode/webview-ui/src/components/chat/task-header/buttons/ReportTaskProblemButton.tsx`) →
`apps/vscode/src/core/controller/ui/reportTaskProblem.ts` → capture → persist → export. The
**ClineMM: Open Diagnostics** quick pick (`apps/vscode/src/hosts/vscode/diagnostics-quick-pick.ts`)
lists the retained incidents and drives the export.

## Preconditions

- An incident must exist for the subject (either captured automatically, or captured by the
  operator's supported "Report Task Problem" path).
- The ClineMM data dir must be writable for persistence (`COMPLETION_INCIDENTS_DIR`).
- For the TWL allocation member: the Elm kernel must be built (see the skill's §2a).

## Implementation authority

| Concern | Owner |
|---|---|
| Causal recording | `apps/vscode/src/shared/completion-incident-flight-recorder.ts` — `recordCompletionIncident({stage, outcome, sessionId, taskId, epoch, …})` |
| Capture | `apps/vscode/src/sdk/automatic-incident-capture.ts` (automatic) and `manual-incident-capture.ts` (operator-initiated) |
| Persistence | `apps/vscode/src/sdk/automatic-incident-persistence.ts` (`COMPLETION_INCIDENTS_DIR`) |
| Export bundle | `apps/vscode/src/sdk/automatic-incident-export.ts` — `buildAutomaticIncidentExportBundle`, `writeAutomaticIncidentZip` |
| Export orchestration | `apps/vscode/src/sdk/automatic-incident-export-runtime.ts` — `prepareAutomaticIncidentExport`, `runAutomaticIncidentExport` |
| Source join | `apps/vscode/src/sdk/automatic-incident-export-sources.ts` + `incident-evidence-inventory.ts` |

## Driving it (exact recipe)

1. Identify the subject: the **task id** and **session id** of the run under investigation, taken
   from the run's own identity record — never from a requester's word alone.
2. Resolve the incident for that subject through the production resolver
   (`resolveAutomaticIncidentForExport({activeTaskId, requestedIncidentId})`). If it resolves to an
   incident whose captured subject differs, **stop**: that is an identity rejection, not an export.
3. Call `prepareAutomaticIncidentExport({context, activeTaskId, requestedIncidentId, buildIdentity})`.
   It returns either a prepared export (with a **per-source availability list**) or a typed failure
   ("no retained incident matches the current task" / "no retained incident is available").
4. Write the export with `writeAutomaticIncidentExport` / `writeAutomaticIncidentZip`, then read the
   bundle back: manifest, per-file SHA-256, and the timeline members.
5. Record the **availability classification per source**: `available` vs `unavailable` (with the
   production reason), and whether the source produced zero records.

## Expected observable behavior

- The export is **subject-scoped**: an incident belonging to another task is refused, not exported
  as if it were this task's evidence.
- Each evidence member carries an explicit availability. A source that produced nothing is reported
  as **unavailable with a reason**, never as an empty-but-complete capture.
- The bundle's files are individually hashed, so the artifact can be re-verified later.
- Absence is reported truthfully: *no incident exists for this task* is a valid, non-error outcome.

## Invariants

1. Evidence is correlated to the subject by identity, never by chronology.
2. An empty collection is never presented as a complete capture.
3. The export never acquires evidence from a foreign owner or a stale epoch.
4. Capture never invents an identity; it classifies why none could be named.
5. Export never mutates the captured evidence.

## Evidence sources

- The export ZIP: `manifest.json`, `completion-timeline.jsonl`, `reconciliation-timeline.jsonl`,
  `phase-writers.jsonl`, `continuation-summary.json`, TWL allocation evidence — each with SHA-256.
- The incident's own captured subject ids (`capturedTaskId`, `capturedSessionId`).
- The availability list produced by `prepareAutomaticIncidentExport`.

## Known limitations

- The export **legitimately requires an incident**. This ACT forbids manufacturing one or mutating
  internal state to obtain a successful export, so a run without a real incident can only prove the
  *availability/identity* behaviour, not a populated bundle.
- The Flight Recorder is a **diagnostic** surface: an incident records observations, not a lifecycle
  verdict.
- Retention bounds (capsule/global record caps) mean the ring is bounded; a capture reports loss
  explicitly rather than silently.

## Qualification status

`REAL_PRODUCTION_SEAM` — **availability/identity boundary only**. Evidence class:
`REAL_PRODUCTION_SEAM` for the recorded run and `SYNTHETIC` for the classification
counterexamples (C9). The predecessor run is recorded under
`docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-01/evidence/`; the corrected run is recorded
under `docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-01-CORRECTION-01/evidence/`.

**Covered by the recorded run (REAL_PRODUCTION_SEAM):** the REAL `prepareAutomaticIncidentExport(...)`
path was probed for **this** task and returned the truthful production outcome
`classification=missing` with the production reason *"No retained incident is available for this
task."* — the absence was reported honestly rather than presented as an empty-but-complete
capture. The classification now uses the production export vocabulary: an absent incident is
`missing`, a **disarmed** capture is `disabled`, and an unreadable surface is `unobservable` —
an unsuccessful preparation is never silently reported as `missing`.

**NOT covered (`NOT_EXECUTED`):**
- a **populated export bundle** (manifest, per-file SHA-256, timeline members): no real incident
  existed for the run's task, and this ACT forbids manufacturing one or mutating internal state
  to force a successful export;
- the **operator capture path** ("Report Task Problem" → capture → persist → export), which needs
  the UI;
- the **subject-scoping refusal** against a *foreign* retained incident in the export path itself
  (the identity rejection that was qualified is the verifier's, V2/C8).

**Reopen condition for the remaining boundary:** a real incident for a real task (e.g. an
operator-triggered capture, or a task that genuinely fails), plus a GUI session for the operator
path.
