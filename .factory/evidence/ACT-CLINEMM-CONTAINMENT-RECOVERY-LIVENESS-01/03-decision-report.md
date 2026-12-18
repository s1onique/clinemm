# ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01 — Decision report

- **ACT_ID:** ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01
- **INCIDENT_ID:** manual-incident-mxswzf0z-1-11cnke
- **Incident capture classification (archive's own):** `CAPTURE_INSUFFICIENT`
- **Archive hash:** SHA-256 `044a8e62c1f49180dac049aae8410d9fb883cea82faef1be5cba6b02997d1f4f`, 81475 bytes (exact match)
- **PRIMARY DISPOSITION: D4 — CAPTURE_INSUFFICIENT**
- **LIVE_QUALIFICATION: PENDING**
- **Exporter status: PARTIAL**

## What is LIVE established (from retained archive evidence)

- The completion hold is live: `evidence-completion-flight-recorder.jsonl` eventSeq 16253
  `completion_attempt`/`held`, task/session `1797592521942_ggade`, epoch 18,
  coordinator `coord-1`, barrier `barrier-coord-1-1797592521942_ggade-1797592521942_ggade-18-17`,
  predicates `unresolvedContainmentFailureCount: 1`, `detail.holdReason: unresolved_containment_failure`.
- The held phase was committed: eventSeq 16254 `barrier_registration`/`registered` and
  16255 `held_phase_published` with `phaseWriter: session-event-bcb-hold-resumable`,
  `phase: resumable`; `phase-writers.jsonl` records
  `{"phaseWriter":"session-event-bcb-hold-resumable","commitOrigin":"resumable"}`.
  16256 `early_return`/`held` (heldObligation=false, ownerStillRunning=false, count 1).

## What is INFERRED, not established

- Candidate job `cmd_mxswwusqasxganmb` (manager M2, owner session `1797592521942_ggade`):
  BJLA liveness `job_active_inserted` at 1797593760749 (11:36:00.749Z),
  `containment_failure_classified` at 1797593820204 (11:37:00.204Z), and three
  `containment_terminal_state_published` records (1797593820205 ×2, 1797593820456).
  This is a **proximity correlation only** — the incident names NO blocking job
  (`coverage.json blockingJobIds: []`; `containment-provenance.json status: UNAVAILABLE_FROM_TRACE`,
  `requestedJobIds: []`, reason "the incident names no blocking job"), so there is no
  authoritative join of the hold's count=1 to this job.
- Timing is consistent with a reconciliation that never produced a `gone` within its
  bounded 5 s horizon (hold occurs ~47.3 s after classification), but this is an
  inference and is NOT treated as evidence of process-group survival or of absence.

## Existing recovery chain exercised (unchanged, reused gates)

- `apps/vscode/src/sdk/__tests__/transient-containment-reconciliation-repair01.tcrr01.test.ts`
  2/2 PASS (G1 transient descendant reconciled; G2 persistent descendant never reconciled).
- `apps/vscode/src/sdk/__tests__/containment-authority-integration.vtk05c4.test.ts`
  22/22 PASS.
- `apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c07.containment-reconciliation.bridge.test.ts`
  FAILED at fixture build (Dafny/dotnet driver build error) — environment prerequisite
  unavailable on this substrate; NOT a containment finding.

## Exporter status: PARTIAL (diagnostic mismatch established, correction handed off)

Established mismatches between the retained archive and its own summary:

1. `summary.json` reports `observedPhase: UNOBSERVED`, `completionCommitted: UNOBSERVED`,
   `hold.reason: UNOBSERVED` and "No completion hold observation was captured for this
   incident" — while the same archive's retained flight recorder carries the exact
   epoch-18/barrier hold (eventSeq 16253–16256) and the phase writer committed `resumable`.
2. `coverage.json blockingJobIds: []` and `containment-provenance.json status:
   UNAVAILABLE_FROM_TRACE, requestedJobIds: []` present an EMPTY set, implying no blocking
   identity, while the flight recorder records `unresolvedContainmentFailureCount: 1`.
   The unresolved identity is not represented as UNKNOWN.
3. `reconciliation-timeline.jsonl` is 0 bytes and the `summary.json` reconciliation
   counters are all 0; the reconciliation diagnostic sink exists
   (`reconciliation-diagnostic-capture.ts`) but no producer joins its records into an
   incident (only the passthrough `sdk-session-event-coordinator.ts:1948` exists and no
   caller supplies it).
4. Capture pressure: `coverage.json loss.incidentSnapshotTruncations: 494`,
   `exportOmissions: 2`, `loss: true`; identity-bearing host-scoped sources were EVICTED
   while large shadow/compaction sources were retained.

Handoff: a bounded exporter correction (W4) was NOT executed in this ACT. The sanitized
derived fixtures in `fixtures/` preserve the exact retained record identities and scope
so the correction can be qualified separately. This is an explicit handoff, not a claim.

## Operator handoff

- Installed runtime identity is `4.1.26-6bee5b8ae` on `6bee5b8ae` (not ENTRY_HEAD).
- Canonical packaging entry point (unchanged, not executed here): `apps/vscode`
  `bun run package`.
- No VSIX was built, nothing was installed, no GUI dogfood was launched, no operator live
  command was run. LIVE_QUALIFICATION=PENDING. A later live qualification must capture an
  actual qualifying recovery incident and a successful re-evaluation (or an explicit
  legitimate hold); a normal successful unrelated task is insufficient.

## NOT ESTABLISHED

- Root cause of the unresolved containment hold, the containment classification subtype
  (`postcondition`), the owned `pgid`, and the physical liveness/absence of the group.
- Whether a bounded reconciliation was registered, attempted, exhausted or resolved.

## H1–H6 discrimination (evidence class per hypothesis)

| Id | Condition | Outcome | Evidence class |
|---|---|---|---|
| H1 | verified still-alive group / legitimate hold | NOT_ESTABLISHED | no positive identity-bound liveness observation retained |
| H2 | group demonstrably gone, failure retained | NOT_ESTABLISHED | no retained `gone` observation |
| H3 | recovery observation never scheduled, unavailable or lost | NOT_DISCRIMINATED (consistent with timing: 47.3 s gap vs 5 s horizon; reconciliation sink is dogfood/opt-in-only and no producer joins its records into an incident) | structural inspection + timing only |
| H4 | valid observation exists but receipt/clearance rejected or not consumed | NOT_ESTABLISHED | no receipt record retained |
| H5 | clearance committed but re-evaluation/publication failed | NOT_ESTABLISHED | no publication/reevaluation record retained |
| H6 | failure membership/identity stale or wrongly joined | NOT_ESTABLISHED for runtime; a **diagnostic** join gap is established (see exporter below) | archive record inspection |

No credible RED was reproduced against the current source, and the retained evidence
cannot identify the first failed authoritative recovery transition. No production change
was therefore authorised or made (no W2 repair, no W3 extension, no formal-model change).
