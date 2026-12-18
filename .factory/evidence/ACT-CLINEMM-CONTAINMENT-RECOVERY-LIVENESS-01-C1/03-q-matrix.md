# Q01–Q14 qualification matrix — verdict / evidence class

Subject `7618a2dca` / tree `d1abe27f2e2197c41569c5973a68d6f7e42dc9bc`.
Witness = `containment-recovery-evidence-conservation01.crlec01.test.ts` (13 tests, GREEN exit 0).
Stimuli: SYNTHETIC production-seam inputs; F3 rows AUTHENTIC_HISTORICAL_REPLAY.

| ID | Oracle | Verdict | Evidence (class) |
| --- | --- | --- | --- |
| Q01 | Guarded sink → manual incident archive, lifecycle observable and scoped | PASS | `F1-manual` witness (`SESSION_SCOPED`, foreign excluded) + ablation A1b; `raw/witness-green.log`, `raw/ablation-A1b-disconnect-manual-sink.log` (SYNTHETIC_REAL) |
| Q02 | Same via automatic capture with actual trigger wiring; no prefilled timeline | PASS | `F1-automatic` witness (sink → `captureAutomaticIncident` replay) + ablation A1; (SYNTHETIC_REAL) |
| Q03 | registered/skipped/attempt/resolved/exhausted/cancelled conserved; duplicates not fabricated | PASS | `Q03/Q06` witness (all six stages once, replay idempotent); incumbent `automatic-incident-correction01.aice01.test.ts` 26/26 PASS (SYNTHETIC_REAL) |
| Q04 | Complete blocking membership maps to exact per-job provenance; distinct jobs not conflated | PASS | `F2-complete` witness (`JOIN_COMPLETE`, requestedJobIds exact); incumbent CFPR01 17/17, CLCR01 20/20 PASS (SYNTHETIC_REAL) |
| Q05 | Positive count + missing/partial membership UNKNOWN/PARTIAL; observed empty vs unavailable distinct | PASS | `F2-unknown`, `F2-empty` (KNOWN_EMPTY), `Q05` (PARTIAL + provenance KNOWN_EMPTY vs UNKNOWN); ablations A2/A3 rejected; (SYNTHETIC_REAL) |
| Q06 | Wrong task/epoch/session, reused/mismatched owner/manager cannot become incident-exact | PASS | `Q03/Q06` foreign owner + foreign job excluded; `Q06` manual foreign session excluded; incumbent aice01 correction identity tests 26/26 PASS (SYNTHETIC_REAL) |
| Q07 | Parent historical fixture: hold + committed resumable phase described; absent live snapshot unknown; no invented blocker | PASS | `F3` witness using parent sanitized hold slice (eventSeq 16253 `completion_attempt`/`held`) and phase-writer row (`committedPhase: resumable`) (AUTHENTIC_HISTORICAL_REPLAY; live fields stay UNOBSERVED; no blockers invented) |
| Q08 | No observed hold vs unavailable capture vs historical hold differentiated; completion commit not inferred | PASS | `F3` (historical hold prose, `completionCommitted=UNOBSERVED`) + `Q08` (no-hold prose distinct); (REPLAY + SYNTHETIC_REAL) |
| Q09 | Sink disabled, armed-no-events, capture error/evicted, positively observed zero distinguished | PASS | `Q09` witness (disabled → 0 records, armed-no-events → 0 + `UNAVAILABLE_FROM_TRACE`, ring=2 eviction → `EXHAUSTED_NON_GONE`); (SYNTHETIC_REAL) |
| Q10 | Byte pressure prefers causal info; budget bounded; accurate truncation accounting | PASS | `F4` witness (causal rows retained, bound ≤ 2 MiB, truncations counted); incumbent IEBC01 9/9 + manual budget IEBC01 15/15 PASS; ablation A4 rejected (SYNTHETIC_REAL) |
| Q11 | Too-small/multi-blocker/prior episodes: bounded, deterministic, no cross-tenant exposure | PASS | `Q11` witness (two blockers deterministic equal retention, ≤ bound); incumbent IEBC01/manual budget suites PASS; baseline Q11 also PASS (existing allocator bound) (SYNTHETIC_REAL) |
| Q12 | Disabled/default + dogfood/opt-in preserved; capture off/on same authority decisions; no new action | PASS | No authority/decision change in diff (diagnostic-only); incumbent `automatic-incident-activation01.aice01.test.ts` 6/6 PASS incl. G18 zero state-semantic delta; sink remains opt-in (SYNTHETIC_REAL / conservation by unchanged decision seams) |
| Q13 | Manifest/member paths/availability/summary consistent; readers compatible; privacy preserved | PASS | Incumbent IEEF01 11/11 PASS, aice01 export suites (11/24 tests) PASS; no schema removal (additive optional fields: `hold.blockingMembership`, provenance `blockingMembership`) (SYNTHETIC_REAL) |
| Q14 | Critical mutations/ablations rejected by executable oracles | PASS | 6 ablations each exit 1 with pertinent witness failure: A1 auto-sink (F1-auto/Q03), A1b manual-sink (F1-manual/Q06), A2 provenance membership (F2-unknown/Q05), A3 unknown-as-empty (F2-unknown), A4 invert budget priority (F4), A5 suppress historical hold (F3); `raw/ablation-*.log` |

Unavailable / pre-existing limitations (NOT waived, NOT attributed to this delta):
- Companion TCRR01 controller suite `transient-containment-reconciliation-repair01.controller.tcrr01.test.ts`:
  11 failed / 13 passed on subject AND identically 11 failed / 13 passed on unmodified parent HEAD
  `6fdf79b25` (`raw/incumbents-controller-tcrr01.log` vs `raw/baseline-controller-tcrr01.log`):
  stale test invocation (`publishContainmentReconciliation.call(controller, event)` missing new `receipt`
  arg) and a proto-diff assertion requiring an uncommitted proto delta. Pre-existing; outside F1–F4 scope.
- `flight-recorder-consolidation01.tel04-w2-evidence.test.ts`: 1 failed / 8 passed on subject AND
  identically 1 failed / 8 passed on parent HEAD (`raw/incumbents-tel04-w2.log` vs
  `raw/baseline-tel04-w2.log`): pre-existing "privacy-excluded collector is NOT a gap"
  (`provider_request_capture` reported DISABLED in gap report). Pre-existing; outside F1–F4 scope.
- VTK-TOCA C4.C07 formal bridge substrate limitation (parent-tracked) remains intact: no new Dafny
  theorem required for this diagnostic-only delta; VTK-05 containment integration suite
  `containment-authority-integration.vtk05c4.test.ts` 22/22 PASS at subject.
