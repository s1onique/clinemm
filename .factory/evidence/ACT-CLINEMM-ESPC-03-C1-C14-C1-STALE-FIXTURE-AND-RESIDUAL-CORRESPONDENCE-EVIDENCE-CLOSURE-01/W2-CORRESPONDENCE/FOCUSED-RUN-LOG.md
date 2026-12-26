# W2 — focused supplementary witness executions (NOT canonical C14 campaign)

ACT: ACT-CLINEMM-ESPC-03-C1-C14-C1-STALE-FIXTURE-AND-RESIDUAL-CORRESPONDENCE-EVIDENCE-CLOSURE-01

These four executions were run fresh in C1 W2 on the current committed subject
(W1 commit `5e93920896c45ce7fdd6382f2d8479cc0c884b1b`, tree `fcaf74115ff337f9e12542db7933ed461b4d49d4`).
They are ACT-level SUPPLEMENTARY evidence for the clause rows that the accepted
C14 canonical invocation did NOT contain. They are NOT registered C14 phases and
extend no accepted scope. No production or registered input was modified.

Runner: incumbent package Vitest (`bun x vitest run` with each package's own
`vitest.config.ts`; vitest v4.1.10). No dedicated testbed, no custom harness.

## §1 — R21a/R21b (+ M5) — @cline/agents

Command:
`bun x vitest run --root sdk/packages/agents --config vitest.config.ts src/agent-runtime.execution-stagnation-actionability.espc03c1c2.test.ts`
Exit: 0. Result: 1 file passed, **2 tests passed (2)**.
- "ESPC-03 C1-C2 R21a (F01) — ... stops with the distinct reconnaissance reason at streak 0 with a spent run ceiling and an eligible but unadmitted R2" (prospective R2 NOT actionable)
- "ESPC-03 C1-C3 R21a — the R2 observer SEES a real activation (positive control): a genuinely exhausted R1 with an eligible parent/context and selection budget DOES emit a real R2 activation event" (positive control sees a REAL activation)

## §2 — R22a/R22b (+ M7 typed-receiver controls) — apps/vscode

Command:
`bun x vitest run --root apps/vscode --config vitest.config.ts src/sdk/__tests__/execution-stagnation-reconnaissance-cause-conservation.espc03c1c2.test.ts`
Exit: 0. Result: 1 file passed, **7 tests passed (7)**.
- projectMbtPayload retains stopReason and stagnationStopReason (never drops to {})
- projectStagnationDecisionHistory retains stopReason and evaluationReason
- RUNTIME_STOP_REASON_CLASSES admits the reconnaissance token (no UNKNOWN degradation)
- controls: incumbent causes conserved and an out-of-vocabulary value is DROPPED
- classifies an APPLIED reconnaissance stop into the stagnation category (taxonomy unchanged)
- renders a distinct, truthful label and detail — NOT "consecutive unproductive rounds"
- conserves the OLD stagnation presentation and the not-applied / operator / unknown controls

## §3 — R04 — @cline/core (deterministic incident-shaped, NOT live)

Command:
`bun x vitest run --root sdk/packages/core --config vitest.config.ts src/extensions/tools/execution-stagnation-incident-shaped.sep01.test.ts`
Exit: 0. Result: 1 file passed, **5 tests passed (5)**.
- PROBE 1 incident shape read as INSPECTIONS: status=completed terminations=[] modelRequests=32 rounds=31
- PROBE 2 incident shape read as EXECUTIONS: status=completed terminations=[] modelRequests=32 rounds=31
- PROBE 3 GENUINE stagnation control (same shape, identical content): status=aborted terminations=["execution_stagnation_recovery_exhausted"] modelRequests=17 rounds=17
- PROBE 4 novel ARGUMENTS alone cannot buy continuation: status=aborted recovery_exhausted modelRequests=16
- PROBE 5 an UNTRUSTED producer cannot assert progress: status=aborted recovery_exhausted modelRequests=15
EVIDENCE CLASS: deterministic incident-shaped replay — NOT matched live replay.

## §4 — G03/G04 (shell producer) — @cline/core

Command:
`bun x vitest run --root sdk/packages/core --config vitest.config.ts src/extensions/tools/execution-stagnation.espc03-shell-producer.test.ts`
Exit: 0. Result: 1 file passed, **8 tests passed (8)**.
- emits a canonical observation identity carrying the delivered output digest
- keeps the SAME delivered observation identical across repeated execution
- changes the identity only when the delivered observation changes
- does NOT include the command spelling or arguments in the identity
- emits NO fact for a FAILED inspection (nonzero exit / no match)
- emits NO fact for a recognised EXECUTION command
- emits NO fact for a structured argv command (not an inspection by default)
- emits NO fact for an UNKNOWN command the classifier cannot justify

## Not executed (deliberately)

- No canonical C14 campaign phase was re-run; no Dafny verification, audit,
  semantic-mutant or correspondence phase was re-executed for the conserved
  accepted receipt.
- No new test file, state machine, testbed or harness was created.
- The focused files were chosen because the W2 inventory showed their clauses
  were absent from the accepted C14 invocation; every other row is bound to the
  accepted artifacts recorded in CORRESPONDENCE-CROSSWALK.md.
