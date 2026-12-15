# 00 — ACT-CLINEMM-BJCC-01 summary

**Terminal disposition: D4 — BACKGROUND_JOB_CAPTURE_INSUFFICIENT**
(one live anomaly classified; its settlement boundary is not observable in the
available evidence, so no repair is authorized)

## 1. What actually happened

The operator's session `1797350783391_ft65h` (ACT-CLINEMM-DEV-02C-04-C6,
extension `4.1.26-b3d139aa5`, provider `openai-compatible/deepseek-v4.1-flash`)
entered at source `6b4aa5e5` — exactly this repository's HEAD. Its own local C6
commits followed (`f5061fb4`, `8a0df15f`).

Two owned background jobs reached terminal state and their terminal results were
returned to the model **repeatedly**:

| Job | Terminal state | Returned by |
|---|---|---|
| `cmd_mxox4wjmg16d82s3` | `cancelled` (SIGTERM) — first await saw `containment_failed` at 206 s | 1 await + 4 batch drains |
| `cmd_mxox9hoxh8g369ce` | `exited 0` | 1 await + 4 batch drains |

Every returned batch entry carried `ok: true`. Yet the TWL completion hold emitted
the same text **five times**:

> Completion is HELD: the work ledger is complete, but 2 background terminal
> results have not been observed yet.

The model complied with the hold's instruction four times (batch drain) and twice
more with single host-owned awaits, submitted five times (each reported
`submitted (verified=true)`), and was refused completion after every one.

## 2. Where progress stopped

Progress stopped at **settlement**, not at execution, not at scheduling and not at
waiting. The batch drain's identity source and the hold's outstanding set are the
**same accessor**
(`BackgroundNotifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner`), so a drain
that returns `ok:true` for an identity the hold still enumerates means: the
observation was DELIVERED, the settlement did not remove it.

Aggravating observation: in the same run the ledger's work plane refused a
`run_commands` call with "Every recorded obligation is settled" (msg 370) while
the completion hold insisted two terminal results were unobserved. Two authorities
in one turn disagreed about the same obligations.

## 3. What was reproduced

- **Reproduced (executable, REAL_PRODUCTION_SEAM):** the awaited-job mechanics.
  40 tests passed across `command-status-tool.terminal-await.hoba01`,
  `…delegated-wait-authentication.a2`, `…terminal-inline-conservation.a2w0w1`
  and `completion-drain-model-boundary.hce01-w5.green` (batch drain up to 256
  identities, accessor empty afterwards).
- **Reproduced (LIVE):** a completion hold that is non-actionable — it demands an
  action the model performed, gives no provenance, and never changes its answer.
- **NOT reproduced:** the persistent hold itself as an executable witness. The
  decisive suite (`terminal-completion-drain01.tcd01.c24-c-bridge`) cannot attach
  a ledger in this checkout because the compiled TWL kernel's provenance artifact
  is absent (`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js.build.json`;
  the named `scripts/build-elm.sh` does not exist). 5 tests blocked, 0 ACT-owned
  failures.
- **NOT verified:** the "nine queued messages" figure. The session store holds no
  queue snapshot; exactly ONE background-completion notification exists in the
  transcript. The number is recorded as `UNKNOWN`, never as zero.

## 4. Proven vs suspected

Proven: the execution authority and the explicit await are correct; an
already-terminal job does not cost an execution wait; a fully successful batch
drain does empty the accessor; the transcript's two jobs were terminal and their
results were available.

Suspected (not proven): that the identity survived in one of the coordinator's
three ownership representations (`notificationMarkers`, `heldTerminalResults`,
`nonNotifyTerminalObservations`) because the observing path settled a different
bucket — `H9_SETTLEMENT_OR_RECONCILIATION_FAILURE`. Also suspected: the installed
`4.1.26` build may differ from the audited source in this seam (`H14`).

## 5. What can be simplified

Three mutable collections plus a reserved-marker set represent one logical fact,
read through one concatenating accessor with no de-duplication, and settled by
three different paths. Consolidating that into one owner-keyed observation
authority is the prerequisite for any transition extraction; extracting transitions
over the current shape would mirror the distributed authority, not replace it
(recommendation: `AUTHORITY_CONSOLIDATION_REQUIRED_BEFORE_ELMIZATION`).

## 6. What to implement next

**BJCC-02** — witness the bucket provenance with a compiled TWL kernel, then make
settlement remove an identity from exactly the bucket that owns it, and make the
accessor report each logical identity once. Then **BJCC-03** (late wake after a
settled await) and **BJCC-04** (invocation state vs job state on the card).
Nothing was repaired here: the cause is not yet bounded.
