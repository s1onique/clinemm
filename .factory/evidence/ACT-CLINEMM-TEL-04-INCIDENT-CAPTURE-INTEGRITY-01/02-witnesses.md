# TEL-04 — RED / GREEN Witnesses

Every RED below is executable at the production seam and was observed failing
BEFORE the repair. Every GREEN was observed passing AFTER it. The pattern used
throughout: copy the production file, revert it to `ENTRY_HEAD`, run the witness
(RED), restore the repair, run again (GREEN).

## W1 — historical execution identity

**Defect.** `captureManualIncident` computed `subject.identityResolution` and
discarded it, writing `epoch: "UNOBSERVED"`, `coordinatorInstanceId:
"UNOBSERVED"`, `extensionHostInstanceId: "UNOBSERVED"` into `incident.identity`.
`ManualCaptureInput.liveIdentity` had **no production caller** at all.

**RED** (`manual-incident-capture.ts` at ENTRY_HEAD):

```
Tests 7 failed | 6 passed (13)
AssertionError: expected 'UNOBSERVED' to be 2
  — "a cleared task with ONE retained execution binds that historical execution"
```

**GREEN** (after repair): `Tests 13 passed (13)`

**Repair.** Identity comes from the single resolver. A LIVE binding is written to
`incident.identity`. A HISTORICAL binding stays on `subject.identityResolution`
as `HISTORICAL_EXECUTION` and is NEVER promoted into `incident.identity` (no
scope qualifier there) and NEVER used to select sealed evidence. Both production
seams (`reportTaskProblem`, `commands.CaptureTaskIncident`) now supply
`liveIdentity` via `SdkController.getLiveExecutionIdentity()`.

## W2 — legacy / canonical interpretation

**Defects.** (a) the summary asserted global absence from incident-local
evidence; (b) `manifest.completionCommitted` serialized UNKNOWN as `false`;
(c) an OMISSION was reported as a LOSS.

**RED** (`automatic-incident-capture.ts` + `automatic-incident-export.ts` at
ENTRY_HEAD): `Tests 3 failed | 4 passed (7)`

- the INCIDENT-EXACT completion stays UNOBSERVED; the TASK-SCOPED history is reported
- a task with NO retained history is not given invented history
- the manifest states the TYPED completion observation beside the legacy boolean

**GREEN**: `Tests 9 passed (9)`

**Guarded against softening:** a witness proves an omission-only capture is still
`CAPTURE_INSUFFICIENT` with `evidence.loss === false`, and that a truncated
snapshot or evicted source still reports real record loss.

## W3 — model behaviour trace selection

**Defect.** The selector required `record.taskId`; the SDK producer never writes
it (`grep -c taskId sdk/packages/agents/src/agent-runtime.ts` → **0**). Every
production record was excluded for every task — the incident's `2077 retained /
0 selected` shape.

**RED** (production-shaped: records injected via `recordModelBehaviorTrace`,
real collector seam): `Tests 2 failed | 5 passed (7)` — `selectedRecordCount` 0
where 1 and 2 were required.

**GREEN**: `Tests 7 passed (7)`

**Repair.** `matchesSubjectBySession`, used only by this entry: a record that
names a task must name the subject task (and not a different known session); the
task-less production shape binds on session equality, and with no proven subject
session nothing is selected.

**Adjacent collectors checked, not defective:** `background_job_liveness_authority`
(`:176`, `:332`) and `background_owner_correlation` (`:74`) both declare a real
`taskId`.

## W4 — actionable acknowledgement

**Defect.** The UI produced `Capture retained with gaps (id)` itself from
`status === "partial_capture"`; the host only counted sources. No source, reason,
scope or loss status was ever shown.

**GREEN** host projection `Tests 6 passed (6)`; **GREEN** DOM renderer
`Tests 5 passed (5)` (A-01…A-05: complete phrasing preserved, host gap count
rendered verbatim, full report inspectable, persistence failure never shown as
success, no component-side loss classification).

## W5 — matrix and adversaries

**GREEN** `Tests 11 passed (11)`: C12, C16, C17, C18, C19, C22, C23 plus the
adversaries (task changes mid-capture; live execution clears during acquisition;
a different task starts before export; multiple incidents for one task; corrupted
identity; zero-events-plus-known-loss; epoch divergence).

## Self-corrections recorded honestly

- **5 ACT-owned regressions were introduced and fixed.** The first W1 repair
  over-promoted a historical epoch/session into `incident.identity` (an I02/I04
  violation) — exactly the defect the predecessor `w4-green` witness existed to
  catch. Corrected: historical stays on the resolution only.
- My first W3 selector required a session whenever a record had one, wrongly
  excluding records that DO carry a matching `taskId`. Corrected: task identity
  wins when the record names a task.
- Stale assertions updated, not production weakened: `Q12` ("no records for this
  subject" → the new gap-report contract, intent preserved) and the test fake
  gained `getLiveExecutionIdentity: () => undefined`.
- Witness-side mistakes fixed in the witness: manifest field is `bytes` not
  `size`; `node:crypto` needs an import; a specific reason is legitimate, so
  "reason: unknown" was over-asserted.
- One unused import (`ManualIncidentIdentityScope`) was caught by the pre-commit
  hook and removed rather than bypassed.
