# TEL-04-CORRECTION-01 — Terminal Report

**Terminal disposition:** `INCIDENT_CAPTURE_INTEGRITY_SOURCE_QUALIFIED_LIVE_PENDING`

Source-level correction is complete and the integrated production-seam witnesses pass.
Exact installed-extension qualification remains unavailable: VSIX assembly is blocked by the
pre-existing typecheck baseline, and no operator live sequence was available.

## Load-bearing defects and their resolution

1. **Live identity did not reach acquisition.** The capture resolved the live execution
   identity and wrote it into `incident.identity`, but the SEAL subject's session was
   `observed ?? hostResolved` — never the validated live session. Production-shaped
   model-behavior records (sessionId, no taskId) therefore selected 0. Repaired by
   `resolveCapturedSession()`; the decisive witness now selects 2 eligible records, excludes
   the foreign-session record, and carries the same session through capture -> seal ->
   collector -> retained inventory -> export.
2. **Actual loss could look like a clean capture.** The acknowledgement and the capture stage
   were driven by the OMISSION count only. A truncated snapshot or an evicted source with zero
   omissions was announced as `persisted` / `Capture retained (id).`. Repaired by the ONE
   coverage interpretation; record loss, acquisition failures and omissions are now separate
   axes and each changes the headline. Missing inventory is reported as coverage UNAVAILABLE,
   never as zero established gaps.
3. **Historical coordinator selection was order-dependent.** `distinctExecutions()` kept the
   first candidate per `(session, epoch)`. Repaired by set-aggregation: a contradicted
   coordinator stays unresolved, permutations agree, and independent dimensions are preserved.

## Identity scopes

* `CURRENT_EXECUTION` — only from the validated live authority, the only source that may drive
  incident-exact acquisition.
* `HISTORICAL_EXECUTION` — retained causal evidence naming exactly one execution; its session
  is WITHHELD from acquisition (the seal contract has no provenance value for it) and it is
  never written into `incident.identity`.
* `TASK_SCOPED` / `UNBOUND` — weaker scopes kept explicitly weaker.

## Conservation

* TEL-02 witnesses reused (full Flight Recorder suites), not duplicated.
* **TEL-03 conservation: PARTIALLY QUALIFIED.** The eight pre-existing TEL-03 failures still
  fail and are out of scope; this correction does not change their behaviour.
* Predecessor commits and historical evidence are preserved; nothing was rewritten.
* Privacy: no record content, payload, command body or credential enters the acknowledgement or
  the gap report — identifiers, availability and counts only.

## What is NOT claimed

* No live (L1–L4) qualification is claimed from source tests.
* No VSIX artifact identity is claimed: assembly is blocked (see receipt).
