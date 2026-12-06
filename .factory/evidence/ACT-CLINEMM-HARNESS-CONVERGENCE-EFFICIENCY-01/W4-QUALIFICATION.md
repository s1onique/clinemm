# HCE-01 / W4 — Qualification

## GREEN through the original reproduction

`completion-drain-batch-drain01.hce01-w4-green.test.ts` — **8 tests passed**:
- N ∈ {1,16,64,128,256}: a single `command_status({ allOutstanding: true })` settles
  EVERY outstanding identity, returns one `results` entry per identity (exact `jobId`),
  and drives `unconsumedTerminalCountForOwner` to 0.
- Repaired W1 (`completion-drain-scalability01.hce01-w1-red.test.ts`): every outstanding
  identity is reachable from ONE continuation — named inline for small sets, or via the
  actionable `allOutstanding` batch instruction for the truncated tail. All cases pass.

## Necessity / ablation

W4 ablation test: draining 256 via the pre-repair single-job surface needs O(N) operations
(N/2 single-job calls measured for half the set + 1 batch call for the remainder, total < N).
The batch path is what collapses N model-facing ops into ONE — the repair is necessary.

## Conserved invariants (all GREEN)

- **CHRP-01 parked-result settlement** — `completion-held-result-progress01.chrp01.test.ts`
  9/9 pass (CHRP-01-B/C/D/E/F/G/H).
- **Running-owner protection** — CHRP-01-D Phase B (barrier holds on a genuinely-running
  owned job even after the outstanding-result conjunct is discharged).
- **Genuine outstanding-result protection** — CHRP-01-D Phase A.
- **Exact session/task/job identity** — batch entries carry exact `jobId`; owner guard is the
  existing `unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)` authority.
- **Same-cardinality replacement** — CHRP-01-E.
- **Duplicate idempotence** — CHRP-01-F + W4 idempotence (second batch after full drain →
  empty results, count stays 0).
- **Foreign and stale receipt exclusion** — CHRP-01-G/H (foreign/stale observations do not
  settle a parked obligation).
- **Partial batch failure semantics** — W4 PARTIAL BATCH FAILURE: an identity with no
  observable fact returns `ok:false` carrying its `jobId`; siblings still settle; the
  unresolved id remains outstanding (no abort, no blind settle).
- **Capacity limits and reclamation** — HTEC02 caps unchanged; batch iterates the
  coordinator's already-admitted identity set (≤ `MAX_OBSERVATION_CAPACITY`).
- **Single completion commitment** — the completion barrier gate
  (`unconsumedTerminalCountForOwner`) is untouched; committing requires count 0.
- **No unbounded continuation loop** — NoProgress/stall policy untouched; the batch drain is
  one tool call, not a continuation loop.

## Zero provider invocations for purely mechanical settlement

The batch drain is host-side only: `command-status-tool.ts` imports no provider / LLM /
network client; settlement runs through the existing coordinator Path B/C methods. The
deterministic witness drives only the coordinator + tool and completes with zero provider
calls (asserted by construction in the W4 idempotence/zero-provider test).

## Scaling report (batch drain)

| N held | model-facing observation ops (pre-repair) | ops with batch repair |
|-------:|------------------------------------------:|----------------------:|
| 1      | 1                                         | 1                     |
| 16     | 16                                        | 1                     |
| 64     | 64                                        | 1                     |
| 128    | 128                                       | 1                     |
| 256    | 256                                       | 1                     |

Continuation rounds: pre-repair ceil(N/~51); post-repair 1.

## Targeted suites + canonical typecheck

- `completion-drain-*` (W1/W2/W4) + `completion-held-result-progress01.chrp01` →
  **27 passed / 27**.
- `bun x tsc --noEmit -p apps/vscode/tsconfig.json` → no diagnostics referencing
  `command-status-tool.ts`, `background-notify-coordinator.ts`, or the new tests.
- Note: `background-completion-barrier01.bcb01.test.ts` has 10 PRE-EXISTING failures in
  this checkout (environment-driven `run_commands` foreground JSON-parse), verified identical
  with the repair stashed — not caused by this change.

## Terminal disposition

COMPLETION_DRAIN_EFFICIENCY_SOURCE_QUALIFIED_LIVE_PENDING — source-qualified via a
deterministic, zero-provider witness; live qualification remains during ordinary dogfood.
