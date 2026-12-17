# C5-C3-C3 — W1 F01–F05 baseline discrimination and corrected model

Subject model (refined V2):
`tools/formal-verification/verification/vtk_toca.committed-handoff-settlement.dfy`
sha256 `36a1f97b3dcf75e57ba2a47492124fdc2902e8f145571f647db4c26ba03ad147` (1365 lines).

Frozen C2 baseline (preserved, not the successor target):
sha256 `6b390851b24a7e6a6d9090da3e0989c327039881674b40e8d3fd3320710ae983`.
Evidence copy at `baseline/vtk_toca.committed-handoff-settlement.c2-frozen.dfy`.

## Baseline discriminators (executed against the UNMODIFIED C2 model)

`baseline/baseline_f01_f02_discriminators.dfy` includes the frozen C2 model and
VERIFIES (dafny verify: 6 verified, 0 errors, exit 0) — each lemma proves the
undesirable REACHABLE result the review registered:

- F01 `BaselineF01_SuccessorStranded`: after `OwnerChangeStep` to a successor
  whose `Owner` differs only by `run`, `owed[7].owner == o0 != s.owner == o1`,
  `RegisterStep` for the successor is rejected, and (second lemma)
  `DischargedIn == {}` even if a successor pending deferred existed. J is
  stranded under exact owner equality — the defect derived from C2 definitions.
- F02 `BaselineF02_ForeignBlocksLocalCompletion`: with foreign K(8) owed, local
  J(7) settled by a valid commit, `PublishStep` returns `publications == 0`
  because `|s.owed| > 0` (global). Foreign K blocks local completion.

## Corrected model (refined V2) — required refinements implemented

- F01 stable obligation identity `Owner(session, task, epoch)` separated from a
  `run` authority field. Successor `RunChangeStep` (monotonic) conserves pending
  and owed; `CommitStep` requires `h.run == s.run`. Stale predecessor rejected
  (`L04_StalePredecessorCommitDoesNotDischarge`), successor settles (R01).
- F02 `Blocking(s)` = owner-scoped projection (only obligations owned by the
  current stable owner). Foreign K conserved while local owner completes
  (`L07_ForeignObligationDoesNotBlock`, R02).
- F03 `Handoff` carries per-job payload (`job`, `terminal`, `owner`, `run`);
  `Authenticates` requires `d.job == h.job`. Wrong J payload cannot discharge K
  (`L08_WrongJobPayloadNotAuthenticated`, R03).
- F04 `pending: seq<Invocation>` with `MAX_DEFERRED_INVOCATIONS = 12`; new
  invocation at/above capacity evicts the oldest invocation; duplicate
  registration into an existing invocation accumulates without eviction.
  Eviction never discharges (`L02_EvictNeverDischarges`, R04).
- F05 phases `PhaseRunning/Held/Resumable/Error/Exhausted/Completed`;
  `DispatchAdmitted` guard; `NoProgressStep` spends finite `RECOVERY_BUDGET=2`;
  only authorized `InterveneStep` (auth == run) clears exhaustion; `NewEpisode`
  resets completion identity (R05/R06/R07).

## Proof receipt (refined V2)

- `raw/dafny-verify-refined.log`: dafny verify — 123 verified, 0 errors, exit 0.
- `raw/dafny-audit-refined.log`: dafny audit — 0 findings, exit 0.
- No proof-escape tokens (`assume`, `{:axiom}`, `{:verify false}`, `decreases *`,
  `extern`) present in the model.
- Formal toolchain: dafny 4.11.0 at /run/current-system/sw/bin/dafny.

## Honest boundary

This is a MODELLED state machine. Progress is CONDITIONAL on eligible delivery.
External assumptions (provider cooperation, event delivery, scheduling,
persistence) are not enforced by the model. Production correspondence is W2/W3.
