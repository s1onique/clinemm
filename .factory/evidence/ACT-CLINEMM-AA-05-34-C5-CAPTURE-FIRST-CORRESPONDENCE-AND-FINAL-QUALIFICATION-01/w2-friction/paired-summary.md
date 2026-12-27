# AA-05-34-C5 — W2 PAIRED SUMMARY (F01/F02 MEASURED; F03–F07 RENEWAL PENDING)

ACT: ACT-CLINEMM-AA-05-34-C5-CAPTURE-FIRST-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01

Harness: `apps/vscode/src/sdk/aa0534c5.measured-friction.test.ts`
Run: `AA0534C5_W2_RECEIPT_DIR=<w2-friction> bun x vitest run --root apps/vscode
src/sdk/aa0534c5.measured-friction.test.ts` -> 3 tests passed / 3, command job
`cmd_my6ef8w0vsb3h28k`. Receipts: `run-receipt-F01.json`, `run-receipt-F02.json`.

## F01 — first prerequisite request (raw measured counts)

| Counter | BASELINE (C2 label-only) | REPAIRED (effective binding) | delta (BASE−REP) |
| --- | --- | --- | --- |
| readiness | UNKNOWN | KNOWN_AVAILABLE | — |
| reason | WRONG_EFFECTIVE_CONTEXT | TRUSTED_OBSERVATION_OBSERVED_AVAILABLE | — |
| outgoing_read_requests (HEADLINE) | 1 | 1 | 0 |
| pending_approvals (HEADLINE) | 0 | 0 | 0 |
| operator_confirmations | 1 | 0 | +1 |
| extra_avoidable_discovery (measured probes) | 1 | 0 | +1 |
| verification_attempts | 1 | 0 | +1 |
| consumer_requests | 1 | 1 | 0 |
| probe_starts (arm) | 1 | 0 | +1 |
| setup_probe_starts (equivalent shared) | 1 | 1 | 0 |
| outcome | COMPLETED_REQUIRED_FACTS | COMPLETED_REQUIRED_FACTS | — |

## F02 — three repeated equal-context reads (raw measured counts)

| Counter | BASELINE (C2 label-only) | REPAIRED (effective binding) | delta (BASE−REP) |
| --- | --- | --- | --- |
| readiness | UNKNOWN | KNOWN_AVAILABLE | — |
| reason | WRONG_EFFECTIVE_CONTEXT | TRUSTED_OBSERVATION_OBSERVED_AVAILABLE | — |
| outgoing_read_requests (HEADLINE) | 3 | 3 | 0 |
| pending_approvals (HEADLINE) | 0 | 0 | 0 |
| operator_confirmations | 1 | 0 | +1 |
| extra_avoidable_discovery (measured probes) | 1 | 0 | +1 |
| verification_attempts | 1 | 0 | +1 |
| consumer_requests | 3 | 3 | 0 |
| probe_starts (arm) | 1 | 0 | +1 |
| setup_probe_starts (equivalent shared) | 1 | 1 | 0 |
| outcome | COMPLETED_REQUIRED_FACTS | COMPLETED_REQUIRED_FACTS | — |

Note (Q1 correction): the baseline reuses the ONE lawful fact it obtained during
the first repeated read; it does NOT perform 3 redundant discoveries. Measured
extra discovery = 1 (not the C4 literal +3), tied to a real fixture probe.

## Comparable-completed denominator (F01/F02)

- both arms reach COMPLETED_REQUIRED_FACTS with the SAME required fact set
  (dafny observed available) -> F01 and F02 are comparable-completed pairs.
- excluded pairs: 0 (for F01/F02).

## Strict-reduction status under the FROZEN metric

- headline outgoing_read_requests delta = 0 (F01 1−1, F02 3−3);
- headline pending_approvals delta = 0 (0−0);
- among comparable-completed pairs (F01, F02) there is NO strict reduction on
  either headline axis.
=> `STRICT_REDUCTION_OBSERVED = NO` (genuine completed experiment, no strict
headline gain).

## Secondary cost (separate axis, NOT the headline)

The repaired arm removes a REAL, measured secondary cost in both F01 and F02:
`operator_confirmations` +1, `extra_avoidable_discovery` +1, `verification_attempts`
+1, `probe_starts` +1. This is reported separately and is NOT promoted to a
strict-reduction claim.

## F06/F07 renewal (completed; second run cmd_my6egd53c5ww6h8j, 5/5 PASS)

Receipts in `run-t02/` (F01, F02, F06, F07 re-emitted by the renewal run):

- **F07 renewal** (`run-t02/run-receipt-F07.json`): the native receiving path
  (`run_commands.execute`) WITHHOLDS the readiness diagnostic in BOTH arms —
  observed `readiness=ABSENT`, `reason=ABSENT`, `probe_delta=0`. No positive is
  promoted by the native path and the native read added zero probes (measured).
- **F06 renewal** (`run-t02/run-receipt-F06.json`): a refused foreign identity
  (`../outside`) yields `outcome=VERIFICATION_REFUSED` with **measured
  `dispatched=0`** (fixture-invocation delta) — an event count, NOT C4's literal
  `dispatchedAnything:false`.

## F03–F05 (reused, unmodified)

- F03 (revoked-observation safety pair), F04 (bounded inventory neutral pair) and
  F05 (custody neutral pair) retain their C4 real-valued evidence unchanged at
  the same admitted subject; not re-run here (the ACT permits reuse by exact
  evidence for safety/neutral cases).

## W2 status

W2 deliverable complete: frozen measurement manifest, F01/F02 mandatory new
paired runs with the faithful C2 label-only baseline and MEASURED event counters,
F06/F07 renewal (measured), F03–F05 reused, paired summary, receipts. Headline
`STRICT_REDUCTION_OBSERVED = NO`; a real measured secondary cost reduction is
reported separately. SECONDARY_* and headline claims are distinct.
