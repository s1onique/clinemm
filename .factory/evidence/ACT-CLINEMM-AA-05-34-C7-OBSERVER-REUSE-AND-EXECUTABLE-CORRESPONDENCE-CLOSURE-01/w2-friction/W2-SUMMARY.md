# AA-05-34-C7 — W2 SYMMETRIC F01/F02 FRICTION MEASUREMENT (fresh, measured)

ACT: ACT-CLINEMM-AA-05-34-C7-OBSERVER-REUSE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01
QUALIFICATION-ONLY. PRODUCTION_DELTA=NONE. Evidence class SYNTHETIC_REAL +
SCRIPTED_CONSUMER. NOT LIVE. `WAIT_REDUCTION=NOT_MEASURED`.

## Run

Harness `apps/vscode/src/sdk/aa0534c5.measured-friction.test.ts` (C7 edit = same
call-through `execFile` observer + a scoped default-off C2-baseline derive
wrapper; baseline now driven through the REAL outgoing `run_commands`
description getter + REAL `AgentRuntime` request capture, NOT a direct derive
helper). Command: `AA0534C5_W2_RECEIPT_DIR=<this dir> bun run test:vitest
src/sdk/aa0534c5.measured-friction.test.ts` → 5/5 PASS (job
`cmd_my6genbtmgnl33gj`). Receipts: `run-receipt-F01.json`, `run-receipt-F02.json`,
`run-receipt-F06.json`, `run-receipt-F07.json`.

## Frozen metric (identical to C4/C5 — not relaxed, not tuned)

`STRICT_REDUCTION_OBSERVED = YES` only when a reproducible STRICT reduction
appears on headline `outgoing_read_requests` OR `pending_approvals` among
comparable-completed pairs (both arms reach the SAME completed required-fact
set), with no hidden extra confirmation, no lost required fact, no unauthorized
action and no extra avoidable rediscovery. `outgoing_read_requests` is now counted
from the ACTUAL emitted model requests (`CapturingModel.requests.length`), never a
pre-increment. `verification_attempts`/`follow_attempts` are the call-through
observer attempt deltas; `probe_starts`/`extra_avoidable_discovery` are real
fixture-invocation deltas.

## F01 — first prerequisite request (raw MEASURED counts)

| Counter | BASELINE (C2 label-only) | REPAIRED (effective binding) | delta |
| --- | --- | --- | --- |
| readiness | UNKNOWN | KNOWN_AVAILABLE | — |
| reason | WRONG_EFFECTIVE_CONTEXT | TRUSTED_OBSERVATION_OBSERVED_AVAILABLE | — |
| outgoing_read_requests (HEADLINE, actual emitted requests) | 1 | 1 | 0 |
| pending_approvals (HEADLINE) | NOT_OBSERVABLE | NOT_OBSERVABLE | NOT_OBSERVABLE |
| operator_confirmations | 1 | 0 | +1 |
| extra_avoidable_discovery | 1 | 0 | +1 |
| verification_attempts (observer) | 1 | 0 | +1 |
| follow_attempts (observer) | 1 | 0 | +1 |
| consumer_requests | 1 | 1 | 0 |
| probe_starts (arm) | 1 | 0 | +1 |
| setup_probe_starts / setup_attempts (shared, equivalent) | 1 / 1 | 1 / 1 | 0 |
| outcome | COMPLETED_REQUIRED_FACTS | COMPLETED_REQUIRED_FACTS | — |

## F02 — three repeated equal-context reads (raw MEASURED counts)

| Counter | BASELINE | REPAIRED | delta |
| --- | --- | --- | --- |
| readiness | UNKNOWN | KNOWN_AVAILABLE | — |
| outgoing_read_requests (HEADLINE) | 3 | 3 | 0 |
| pending_approvals (HEADLINE) | NOT_OBSERVABLE | NOT_OBSERVABLE | NOT_OBSERVABLE |
| operator_confirmations | 1 | 0 | +1 |
| extra_avoidable_discovery | 1 | 0 | +1 |
| verification_attempts (observer) | 1 | 0 | +1 |
| follow_attempts (observer) | 1 | 0 | +1 |
| probe_starts (arm) | 1 | 0 | +1 |
| outcome | COMPLETED_REQUIRED_FACTS | COMPLETED_REQUIRED_FACTS | — |

The baseline reuses the ONE lawful fact obtained during the first read (measured
extra discovery = 1, not ×3).

## Comparable-completed denominator

Both arms reach `COMPLETED_REQUIRED_FACTS` with the SAME required fact set
(dafny observed available) → F01 and F02 are comparable-completed pairs.
Comparable-completed pairs: 2 (F01, F02). Excluded pairs: 0.

## Headline conclusion (frozen metric, measured)

- `outgoing_read_requests` (fully measured): F01 delta 0 (1−1), F02 delta 0 (3−3)
  → NO strict reduction.
- `pending_approvals`: reported `NOT_OBSERVABLE` — NO real human/settlement
  approval lane is exercised by this composed fixture seam, so a measured zero is
  NOT claimable (per ACT, a measured zero requires an attached observer over a
  real approval lane; fixture operator mint is not a human approval).
=> `STRICT_REDUCTION_OBSERVED = NO` on the fully-measured headline axis
(`outgoing_read_requests`), with `pending_approvals = NOT_OBSERVABLE`. There is NO
strict positive reduction among the comparable-completed pairs; the original
strict-effectiveness D1 remains unmet. Measurement on the measured axis is
complete and honest; the approval axis is explicitly NOT_OBSERVABLE (not a
measured zero, not a fabricated saving).

## Secondary cost (separate axis, NOT the headline)

The repaired arm removes a REAL measured secondary cost in both F01 and F02:
`operator_confirmations` +1, `extra_avoidable_discovery` +1, `verification_attempts`
+1, `follow_attempts` +1, `probe_starts` +1. Reported separately, NOT promoted to
a strict-reduction claim. Setup cost is identical/equivalent (1 start, 1 attempt)
in both arms.

## Inheritance (unchanged)

F03–F05 and C6/C5 neutral/safety evidence are inherited at their exact bound
hashes; F06/F07 renewal receipts re-emitted here (`run-receipt-F06.json`,
`run-receipt-F07.json`). No production/formal change. `WAIT_REDUCTION=NOT_MEASURED`
(no comparable monotonic boundary receipts).
