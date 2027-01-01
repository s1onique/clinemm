# W2g — residual replay lifecycle conservation (OBSERVED + EXACT RESIDUAL)

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`

Subject when executed: HEAD `0646888c390812bdf83ddfb5bfd146c505bcd108`

The ACT requires five subclauses — reconnect, partial-to-terminal, repeated /
out-of-order updates, background-envelope completion, and publication
failure/recovery — "observed or reported as exact residual", and explicitly
states that the C9 seven tests are historical evidence, NOT coverage of these
additional subclauses. I therefore re-ran them and searched for the remainder.

## 1. Subclauses OBSERVED by execution

| subclause | observation | command / result |
| --- | --- | --- |
| repeated terminal updates | C9 lifecycle: "INVARIANT: the owner marks the REAL occurrence during translation and the guard holds for an immediate replay"; "DELAYED within the same iteration: replay after intervening committed rows stays idempotent" | `bun test src/sdk/__tests__/alm05c9.q08-replay-lifecycle.test.ts` (apps/vscode) -> **7 pass / 0 fail** |
| repeated terminal updates (measured) | C7 receiving: `Q08 RECEIVING REPLAY {"afterFirstCommandRows":1,"afterSecondCommandRows":1,"distinctCommandTs":1,"executorStarted":0,"approvalCallbacks":1,"toolFinishedEmitted":1}` | `bun test src/sdk/__tests__/alm05c7.q08-terminal-replay-receiving.test.ts ...` -> **12 pass / 0 fail** (2 files) |
| partial->terminal | C7 receiving control: "CONTROL (lifecycle): content_start then terminal replaces in place — ONE row" | included in the 12-pass run |
| legitimate new turn / occurrence | "LEGITIMATE CONTROL: a genuinely NEW occurrence (distinct real toolCallId) commits its OWN row"; "the SAME toolCallId delivered into a NEW owner scope commits its own row there" | C9 lifecycle suite |
| no extra settlement/effects/approval | "UPSTREAM CARDINALITY: one producer terminal event, one approval callback, zero executor starts" | C9 lifecycle suite |
| background-envelope (started half) | W2b Q06c: "a backgrounded envelope yields a started, non-terminal disposition — not absence, not not-executed" | `bun test src/sdk/__tests__/alm05c10.w2b.q06b-c.witness.test.ts` -> 1 pass / 0 fail |

Dedupe is confirmed occurrence/toolCallId SCOPED (not text-scoped): the same
trusted ID replays idempotently, a different ID commits its own row, and the
same ID in a NEW owner scope commits there. Presentation truthfulness holds in
the paired renderer witness already executed under W2f (no false `Completed`,
`rejected_before_execution` conserved).

## 2. Subclauses NOT observable under this harness — EXACT RESIDUAL

Established by an owning-seam inventory, not by a failed search alone.

| subclause | owning seam found | why NOT observable here |
| --- | --- | --- |
| **reconnect** | `reconnect` exists ONLY in the standalone/transport layer: `apps/vscode/src/standalone/core-connection.ts`, `core-connection-stream.ts`, `core-connection-dispatcher.ts`, `core-connection-protocol.ts`, `cline-core.ts`, and the generated grpc host `core_connection.ts`. There is NO `reconnect` in `apps/vscode/src/sdk/` and none in `message-translator.ts`. | ALM-05's terminal dedupe lives at the extension receiving/translator owner. A transport reconnect is a different owner (standalone core connection) that does not re-deliver terminal chat messages into the translator, so the "reconnect re-delivers a terminal" route does not exist at this scope. Exercising the standalone reconnect would be a different contract, not this subclause. |
| **out-of-order updates** | the translator's ordered lifecycle is content_start -> terminal, with `projectSessionMessagesForDisplay(messages)` at line 3637 producing the display projection; the incumbent receiving owner is the per-iteration settlement memory exercised by the C9 suite (`reset()` per iteration, `clearTurnOutcome()` at a turn boundary). | No existing owner accepts a terminal BEFORE its start for the same occurrence: the harness drives the real receiving path, which is single-pass per iteration. There is no supported route to inject an out-of-order pair without fabricating an internal stamp, which the ACT forbids. Left as residual rather than simulated. |
| **background-envelope COMPLETION** | the backgrounded envelope is observed as started/non-terminal (W2b Q06c). Completion would require a later terminal for the same backgrounded occurrence. | The started state IS observed; the subsequent completion of a backgrounded occurrence is not reachable through the current harness route without adding a new execute/terminal path (forbidden). The C9/C7 suites cover completion for a normal (non-backgrounded) occurrence, not for the backgrounded one. |
| **publication failure / recovery** | publication is the display projection built inside the translator (`messages.push(...)`, `projectSessionMessagesForDisplay`); authority publication happens through the C10 commit which re-publishes the row with the same `ts` (message-translator.ts:2567-2616). There is no IO/throw surface in that projection. | No failure-injection point exists on the publication path at this scope: publication here is an in-memory projection with no fallible sink, so "publication failure" cannot be induced without adding production machinery (forbidden). Recovery-after-failure is therefore unobservable, not disproved. |

`grep -rln -i -E 'reconnect|out-of-order|outOfOrder|publication fail|publishFail'`
over all `alm05*.test.ts(x)` returned NOTHING, confirming that no earlier ALM-05
witness (C5-C9 included) claimed these subclauses.

## 3. Consequence

No runtime defect was REPRODUCED in this item, so no RED exists and none was
invented; production edits remain forbidden and none was made. Four of the five
classified subclauses are recorded as exact residuals with their owning seams
named above; the observable ones pass. This is a truthful partial, not a
coverage claim and not a D1 satisfaction.
