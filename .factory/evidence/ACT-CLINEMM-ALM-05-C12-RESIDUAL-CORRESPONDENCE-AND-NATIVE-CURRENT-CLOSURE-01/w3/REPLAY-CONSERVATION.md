# ACT-CLINEMM-ALM-05-C12 — W3e REPLAY / LIFECYCLE CONSERVATION (fresh on this subject)

All runs in this step: cwd = `apps/vscode`, `~/.bun/bin/bun` 1.4.4, on the
committed subject `6397e77e7`.

## 1. C7 / C8 / C9 replay rosters — GREEN

`src/sdk/__tests__/alm05c7.q08-terminal-replay-receiving.test.ts` +
`alm05c8.q08-replay-idempotence.test.ts` +
`alm05c9.q08-replay-lifecycle.test.ts` → **16 pass / 0 fail**, 59 expect.

## 2. C11 W2g replay-conservation witness — GREEN, measurements reproduced

`src/sdk/__tests__/alm05c11.w2g.replay-conservation.witness.test.ts` →
**5 pass / 0 fail**, 26 expect. Raw measured counters printed by the witness:

| Case | Measured |
| --- | --- |
| A. OUT-OF-ORDER (terminal before any partial; then a LATE partial) | `{"afterTerminal":1,"afterLatePartial":2}` |
| A2. CONTROL ordered partial → terminal | keeps ONE row (incumbent lifecycle invariant) |
| B. BACKGROUND COMPLETION (backgrounded envelope → later same-id completion; new occurrence) | `{"afterBackgrounded":1,"afterCompletion":1,"afterNew":2}` |
| C. PUBLICATION FAILURE/RECOVERY (throwing listener) | `{"afterTerminal":1,"deliveredRows":2}` |
| D. RECONNECT (fresh receiving owner re-receiving the same trusted terminal) | `{"firstOwnerRows":1,"secondOwnerRows":1}` |

## 3. ADJUDICATION against the owning contract (not inferred from witness comments)

The owning contract was read from `apps/vscode/src/sdk/message-translator.ts`
itself:

- **`message-translator.ts:642-661`** — the guard is
  `markCommandTerminalSettled(toolCallId)` /
  `isCommandTerminalSettled(toolCallId)`, documented as recording that a
  `say:"command"` **terminal** row was committed for THIS occurrence and
  reporting a same-occurrence **re-delivery** "so the caller does not mint a
  second row. Keyed ONLY by the trusted occurrence identity, never by command
  text or chronology; a genuinely new occurrence has a different id and is
  unaffected."
- **Call sites measured: exactly two, both inside the `content_end` (terminal)
  branch** for `run_commands` / `execute_command` —
  `message-translator.ts:2647` (consult) and `message-translator.ts:2732`
  (record). The `content_start` partial path does **not** consult the guard.

Adjudicated outcomes:

1. **Late partial after terminal, `1 → 2` — LEGITIMATE.** The contract's
   invariant is "a terminal **replay** must not mint a second terminal row". A
   `content_start` partial is not a terminal re-delivery, so the guard is not
   consulted on that path and the partial commits its own `partial: true` row.
   The contracted invariant still holds in the measurement: the terminal row is
   counted once (`afterTerminal 1`) and the second row IS a partial. No repair.
2. **Suppressed later background completion, `afterCompletion` staying `1` —
   LEGITIMATE.** The backgrounded envelope path commits the terminal row and
   calls `markCommandTerminalSettled` (`:2732`), so a later `content_end` for the
   SAME trusted `toolCallId` is a same-occurrence terminal re-delivery and is
   suppressed by the documented single-settlement guard; the committed row keeps
   `commandCompleted:false` / `backgrounded`. This is the contract, not a
   defect. Changing it would be a new lifecycle design, not a repair of an
   original ALM-05 proposition. No repair.

**Neither behaviour is an original ALM-05 violation, and no repair was made.**

## 4. Measured scope limits (stated, not hidden)

- Case D (`firstOwnerRows 1 / secondOwnerRows 1`) is **state-local**: a FRESH
  receiving owner starts with fresh translator state and re-commits the same
  trusted terminal. This is **not** durable cross-reconnect deduplication and
  **not** a global exactly-once claim.
- C9's lifecycle roster measures two further limits: the **per-iteration
  `reset()`** clears the settlement memory, so a replay afterwards is NOT
  recognised; and **`clearTurnOutcome()`** at a turn boundary clears it too.
  The single-settlement guard is therefore scoped to one translator state within
  one iteration/turn.
- No global exactly-once claim is made anywhere in C12, and no new persistence
  design was introduced.

