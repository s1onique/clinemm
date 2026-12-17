# C5-C3-C2 — model, theorem and assumption map (W1, first meaningful commit)

Model: `tools/formal-verification/verification/vtk_toca.committed-handoff-settlement.dfy`
Model SHA-256: `6b390851b24a7e6a6d9090da3e0989c327039881674b40e8d3fd3320710ae983` (747 lines)
Toolchain: dafny 4.11.0 (PATH `/run/current-system/sw/bin/dafny`).

## Executed verifier receipts (raw)

- `raw/dafny-verify-full.log` — `dafny verify` => "73 verified, 0 errors", `DAFNY_VERIFY_EXIT=0`.
- `raw/dafny-audit.log` — `dafny audit` => "0 findings", `DAFNY_AUDIT_EXIT=0`.
- Forbidden-token scan (`assume`, `axiom`, `{:verify false}`, `{:axiom}`, `decreases *`, `extern`) => `FORBIDDEN_SCAN=CLEAN`.

## Modelled state machine

- `HookConfig(configured: Slot, hostForwards, builderForwards)` with `HostStage` (host
  AgentConfig literal) and `BuilderStage` (runtime config builder) stages;
  `DeliveredHook` is the identity that reaches the real commit authority.
- `State` fields: `hook, owner, pending (invocation→deferred set), owed (job→Obligation),
  settled, consumed, registrations, exhaustion, recoveryBudget, completionRequested,
  publications, phase`.
- `Authenticates`: same declared tool, `!isError`, `carriesFact`, same current owner,
  owned job with matching owner/tool.
- Events: `Register, Commit, Evict, OwnerChange, RequestCompletion, Publish,
  NoProgressCycle, Intervene` (successful AND rejected/no-op transitions).
- `MAX_DEFERRED = 12` (discovered production capacity), `RECOVERY_BUDGET = 2`.

## L01–L08 named theorems

| L | Theorem(s) | Property |
| --- | --- | --- |
| L01 | `L01_DeliveredIdentityConserved`, `L01_NoInventedHook`, `L01_ForwardingDropDeliversAbsent`, `L01_AbsentDeliveryBlocksDischarge`, `L01_DropStageBehavesAsDropout`, `L01_EligibleHandoffDischarges` | configured identity conserved through both forwarding stages; no hook invented; absent delivered capability blocks discharge; eligible handoff discharges valid owned evidence |
| L02 | `L02_EvictNeverDischarges`, `L02_EvictConservesObligation`, `L02_EvictSoleRouteRetainsObligation` | bounded eviction never creates a discharge and conserves the owed obligation (truthful unavailability of the deferred route) |
| L03 | `L03_ConsumptionIdempotent`, `L03_ForeignOwnerNotAuthenticated`, `L03_DischargedIdentityPreserved` | identity-preserving, idempotent consumption; stale/foreign cannot discharge |
| L04 | `L04_OwnerChangeFencesPredecessor`, `L04_StalePredecessorCannotDischarge`, `L04_StalePredecessorCommitDoesNotDischarge`, `L04_RequestIsNotProgress` | stale predecessor fenced; request is not progress |
| L05 | `L05_*ConservesExhaustion`, `L05_NoProgressNeverErasesExhaustion`, `L05_OnlyInterventionClearsExhaustion`, `L05_InterventionSupersedesExhaustion`, `L05_PublishDoesNotFalselyCompleteWhileExhaustedObligated` | exhaustion conserved until authorized intervention; no false success |
| L06 | `L06_NoProgressDecreasesBudget`, `L06_BudgetZeroBecomesExhausted`, `L06_RegistrationDoesNotReplenishBudget`, `L06_BoundedAutonomousNoProgress` (`decreases n`) | finite recovery budget; redundant registration does not replenish; bounded autonomous no-progress reaches truthful exhaustion |
| L07 | `L07_AtMostOnePublication`, `L07_NoInventionWithoutRequest`, `L07_BlockedByOutstandingObligation`, `L07_PublishIdempotent`, `L07_PublishRespectsRequestAndBarrier` | at most one logical completion; no invented request/publication; eligible publication reachable |
| L08 | `L08_ErrorNotAuthenticated`, `L08_MissingFactNotAuthenticated`, `L08_ToolMismatchNotAuthenticated`, `L08_NotOwedNotAuthenticated`, `L08_ForeignObligationOwnerNotAuthenticated`, `L08_UnrelatedObligationConserved` | invalid/foreign/stale evidence cannot discharge; unrelated obligations conserved |

Safety invariants over all admitted transitions: `Disjoint`, `PendingOwned`, with
preservation lemmas `DisjointPreservedByCommit`, `PendingOwnedPreservedRegister`,
`PendingOwnedPreservedCommit`. No scheduler-fairness premise is used for safety.

## Reachability witnesses (non-vacuous; concrete states)

- `Witness_PendingJ_ThenSettled` — pending-J settled by a delivered eligible handoff.
- `Witness_MissingDelivery_RetainsObligation` — builder stage off => J owed, unsettled.
- `Witness_RepeatedConsumption_SettlesOnce` — repeated consumption settles once.
- `Witness_EvictionRetainsObligation` — eviction retains J owed.
- `Witness_ExhaustedRecoveryReachable` — bounded no-progress reaches truthful exhaustion.
- `Witness_CompletionPublicationReachable` / `Witness_CompletionHeldByOutstandingObligation` — one publication when eligible; held while owed.

## Explicit assumptions / boundaries (honest classification)

- The model transitions a MODELLED state machine; it does not schedule the runtime nor
  guarantee callback delivery. Progress (L01 discharge, L06/L07 completion) is
  CONDITIONAL on an eligible handoff / completion request actually being delivered
  (ASSISTED_DELIVERY assumption). External waiting has no modelled timeout; no bounded
  completion from an uncooperative provider is claimed.
- Production correspondence (dynamic mapping of the model to real source seams), the
  canonical gate registration and the adversarial control roster were NOT executed in
  this increment — see `terminal-report.md` (D2, remaining rows).
