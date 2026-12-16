# 05 — Conservation summary (E9-DER-01)

## What was conserved

| Property | Status | Witness |
| --- | --- | --- |
| Reducer state transitions | CONSERVED | 45 expected-value assertions in `task-state.update.test.ts` + `task-state.explorer.test.ts` unchanged and green |
| Reducer purity (no clock, no I/O, no callbacks, no globals) | CONSERVED | "taskUpdate never mutates the input model", "zero side effects on Date.now()/Math.random()", M10 determinism, M7 no-prose |
| Terminal mapping (`completed` status -> completed; `aborted` -> resumable) | CONSERVED | `shadow-adapter.run-finished-status.correction01.test.ts` (4 tests) unchanged |
| Parallel tool identity | CONSERVED | S11 (3 tests), M11, PIN-R1A/PIN-R1B |
| Stale / late event policy | CONSERVED | M12, PIN-R2A/PIN-R2B, C7.1–C7.6b, S13, S15 |
| Same-task continuation contract | CONSERVED | S09, M5, C7.6 |
| Recovery projection and counters | CONSERVED | S12, telemetry projection tests |
| Invariant library | CONSERVED | untouched file; `assertInvariants` runs inside every replay |
| Shadow observation surface (`event`, `model`, `projections`, `violations`) | CONSERVED | 14 shadow-adapter tests + new M9 shape witness |
| Shadow non-authority | CONSERVED | M8 import-graph witness, unchanged |
| Selectors / projections | CONSERVED | `selectors.ts` lost only `shadowOnlyEffect`; every projection is untouched |
| Determinism | CONSERVED | S15 replay equality, M10 |

## What was deliberately not touched

- No tool execution, host command authorization, session auto-approval, model
  invocation, task persistence, background job notification/settlement, completion
  decision, terminal publication or ledger transition authority was modified.
- No public API field, wire protocol field, persistent trace schema, environment
  variable, dogfood feature registration or user-facing setting was added or changed.
- No new interpreter, dispatcher, registry, queue, scheduler, feature flag or
  compatibility layer was introduced.
- E8, TurnStateTracker migration, TANC, APPVERIF naming, feature profiles and the
  historical presentation generators were left alone.
- HRE-02 / HRE-02-C1 evidence was not edited.

## Public / persistent contract delta

`TaskState.*` namespace members were removed under that namespace's own documented
`@internal` / `PROVISIONAL / INTERNAL-USE-ONLY` contract (`sdk/packages/agents/src/index.ts:105-129`).
No wire, persistence or configuration contract was altered. Pre-1.0 package, no
deprecation cycle required by the namespace's stated contract.

## Honest limitations

- Effect *execution* was never observable, so the "removal conserves execution
  behaviour" claim is structural rather than behavioural: there was no execution to
  observe. Classified as structural + executable-through-absence, not as a measured
  behavioural delta.
- The 10 failing `agent-runtime.*` suites in the agents package are pre-existing and
  unrelated (no reference to the changed module); they are NOT claimed as green.
- No live dogfood launch, no VSIX, no runtime performance measurement.
