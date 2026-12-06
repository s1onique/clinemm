# HCE-01 / W1 — Executable RED (deterministic, zero provider inference)

## Witness

`apps/vscode/src/sdk/__tests__/completion-drain-scalability01.hce01-w1-red.test.ts`

Uses REAL production seams only (no re-implementation):
- `BackgroundNotifyCoordinator` (real class) — held terminal-result ledger;
  `recordNonNotifyTerminalObservation` seeds fire-and-forget terminal facts the
  host ALREADY observed; `unconsumedTerminalCountForOwner` /
  `unconsumedOwnedTerminalJobIdsForOwner` are the barrier's view.
- `formatCompletionContinuationPrompt` (real formatter) — the bounded wake prompt
  (`COMPLETION_CONTINUATION_PROMPT_MAX_BYTES = 2048`, `[+N more]` truncation).

Model-facing observation op = one `command_status` invocation per jobId (the
production contract: `command_status` is single-job, `required: ["jobId"]`; it is
the only consumer of a non-notify terminal observation). One such op = one
provider round-trip in a real run.

## Driver command

```
cd apps/vscode
PATH="$HOME/.bun/bin:$PATH" bun node_modules/vitest/vitest.mjs run \
  --config vitest.config.ts \
  src/sdk/__tests__/completion-drain-scalability01.hce01-w1-red.test.ts
```

## Captured output (RED)

```
❯ ...completion-drain-scalability01.hce01-w1-red.test.ts (6 tests | 3 failed) 7ms
     ✓ N=1: the bounded continuation prompt enumerates EVERY outstanding identity
     ✓ N=16: the bounded continuation prompt enumerates EVERY outstanding identity
     × N=64: ... expected 51 to be 64
     × N=128: ... expected 51 to be 128
     × N=256: ... expected 51 to be 256
     ✓ N=256: truncated identities are permanently inaccessible ...
 Test Files  1 failed (1)
      Tests  3 failed | 3 passed (6)
```

## Scaling behaviour (observed)

| N held | identities named in ONE prompt | continuation rounds to drain | model-facing observation ops |
|-------:|-------------------------------:|-----------------------------:|-----------------------------:|
| 1      | 1                              | 1                            | 1                            |
| 16     | 16                             | 1                            | 16                           |
| 64     | 51                             | 2 (ceil 64/51)               | 64                           |
| 128    | 51                             | 3                            | 128                          |
| 256    | 51                             | 6                            | 256                          |

## Interpretation (W1 categories)

- **A. Already observed, require mechanical settlement:** the
  `recordNonNotifyTerminalObservation` entries — the host's terminal listener
  already witnessed the terminal fact. Yet completion is held until the MODEL
  performs one `command_status` per identity → **O(N) provider invocations for
  purely mechanical settlement** (the excessive drain).
- **B. Unobserved, require semantic interpretation:** not distinguished by the
  current drain path — treated identically to (A).
- **C. Truncated / inaccessible identities:** for N ≥ ~64 the single bounded
  prompt names only 51 identities and emits `[+N more]` with NO jobIds. The model
  cannot issue `command_status` for the un-named tail from that prompt; the tail
  is reachable only by draining the named subset first and re-triggering another
  continuation round (`ceil(N/51)` rounds). This is the multi-round "repeated
  batches of terminal-result consumption" and "truncated job identities /
  attempted prefix probing" shape in the MC-02 incident.
- **D. Duplicate/stale/foreign-owner:** idempotent settle + owner-guard already
  correctly reject (CHRP-01-F/G/H pass); NOT the defect.
- **E. Running autonomous owners:** barrier conjunct is correct; NOT the defect.
- **F. Capacity recovery/reclamation:** HTEC02 caps hold; NOT the first defect.

## Which mechanisms require additional model invocations and why

1. **Per-identity confirmation of already-observed facts.** The barrier holds on
   `unconsumedTerminalCountForOwner` and every representation is cleared only by
   a model-initiated `command_status`. The host already holds the terminal
   classification (compact receipt / non-notify observation); re-requiring the
   model to re-observe it is a semantic acknowledgment of ALREADY-observed
   evidence → one provider invocation per receipt.
2. **Continuation amplification.** Because the prompt is byte-bounded to ~51
   identities, an N-receipt held set needs `ceil(N/51)` continuation turns, each
   an autonomous model turn, to make every identity nameable.
