# ACT-CLINEMM-STQ-01-C2 — W1.2 P0: production-authority divergence reproduced

**Disposition: D3 — `HALT_P0_STQ_PRODUCTION_AUTHORITY_DIVERGENCE`**

The C-TOOL abort-to-completed divergence is **NOT** a substituted-authority
artefact. It persists when **both** load-bearing production authorities are
replaced by their real counterparts. Production source was **not** changed and
no repair was attempted in this ACT.

## The discriminator

`apps/vscode/src/sdk/__tests__/task-work-ledger.stale-terminal-qualification-dead-end01.c2.real-authority.test.ts`

Preserved byte-identically as
`stq01c2.w1.real-authority.discriminator.failing.test.ts`
(SHA-256 `61c60364515617b6ccadd69d735dbb7870a095bfc636b8024d842a02a65e27b1`,
identical for both copies).

Command:

    cd apps/vscode && bunx vitest run \
      src/sdk/__tests__/task-work-ledger.stale-terminal-qualification-dead-end01.c2.real-authority.test.ts

Result: **EXIT 1 — 1 failed | 2 passed (3)**

| Test | Result |
| --- | --- |
| `FIXTURE: the real compiled Elm kernel loads and the real production completion tool is registered` | **PASS** |
| `FRESH POSITIVE CONTROL: the real authority authorizes a genuine completion through the real tool` | **PASS** |
| `C-TOOL STALE ABORT: the real authority does not turn a stale abort into successful completion` | **FAIL** |

### What replaced the two C1 substitutions

| C1 substitution | Real production counterpart used here |
| --- | --- |
| synthetic `AgentTool` named `submit_and_exit` whose `execute()` returned a chosen string | the real tool from `createDefaultTools({ enableSubmitAndExit: true, executors: { submit } })` → `createSubmitAndExitTool`, whose executor is the canonical host-side `createVscodeSubmitExecutor()` (wrapped only to observe invocation; the returned acknowledgment is the real one). `lifecycle.completesRun === true` asserted. Input validated by the real `SubmitInputSchema`. |
| `legacyHarnessElmProvider()` — unconditional explicit `authorize` | the real compiled kernel: `setElmAuthorityProvider(REAL_KERNEL_PATH)` (`apps/elm/completion-authority/vendor/completion-authority.js`), records queued with `enqueueElmAuthorityRecord` in the production capture vocabulary, flushed at the real consult point, decision read via `getElmAuthorityCompletionDecision`. |

Only the deterministic scripted model transport remains substituted.

### Why the failing arm is not a broken fixture

The **fresh positive control passes**: with the *same* real tool and the *same*
real authority wiring and no stale advance, the real authority authorizes a
genuine completion and the host publishes `completed`. The real authority can
therefore authorize a genuine completion correctly; its authorization of the
*aborted* run is a distinct, load-bearing fact.

## The preserved RED

    AssertionError: expected 'completed' to be 'resumable' // Object.is equality
    Expected: "resumable"
    Received: "completed"
     at …c2.real-authority.test.ts:701:36
      701 |   expect(r.h.tracker.currentPhase).toBe("resumable")

Exact observed facts (`[STQ01C2-W1.2-C-TOOL-STALE]`):

```json
{"runtimeStatus":"aborted","runtimeAborted":true,"submitCalls":1,"modelRequests":1,
 "gateCalls":1,"doneCount":1,"terminalReason":"aborted",
 "elmDecisionKind":"authorize","elmDecisionReason":"no_hold_reasons",
 "elmCounters":{"total":1,"states":4,"decodeErrors":0,"kernelErrors":0,
   "authorize":1,"hold":0,"failure":0,"fallbackUsed":0,"sessionsActive":1,
   "lastDecision":"authorize","lastClassification":null,"lastHoldReasons":[]},
 "phaseWrites":[{"phase":"completed","writerId":"session-event-turn-complete-completed"}],
 "completedWrites":1,"currentPhase":"completed"}
```

So: the runtime **did** abort for the stale terminal qualification
(`runtimeAborted: true`), the **real** completion-tool attempt happened
(`submitCalls: 1`), the **real** compiled authority **authorized**
(`elmDecisionKind: "authorize"`, `hold: 0`, `failure: 0`, `decodeErrors: 0`,
`kernelErrors: 0`), and the host published an authoritative `completed` phase
through writer `session-event-turn-complete-completed`.

## Minimal proven receiving seam

    SdkSessionEventCoordinator completion-commit decision
      -> checkElmCompletionAuthority
      -> getElmCompletionAuthorityDecision
      -> completion-authority-elm-authority-runtime.getElmAuthorityCompletionDecision
      -> compiled completion-authority Elm kernel: agent_turn_done
      -> authorize (no_hold_reasons)
      -> phase writer id "session-event-turn-complete-completed" publishes "completed"

The Elm authority is fed `agent_turn_done` with a `runId` and **no run
outcome**, so a controlled stale-terminal-qualification abort is
indistinguishable from a successful turn end to the authority. This matches the
structural finding recorded in the ACT: `Codec.elm` models `agent_turn_done`
with `runId`, not with a run outcome. Success was suppressed by **neither**
substitution, so no one-factor ablation is required for causal attribution.

## Separate authorized repair reopen condition

A **separate** bounded ACT is required to repair this. Reopen only with
explicit operator authority for a production change, scoped to the proven
receiving seam above — the completion-commit eligibility decision must
distinguish a controlled non-success termination from a successful turn end
before an authoritative `completed` phase may be published, without weakening
freshness denial, terminal immutability, authority admission, publication or
result-consumption invariants. No production change is authorised or attempted
in ACT-CLINEMM-STQ-01-C2.

## Honest limitations

- An earlier run of this discriminator produced `submitCalls: 0` because the
  scripted model omitted the **required** `verified` boolean of the real
  `SubmitInputSchema` (summary >= 10 chars, `verified: boolean`). That was a
  **fixture defect**, corrected; it was never a production finding.
- This is a source/connected discriminator. **No** VSIX packaging, install or
  live GUI dogfood was performed (operator-owned, NOT_EXECUTED).
- W2 (residual witnesses/regressions), W3 (formal renewal) and W4 (sealing on an
  exact committed subject) were **not** executed: the W1 gate halted at P0.
  They remain outstanding and are not claimed.
