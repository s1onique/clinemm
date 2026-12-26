# ACT-CLINEMM-ESPC-03-C1-C2 — W/P/R/G/M CROSSWALK (bounded partial, D2)

Subject: ENTRY 7f638179982ba821b630f559b1e80013bf48497c / tree 39699d8fc1f301288ffd2f5ee5d57e2e1469a739
Committed repair: fea34931fdb577ea5f49efef3fc35e83a0fd9107 / tree efb915217c9da0a203626f974eb3d8d61ae3bbd4

## Findings

| ID | Severity | Disposition | Evidence |
|---|---|---|---|
| F01 | P0 | CLOSED (RED→GREEN + ablation) | See w1-green.log; agent-runtime.execution-stagnation-actionability.espc03c1c2.test.ts |
| F02 | P0 | CLOSED (receivers repaired + RED→GREEN + ablation) | See w1-green.log; execution-stagnation-reconnaissance-cause-conservation.espc03c1c2.test.ts |
| F03 | P1 (conditional) | NOT PROBED — residual | shell completeness not exercised this session |
| F04 | P1 | CLOSED (Q07 reconciled GREEN) | ESR01 suite 12/12 |
| F05 | P2 | NOT DONE — residual (documentation only) | — |
| F06 | P0 for D1 | PARTIAL | Dafny verify/audit clean; M1–M7 mutants + P01–P07 correspondence + CQ renewal NOT executed |

## F01 — carved mechanism

- Defect: `hasActionableAuthorizedIntervention()` branch (4) delegated to
  `isAuthorizedInterventionReachable()`. Under the migrated finite task-global
  composition the episode allowance can be unspent (episode 0 < 2), so the
  conservative R1 hypothetical-future arm (streak < threshold) returned TRUE and
  was advertised as actionable R2 — while the admission consumer explicitly
  declines R2 for the reconnaissance reason, so no intervention could execute.
- RED on ENTRY: real `AgentRuntime` (4 warm-up cycles → run=4, episode=0, streak=0;
  then 150 entitled novel `read_files` advances + over-bound novel reads, streak
  stays 0) → `run.terminations === []` (expected `[execution_stagnation_reconnaissance_continuation_exhausted]`).
- GREEN: branch (4) derives actionability from the same admission decision
  (`decideExecutionStagnation` must return `allowance_exhausted` with reason ≠
  reconnaissance) plus a new `isBoundedObjectiveRecoveryActionableNow()` that
  mirrors the real R2 activation prerequisites. Witness: terminations =
  [recon reason], status aborted, dispatched = 32+150+5, no bounded_objective
  records, terminalObservation.authorizedInterventionActionable=false.
- Ablation: restore predecessor delegation → RED (terminations []); restore fix → GREEN.

## F02 — carved receivers (6 files, additive only)

- sdk/packages/shared/src/runtime/model-behavior-trace.ts — `ModelBehaviorTraceStopReason` union gained the token.
- apps/vscode/src/sdk/incident-evidence-mbt-facts.ts — closed `stopReason`, `stagnationStopReason`, `MBT_DECISION_HISTORY_EVALUATION_REASONS` (`reconnaissance_continuation_exhausted`), `MBT_DECISION_HISTORY_STOP_REASONS`.
- apps/vscode/src/sdk/terminal-occurrence-attribution.ts — `RUNTIME_STOP_REASON_CLASSES` gained the token.
- apps/vscode/src/shared/pause-reason.ts — applied-terminal-outcome classification accepts the recon reason; `pauseReasonPresentation` renders distinct truthful label/detail (no "consecutive unproductive rounds" causal claim; measured counters kept factual).
- Witness 7/7 GREEN; ablation (drop stopReason token) → RED; restored → GREEN.

## F04 — Q07

Reconciled to actual ESPC contract: 150 entitled advances + 5 over-bound = 155
preserved; streak stays 0 (no fabricated increment); 0 recovery charges;
terminations = [recon reason]; dispatched = 155; terminalObservation
unproductiveRounds=0, exhaustedContinuationRounds=5, actionable=false.

## W3 Dafny (dafny 4.11.0, per-file)

- verify parent 43/0, f02 55/0, f08 42/0.
- audit per-file: 0 findings each.
- NOT DONE: amended formal lemmas for F01/F02 (models unchanged), M1–M7 semantic
  mutants, P01–P07 independent executable correspondence with adverse controls.

## W4

- NOT DONE: affected canonical CQ renewal (subject not re-qualified), exact-head
  gates (repository-hygiene, extension-typecheck) not re-run to fresh receipts,
  ledger settlement partial.
