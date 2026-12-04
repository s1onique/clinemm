# ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01 — Terminal Report

**Terminal disposition:** `INCIDENT_CAPTURE_INTEGRITY_SOURCE_QUALIFIED_LIVE_PENDING`
(with the `INCIDENT_CAPTURE_TRUTHFUL_PARTIAL_COVERAGE` behaviour explicitly
preserved: genuinely unrecoverable evidence keeps its weaker scope and is
explained rather than promoted.)

Source-level correction and relevant executable witnesses pass. Exact
installed-extension qualification remains unavailable: VSIX assembly is blocked
by two pre-existing tooling failures and no operator live sequence could be run.

---

## The fourteen mandated answers

1. **Why did the original capture report gaps?** Because a manual capture bound
   its subject by TASK ID ONLY. `captureManualIncident` computed nothing else —
   `sessionId`, `epoch`, `barrierId`, `coordinatorInstanceId` and
   `extensionHostInstanceId` were written as the literal `"UNOBSERVED"`. The
   legacy joins require a session/epoch, so they could not attribute any record
   and reported `no_identity`. The acknowledgement then collapsed all of that
   into a single unqualified sentence.

2. **Which original gaps were legitimate?** The reconciliation timeline being
   unavailable with reason *unknown* is legitimate: the collector was armed but
   nothing more specific was observable, and "unknown" is the truthful report.
   Likewise some canonical sources were genuinely empty for that subject.

3. **Which gaps resulted from reproduced implementation defects?** Three.
   (a) `phase-writers.jsonl` and `continuation-summary.json` reporting
   `no_identity`: the capture discarded a recoverable historical execution
   identity and never received the live authority (`liveIdentity` had no
   production caller at all).
   (b) The model-behaviour trace selecting 0 of 2077 records: the selector
   required `record.taskId`, which the SDK producer never writes (0 occurrences
   in `agent-runtime.ts`), so EVERY production record was excluded for EVERY
   task.
   (c) `loss: true` alongside `exportOmissions: 3` while every eviction,
   truncation and persistence-failure counter was zero — an OMISSION reported as
   a LOSS.

4. **Which causes remain unavailable from historical evidence?** The original
   archive was NOT present in the working tree, so its excluded model-behaviour
   records could not be examined. That limitation was recorded rather than
   papered over. The zero-selection cause nevertheless classifies without the
   store, because it is structural (a required field the producer never writes),
   not distributional.

5. **What happened to identity across clear and restoration?** On clear, the live
   execution authority is gone, so the ONLY surviving authority is the retained
   completion-incident capsule, which names its own execution per record. The
   capture now reads exactly that. If it names exactly ONE execution the subject
   binds it as `HISTORICAL_EXECUTION`; several executions classify `ambiguous`
   and nothing is selected; none classifies `unavailable`. A historical binding
   is NEVER written into `incident.identity` (that structure carries no scope
   qualifier and would promote weaker evidence to incident-exact) and is NEVER
   used to select which evidence is sealed.

6. **Can historical execution identity now be recovered safely?** Yes —
   `HISTORICAL_IDENTITY_RECOVERABLE_AND_BOUND`, on the resolution, when exactly
   one execution is named; otherwise truthfully classified as ambiguous or
   unavailable.

7. **How are ambiguous epochs and barriers handled?** By refusing to choose.
   Distinct executions are keyed on the (sessionId, epoch) PAIR, so two sessions
   at the same epoch are not collapsed. More than one distinct execution yields
   `ambiguous` / `TASK_SCOPED` with no epoch and no session bound. The barrier is
   NEVER bound from historical evidence, because a task has one barrier per
   completion attempt and none may be picked arbitrarily; a barrier is bound only
   from a LIVE authority.

8. **What does the summary say when only task-scoped completion evidence
   exists?** Both things, at their own scopes. Incident-exactly it still says
   "Whether the completion eventually committed was not observed." Beside it, and
   labelled `TASK_SCOPED` with its source, it says a completion hold was
   observed, a continuation was observed, and a completion commitment was
   observed for that task. Unknown never becomes false.

9. **Why did the model behaviour collector select zero records?** Because the
   selector demanded `record.taskId` while the producer stamps only `sessionId`
   (plus `runId`, `iteration`, `modelRequestId`, `preparationRequestId`,
   `providerId`, `modelId`). Every production record failed the join.

10. **Was its selector actually defective?** Yes, demonstrably — RED was
    production-shaped (records injected through the real producer API, the real
    collector seam) and failed on `selectedRecordCount` 0 where 1 and 2 were
    required. The adjacent collectors were checked and are NOT defective:
    `background_job_liveness_authority` and `background_owner_correlation` both
    declare a real `taskId`, so their task join asks for a field the producer
    genuinely writes.

11. **Does the UI now explain every authoritative gap?** Yes. The headline is the
    host's own first line — `Capture retained with N gaps (id)` — and the report
    is disclosed inline and in the existing tooltip, naming each gap's source,
    availability, identity scope, `N of M retained records`, reason (or
    "unknown") and loss status. Disabled and privacy-excluded sources are listed
    separately and are never counted as gaps.

12. **Is actual record loss distinguished from incomplete capture?** Yes. `loss`
    now states actual record loss only; the omission count stays in
    `exportOmissions`; the stage stays `partial_capture`; and a witness proves an
    omission-only capture is still classified `CAPTURE_INSUFFICIENT` with
    `evidence.loss === false`. A truncated snapshot or an evicted source still
    reports "record loss established".

13. **Are privacy and TEL-03 telemetry conserved?** Yes. No raw reasoning,
    prompts, responses, command bodies, environment variables, auth material or
    provider payloads enter the archive; the acknowledgement emits allowlisted
    identifiers, availability and counts only; a privacy-excluded collector is
    absent from the gap report entirely. TEL-03 terminal TWL allocation is
    conserved by reuse — its suites execute untouched — and the capture-time seal
    is unchanged.

14. **Was the exact installed artifact exercised?** No, and this report does not
    claim it was. The only installed copy is a PRE-TEL-04 `4.1.26`; no TEL-04 VSIX
    could be assembled; and I cannot perform operator UI interaction.

---

See `01-receipt.md` for the identity receipt and gate results, and
`02-witnesses.md` for the RED/GREEN evidence.
