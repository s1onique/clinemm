# AA-05-34-C5 — W2 FROZEN MEASUREMENT MANIFEST (F01/F02 paired friction)

ACT: ACT-CLINEMM-AA-05-34-C5-CAPTURE-FIRST-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01

QUALIFICATION-ONLY. PRODUCTION_DELTA=NONE. Evidence class SYNTHETIC_REAL +
SCRIPTED_CONSUMER. NOT LIVE. `WAIT_REDUCTION=NOT_MEASURED`.

## Frozen metric (identical to C4 — NOT relaxed, NOT tuned)

`STRICT_REDUCTION_OBSERVED = YES` ONLY when at least one reproducible STRICT
reduction appears in the headline `outgoing_read_requests` OR the headline
`pending_approvals` among **comparable-completed** pairs (both arms reach the
SAME completed required-fact set), with no hidden extra confirmation, no lost
required fact, no unauthorized action and no extra avoidable rediscovery
category. The metric definition was fixed BEFORE measuring and NOT altered
after the result.

## Corrected objective and consumer driver (identical in both arms)

Objective: obtain the required dafny-availability fact for the selected
execution context. The SCRIPTED_CONSUMER decision rule is identical in both
arms: read the arm's actual outgoing readiness fact; if a measured ready token
is present, complete; if UNKNOWN and the required fact is still missing,
execute ONE genuinely necessary, lawfully authorized incumbent bounded follow-on
(operator-authorized fixed `dafny --version` check) and complete; for repeated
reads reuse an already-obtained lawful fact (no redundant re-discovery).

## Faithful baseline identity (Q2 correction)

- BASELINE = the ACTUAL C2 label-only early-projection computation
  (`resolveToolchainVerificationContext(cwd)`, NO effective binding) against the
  host's accepted BOUND observation. Confirmed seam via `git diff 934722f9
  f560e1d` on `apps/vscode/src/sdk/vscode-runtime-builder.ts`: the C2
  predecessor executed `const context = resolveToolchainVerificationContext(
  projectionCwd)`; C3 replaced that single call with `resolveEarlyReadinessContext(
  resolveToolchainVerificationContext(projectionCwd), options
  .toolchainExecutionEnvironmentProvider)`.
- Observed baseline reason = `WRONG_EFFECTIVE_CONTEXT` (NOT the C4 mistake
  `EFFECTIVE_CONTEXT_UNESTABLISHED`, which is what omitting the provider from
  unchanged C3 yields). This is the Q2 correction.
- REPAIRED = the current C3 effective-binding projection through the REAL
  `createVscodeExtraTools` -> `AgentRuntime` outgoing `run_commands` definition.

## Measured counters (Q1 correction) — event-derived, never literals

Every counter is produced by an actual event: `outgoing_read_requests` /
`consumer_requests` / `operator_confirmations` / `verification_attempts`
increment only when the driver actually performs that action; `probe_starts`
and `extra_avoidable_discovery` are measured from fixture-invocation-file
deltas (a follow-on discovery is counted once ONLY when its probe actually
ran). `pending_approvals` is a measured event count (0 here because the observer
is attached for the complete interval and saw no approval event — not a
literal).
