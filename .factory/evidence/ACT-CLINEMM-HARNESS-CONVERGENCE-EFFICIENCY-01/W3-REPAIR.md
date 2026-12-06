# HCE-01 / W3 — Conditional bounded repair

## First violated invariant (from W2)

IDENTITY ENUMERATION FAILURE in the completion-continuation prompt: the sole
model-facing enumeration channel truncates the outstanding identities behind an
unactionable `[+K more … via this prompt's prefix]` suffix, and `command_status`
is single-job with no batch/enumeration tool, so draining N identities costs
O(N) model-facing operations and the truncated tail is inaccessible.

## Repair (smallest change to existing authoritative seams)

Two coordinated edits, both at the EXISTING receipt/completion seams — no new
persistent subsystem, no new state, no barrier/NoProgress weakening:

### 1. `apps/vscode/src/sdk/command-status-tool.ts` — bounded batch observation

- New OPTIONAL input `allOutstanding: true` on `command_status`
  (`inputSchema.required` is now `[]`; `jobId` still required unless
  `allOutstanding` is set). Input-validation for the single-job path is
  UNCHANGED (`readStatusInput` still enforces a non-empty `jobId`).
- When `allOutstanding` is set, the tool resolves the EXACT outstanding owned
  terminal identity list from the authoritative coordinator
  (`unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)`) and observes +
  settles EACH through the SAME existing single-job path (Path B
  `resolveObligation` / Path C `consumeNonNotifyTerminalObservation` /
  receipt path) via `tool.execute({ jobId, waitMs: 0 })`.
- Returns one envelope `{ ok, allOutstanding: true, results: [...] }` with one
  entry PER identity carrying that identity's terminal disposition. NO
  count-only acknowledgement; NO fabricated result; NO settlement logic added.

Why this is faithful (not a bypass): every settled identity still passes
through the existing canonical observation path with the existing owner guard,
so semantic observation is preserved (the model SEES each identity's
disposition). Availability/transport is NOT equated with canonical observation —
the batch call performs the real observation per identity.

### 2. `apps/vscode/src/sdk/background-notify-coordinator.ts` — actionable suffix

The truncation footer now reads:
`[+K more held jobIds — call command_status once with { "allOutstanding": true }
to observe and settle ALL N outstanding identities in one call]`
instead of the unactionable `…observed via this prompt's prefix`. The truncation
mark remains the source of truth for the count; the tail is now reachable via
the batch drain.

## Scope

Diff is limited to the two files above (+ evidence + new tests). The completion
barrier (`unconsumedTerminalCountForOwner` gate), NoProgress/stall policy, held
set semantics, owner guards, capacity caps (HTEC02), and single completion
commitment are untouched.

## GREEN (see W4)

`apps/vscode/src/sdk/__tests__/completion-drain-batch-drain01.hce01-w4-green.test.ts`
— `Tests 5 passed (5)` across N=1/16/64/128/256: a single `allOutstanding` call
settles every identity, returns one result per identity, and drives
`unconsumedTerminalCountForOwner` to 0.
