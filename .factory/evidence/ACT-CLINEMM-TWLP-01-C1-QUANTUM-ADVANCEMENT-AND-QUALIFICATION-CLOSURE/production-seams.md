# ACT-CLINEMM-TWLP-01-C1 — production seams (W0/W1/W2)

All file references are relative to the repository root. Nothing in the production path is re-implemented in tests.

## Accepted parent repair (conserved)

`apps/vscode/src/sdk/task-work-ledger/progress-projection.ts` `deriveTwlProgress`:
- Rule 6 (`SCOPE CONSERVATION`) checks AGGREGATE feasibility, not exact set membership:
  with `D = settled + withdrawn`, `O = outstanding`, `N = total`, readable counts must satisfy
  `D <= N`, `O <= N`, `D + O >= N`. The buckets may overlap.
- The Elm kernel remains the authority for per-item identity, applicability and disposition.

## Real round-charge seam (W1 / C1-Q01)

- Coordinator: `binding.coordinator.recordRound(itemId, roundId)` ->
  `TaskWorkLedgerCoordinator.run({ tag: "record_round", itemId, roundId })` (coordinator.ts:1515).
- Kernel: `apps/vscode/elm/task-work-ledger/src/Transition.elm` `recordRound` (:1413):
  `requireActive`, `requireRevision`; item must exist; `isDisposed item.state` refused
  (`Verified`/`Attested`/`Withdrawn` are disposed); `activeItemId === itemId`;
  non-empty unique `roundId`; else `roundsUsed = m.quantum.roundsUsed + 1`.
  Non-wrapping when `roundsUsed < roundLimit` (here limit 8). Reaching the limit would
  expire the quantum and emit `YieldToParent "quantum_expired"` (avoided by design).

## Applicability withdrawal (W1)

- Host reachable transition: `coordinator.invalidateItemQualificationEvidence(itemId, reason)` ->
  Elm `Transition.invalidateQualificationEvidence` (:236): preserves item `state` and historical receipts,
  sets `qualificationApplicability = NotApplicable reason`, clears `qualificationAuthority`.
- `Domain.effectivelyOutstanding` (:1123): `isOutstanding item || not (applicabilityApplies item)`.
  A settled (`Verified`) item with withdrawn applicability is counted in BOTH the settled bucket and the
  effectively-outstanding scope — the legitimate overlap the parent repair now tolerates.
- Ownership setup for the charge: after `verifyItem(child)` the child is `Verified` (disposed, not chargeable).
  `selectItem("work")` sets `activeItemId = work` and resets `quantum.roundsUsed = 0` (Transition.elm:1106-1112).
  `selectItem` never alters `child`'s `qualificationApplicability`; the child stays effectively outstanding
  before and after the charge.

## Published value under test

- `taskWorkLedgerProgressForSession(sessionId)` (session-host.ts) -> `deriveTwlProgress(...)`.
  This is the value `SdkController.getStateToPostToWebview()` publishes to the webview task header.

## W2 — singular diagnostic emission

- `deriveTwlProgress` rule 6: readable-count guard unchanged
  (`totalValue !== null && settledValue !== null && withdrawnValue !== null && outstandingValue !== null`);
  the three separate `anomalies.push("obligation_counts_do_not_conserve")` branches replaced by ONE combined
  predicate `dispositions > totalValue || outstandingValue > totalValue || dispositions + outstandingValue < totalValue`
  and ONE push. Returned anomalies remain deduped/sorted by the incumbent
  `[...new Set(anomalies)].sort().slice(0, TWL_PROGRESS_MAX_ANOMALIES)` (progress-projection.ts).
- The `new Set` dedupe predates the parent repair (`git show fd48288^:...progress-projection.ts`), so duplicate internal
  pushes are not observable at the returned projection output layer (see experiment-matrix.md Q03c nuance).
