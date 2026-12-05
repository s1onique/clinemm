# W0 — Application completion boundary discrimination

ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W0).

## 1. RED reproduction

`apps/vscode/src/dev/verify-clinemm/__tests__/verify-clinemm.connected-journey.test.ts`
J1.1 gained the missing assertion:

    expect(evidence.application.completionHeld).toBe(false)

Executed:

    cd apps/vscode && node node_modules/.bin/vitest run --config vitest.config.verify-clinemm.ts

Result: **1 failed / 13 passed**. Failure: `AssertionError: expected true to be false`
at that line. The connected verifier returned PASS while the application
completion authority HELD.

## 2. The four hypotheses

**(1) The headless driver BYPASSES the production completion gate.**
`src/dev/verify-clinemm/connected-journey.ts` builds

    const runtime = new AgentRuntime({ model, tools: [...] })

with NO `completionPolicy`. `AgentRuntime.getCompletionGateHold()`
(`sdk/packages/agents/src/agent-runtime.ts:2654`) therefore never consults
`taskWorkLedgerCompletionGate`. Production installs the gate at
`src/sdk/cline-session-factory.ts:1830`:

    completionPolicy: { completionGate: taskWorkLedgerCompletionGate },

**CONFIRMED.**

**(2) AgentRuntime completion IS a narrower lifecycle boundary than
application-task completion.** `status=completed` is the model's own
no-tool-call decision (`agent-runtime.ts:2635-2700`, the
`getCompletionReminderMessages` seam). Application-task completion is the TWL
`evaluate_completion` -> `authorize_parent_completion` disposition.

**CONFIRMED.**

**(3) The production completion gate is NOT invoked-and-ignored: it is never
reached in the driver.** The driver instead calls
`taskWorkLedgerCompletionHold(options.sessionId)` AFTER `runtime.run()`
returned and stores the result in `application.completionHeld` — the post-hoc
query shape the mission forbids. **CONFIRMED (bypass, not invoke-and-ignore).**

**(4) The root semantic obligation is NEVER settled by the scripted model.**
Durable predecessor snapshot
(`docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-02/evidence/qualification/j2-invocation/twl-durable-snapshot.json`):

    root                -> in_progress / semantic_attestation / no receipts
    av2-connected-artifact -> verified / host_verification / receipt [verified]

The scripted model proposes, selects and verifies the CHILD, then finishes; it
never requests verification for, nor attests, the ROOT. **CONFIRMED.**

## 3. Conclusion

NOT a production regression. The production path is correct; the harness
claimed a narrower runtime boundary as application completion and never settled
the root obligation. The intended repair belongs to the verification harness
and its claims, not to production semantics.
