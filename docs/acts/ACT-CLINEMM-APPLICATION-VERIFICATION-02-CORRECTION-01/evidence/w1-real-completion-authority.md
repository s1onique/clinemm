# W1 — The real application completion authority

ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W1).

## What changed in the driver

`apps/vscode/src/dev/verify-clinemm/connected-journey.ts`:

1. The runtime is now built WITH the production completion gate, installed at
   the same decision seam production uses
   (`src/sdk/cline-session-factory.ts`: `completionPolicy: { completionGate:
   taskWorkLedgerCompletionGate }`), plus `sessionId` so the gate resolves the
   ledger binding.
2. The scripted model journey was extended through the ordinary protocol:
   inspect -> propose_breakdown -> select -> run_commands -> command_status ->
   request_verification (real host verifier) -> FIRST completion attempt
   (gate HOLDS) -> attest_completion on `root` (authorized model-callable
   protocol) -> SECOND completion attempt (gate ACCEPTS).
3. The application observation is now read from the DURABLE ledger's own
   terminal disposition, not from a post-hoc gate query after `run()`.

## Executable observations

Command: `cd apps/vscode && node node_modules/.bin/vitest run --config
vitest.config.verify-clinemm.ts ... -t 'J1.1'` -> 1 passed.

Captured evidence record (`application`):

    runtimeStatus:                "completed"
    finishReason:                 "completed"
    completionHeld:               false
    completionAccepted:           true
    terminalDisposition:          "completed"
    terminalReason:               "parent_completion_authorized"
    holdObservedAtModelBoundary:  true
    holdMessageText:              "[TASK WORK LEDGER] Completion is HELD
                                    (hold_parent_completion). ... Remaining
                                    mandatory work: root. ..."

The hold text is the production authority's own message, observed IN the model
request (the runtime delivers it as a user reminder), so it is a MODEL-VISIBLE
observation at the runtime/model-request boundary.

Durable committed snapshot (revision 9):

    status: { kind: "terminal", disposition: "completed",
              reason: "parent_completion_authorized" }
    policy: semantic_attestation_authorized
    root                 -> attested  / semantic_attestation / 1 attestation
    av2-connected-artifact -> verified / host_verification  / receipt [verified]

The root obligation was settled ONLY through the model-callable
`task_work_ledger` tool (`attest_completion`), and the terminal disposition was
committed ONLY by the kernel's `authorize_parent_completion` transition, which
runs inside the production gate. The driver mutates no ledger state directly.
