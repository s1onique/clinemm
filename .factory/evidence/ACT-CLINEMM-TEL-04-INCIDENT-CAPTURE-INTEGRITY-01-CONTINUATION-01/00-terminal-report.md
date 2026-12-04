# TEL-04 bounded continuation (A) — Terminal Report

**Scope:** the RESIDUAL loss-authority defect only. The three previously accepted
P0 findings of TEL-04-CORRECTION-01 are NOT reopened; their commits and evidence
are preserved unchanged.

## W0 — RED at the production seams (before the repair)

New witness `apps/vscode/src/sdk/__tests__/flight-recorder-consolidation01.tel04-a-loss-authority.test.ts`,
executed with vitest: **10 failed | 4 passed (14)**.

Reproduced counterexamples:

1. **L1 (legacy loss authority).** A legacy incident with `exportOmissions: 3`,
   `loss: true` and EVERY named actual-loss counter zero returned
   `buildIncidentRecordLoss(...).established === true` via the synthetic reason
   *"the incident reported record loss without a named counter"*. The legacy
   boolean independently established record destruction it could not describe.
2. **L2 (canonical source loss).** An incident whose retained canonical
   inventory reports actual loss while EVERY aggregate loss counter is zero
   returned `established === false` from the structured interpretation, while
   `buildIncidentGapReport` reported `recordLoss: true` for the same source. The
   structured interpretation, the summary, the manifest and the acknowledgement
   therefore DISAGREED about one incident.
3. **A2 (session ownership).** With `operatorObservedTaskId: TASK_A` and
   `hostResolvedTaskId: TASK_B`, the host-resolved session of TASK_B was bound
   as the acquisition session of the TASK_A subject (`HOST_RESOLVED`), so a
   foreign execution's session scoped this incident's evidence. The `live`
   authority of TASK_B was equally admissible because the session path never
   checked task ownership.

Adversary A1 passed BEFORE the repair and is kept as the conservation witness:
an operator-observed session contradicting the SAME task's live session keeps
the live session as acquisition authority and preserves the contradiction.

## W1 — repair (one interpretation, one authority)

* `IncidentRecordLoss` is an explicit TRI-STATE: `established`, `unclassified`
  (+ `unclassifiedReason`), or neither. A legacy `loss: true` with no named
  cause is `unclassified` — never established destruction and never established
  absence of destruction.
* `buildIncidentRecordLoss` derives loss from the sources that OWN it: the
  existing loss counters plus the retained canonical inventory's per-source loss
  disposition. A canonical source loss now establishes loss with zero aggregate
  counters, so the structured interpretation, the summary, the manifest and the
  acknowledgement cannot disagree.
* `buildIncidentCaptureCoverage(...).complete` additionally requires
  `!recordLoss.unclassified`, so an ambiguous report keeps completeness
  unestablished.
* The acknowledgement announces ambiguity in the HEADLINE ("an unclassified
  reported record loss") and states in the body that destruction is "neither
  established nor excluded".
* **No double counting:** `recordCount` sums only counters that quantify
  RECORDS. Capsule-level counters quantify capsules (the records inside them are
  the same events), and a per-source loss flag names a source and carries no
  quantity, so neither adds to the count.
* **Session attribution (A2):** `resolveCapturedSession` binds a session only
  when the task that owned it IS the captured subject. A host-resolved session
  of a different task, and a live authority that owns another task, are withheld
  and the subject stays `UNOBSERVED`; the mismatch is still reported.
* No new state owner and no new telemetry subsystem: the existing coverage
  interpretation is the only consumer-facing authority.

## W2 — GREEN and conservation

| Witness | Result |
|---|---|
| tel04-a-loss-authority (new) | **14 passed** |
| tel04-c1-w0-red | 26 passed |
| tel04-w1-identity | 14 passed |
| tel04-w2-evidence | 9 passed |
| tel04-w3-mbt | 7 passed |
| tel04-w4-acknowledgement | 6 passed |
| tel04-w5-matrix | 12 passed |
| Full Flight Recorder / incident sweep (41 files) | 357 passed / **9 failed** |

The 9 failures are EXACTLY the pre-existing baseline, proven by re-running the
same suites with the two changed source files stashed at the entry HEAD: the
same 9 names fail, in the same files (TEL-03 W2 S1/S2/S4/S6/S8 + export-never-
reacquires, TEL-03 W1 committed-expiry, TEL-03 F2 original accounting,
BUNDLE-01.3). **ACT-owned failures: zero.**

`tsc --noEmit` reports **no diagnostic** in any file touched here. Biome check
passes with infos only.

## What is NOT claimed

* No live (L1–L4) qualification. That remains operator-owned per part C.
* No VSIX artifact: packaging is part B of the same objective and is not
  claimed by this receipt.
