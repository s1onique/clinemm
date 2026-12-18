# F1–F4 matrix — RED / GREEN / ablation receipts

Evidence classes: witness stimuli are **SYNTHETIC** production-seam inputs; the F3 hold and
phase-writer rows are **AUTHENTIC_HISTORICAL_REPLAY** of the parent sanitized fixture slice.
No invented live evidence is claimed anywhere. Code subject: `7618a2dca` / tree `d1abe27f`.

Witness suite: `apps/vscode/src/sdk/__tests__/containment-recovery-evidence-conservation01.crlec01.test.ts`.

| ID | Defect (parent recon) | Exercised production seam | RED @ parent HEAD `6fdf79b25` | GREEN @ subject `7618a2dca` | Ablation @ subject (mutate → witness exit 1) |
| --- | --- | --- | --- | --- | --- |
| F1 | Sink records the bounded lifecycle; incident never joins it (manual timeline empty; automatic replay has no supplier) | `reconciliation-diagnostic-capture.ts` sink (`captureReconciliationDiagnostic`) → `captureAutomaticIncident` replay (`getReconciliationDiagnosticRecords` → `joinReconciliationRecordsToIncidents`, idempotent, jobId∈blocking + owner-session checked) and `manual-incident-capture.ts` `sessionScopedReconciliationTimeline` (ownerSessionId match, `SESSION_SCOPED`, excludes `UNOBSERVED`/foreign) | F1-automatic FAIL, F1-manual FAIL (`raw/w1-red-baseline.log`, 9 failed / 4 passed) | F1-automatic PASS, F1-manual PASS (`raw/witness-green.log`, 13/13) | A1 disconnect auto replay → 2 failed (F1-automatic, Q03/Q06); A1b disconnect manual timeline → 2 failed (F1-manual, Q06) (`raw/ablation-A1*.log`) |
| F2 | Positive hold count + empty blocker identity set represented as known-empty (reason "names no blocking job") | `automatic-incident-capture.ts` `classifyBlockingMembership` + `summary.hold.blockingMembership`; `automatic-incident-containment-provenance.ts` `readContainmentProvenanceForBlockingJobs(..., {holdCount})` → `UNKNOWN` with a distinct reason; `automatic-incident-export-runtime.ts` passes the hold count | F2-unknown FAIL, F2-empty FAIL; F2-complete PASS (control) | F2-complete/unknown/empty PASS; Q05 PARTIAL PASS | A2 erase provenance membership (`UNKNOWN`→`KNOWN_EMPTY`) → 2 failed (F2-unknown, Q05); A3 treat unknown as empty in classifier → 1 failed (F2-unknown) |
| F3 | Retained `completion_attempt`/`held` (eventSeq 16253) and committed `resumable` phase coexist with summary UNOBSERVED + contradictory prose | `incident-historical-evidence.ts` `buildHistoricalTaskEvidence` recognises `COMPLETION_ATTEMPT_STAGE`/`COMPLETION_HELD_OUTCOME` as `completionHoldObserved`; live `observedPhase`/`completionCommitted` stay `UNOBSERVED`; summary prose adds "completion hold was observed for this task" and drops "neither a completion hold" | F3 FAIL | F3 PASS (hold + resumable recognised, live snapshot unknown, no contradictory prose) | A5 suppress historical hold recognition → 1 failed (F3) (`raw/ablation-A5*.log`) |
| F4 | Byte budget evicted scarce causal provenance while retaining bulk `model_behavior_trace` | `manual-incident-capture.ts` `enforceManualIncidentByteBound` → `trimSealedEvidenceOldestFirst` reservation-aware selection; `background_job_liveness_authority` added to `CRITICAL_MINIMUM_SOURCE_IDS` with bounded causal quota `CAUSAL_MINIMUM_RESERVED_RECORDS = 16` via `reservedRecordsFor` (other critical sources keep reserved 1; `MAX_INCIDENT_BYTES` unchanged) | F4 FAIL (`raw/w1-red-baseline.log`) | F4 PASS; Q11 deterministic multi-blocker PASS | A4 invert budget priority (drop causal reservation) → 1 failed (F4) (`raw/ablation-A4*.log`) |

Baseline comparison note: the same witness run against unmodified parent HEAD (`raw/w1-red-baseline.log`)
reproduces **9 failed / 4 passed** (F1×2, F2-unknown, F2-empty, F3, F4, Q03/Q06, Q05, Q06 fail at baseline).
Baseline control passes: F2-complete, Q08, Q09, Q11.

All ablations restored via `git checkout -- <file>`; final subject verified GREEN 13/13 after restore.
