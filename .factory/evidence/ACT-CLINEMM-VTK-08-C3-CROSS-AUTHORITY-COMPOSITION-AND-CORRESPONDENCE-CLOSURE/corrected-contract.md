# VTK-08-C3 — Corrected bounded cross-authority contract (frozen once, on W2 evidence)

ACT_ID=ACT-CLINEMM-VTK-08-C3-CROSS-AUTHORITY-COMPOSITION-AND-CORRESPONDENCE-CLOSURE
Entry subject: HEAD abdea57bef8b8e1bd8f3975eacd68e936ad3d2b7, tree ebbaf457000f5e488510e04251818c478af96702
C1/C2 models and evidence preserved immutable. C3 model:
`tools/formal-verification/verification/vtk08c3.cross-authority-composition.dfy`.

## 1. Distinct snapshots (not one conflated state)

The C2 `Admission(s) = Decide(s) AND UpstreamAuthorized(s)` conflated two
different observation times. C3 separates them:

- `Upstream` (s_u): the TWL completion-gate facts at release — mandatory set M,
  per-obligation Qualification Q, terminal-ledger observation guard
  (obsRequired/obsSettled/obsCount/obsUnavailable), and `terminalFrozen`.
- `Downstream` (s_d): the deferred-barrier decision facts at commit — M/Q
  projection, observation ids/count/unavailable, the four
  `outstandingAutonomousWork` disjuncts (`Autonomous`), the four TS blockers
  (`B_TS`), Elm authority, candidate identity, the CFC10AR01 commit containment
  revalidation.
- `Handoff` (k_u, k_d): a correlated identity link (`IdentityCorrelated`).

## 2. Source-backed cross-time premise (the freeze)

The two snapshots are linked by the SOURCE-BACKED freeze invariant:
- `elm/task-work-ledger/src/Transition.elm:289` rejects transitions on a
  terminal ledger (`TerminalLedgerFrozen`); `session-host.ts:2412` states a
  terminal completed ledger refuses re-evaluation as `terminal_ledger_frozen`.
- A release commits the terminal disposition (`CommitRelease` sets
  `terminalFrozen`); a frozen ledger refuses re-registration
  (`RegisterMandatory`) and qualification change (`Qualify`) —
  `H02_frozen_refuses_registration`, `H02_frozen_refuses_qualification_change`.
- Therefore B_TWL is conserved from release to commit
  (`T08_freeze_conserves_B_TWL`). The observation domain is independent and
  re-read at commit (Downstream.obs*).

`ComposedCommit(s_u, s_d, h)` = UpstreamRelease(s_u) ∧ IdentityCorrelated(h) ∧
s_u.terminalFrozen ∧ s_d.terminalFrozen ∧ s_d.M = s_u.M ∧ s_d.Q = s_u.Q ∧
CommitSuccess(s_d).

## 3. Blocker domains conserved (C2 P0/P1 corrections)

- `B_TWL = M \ Q` (kernel required set minus current qualification).
- `B_TS` = {OwnerStillRunning, PerJobSuppress, UnrecoverableSettled,
  UnresolvedContainment}.
- `AutonomousOutstanding` = pendingPromptAuthorityUnknown ∨ pendingPromptsKnown>0
  ∨ activeNotifyCount>0 ∨ perJobOutstandingNotifyWork — ALL FOUR source
  disjuncts restored (C2 omitted them).
- `HeldObs_d` = obsCount>0 ∨ obsUnavailable ∨ (obsRequired \ obsSettled ≠ ∅) —
  count-only, list-only and unreadable each hold on their own.
- `C` = held candidate + valid candidate/continuation identity.

## 4. Bounded safety (T08)

`T08_cross_time_commit_safe`: a ComposedCommit implies
B_TWL_u={} ∧ B_TWL_d={} ∧ B_TS={} ∧ B_OBS={} ∧ obsCount=0 ∧ ¬obsUnavailable ∧
¬AutonomousOutstanding ∧ C(s_d) ∧ Elm=Authorize ∧ ¬containmentAtCommit.

`T08_barrier_alone_does_not_exclude_mandatory` (honesty): the deferred barrier
does NOT read mandatory work; exclusion is UPSTREAM via release + correlation.

`T08_sufficiency`: an otherwise-eligible correlated snapshot is admissible.

## 5. Precedence (source order)

ownerStillRunning → heldObligation(observation) → outstandingAutonomousWork →
perJobSuppress → unrecoverableSettled → unresolvedContainment → ElmHold →
ElmFailure → containmentAtCommit → invalidCandidate → Admit.

## 6. Explicit limits

- Bounded to the DEFERRED completion path
  (`reevaluateDeferredCompletionBarrier`, `setTurnPhase("completed",...,
  "session-event-turn-complete-completed")`). The immediate `turn_complete`
  path (`handleSessionEvent` C10 capture ~:6250) is classified separately.
- No global commitment cardinality, no cross-owner/epoch isolation, no
  unrestricted liveness, no presentation exactly-once.
- The formal model is abstract; its load-bearing premises are discharged by the
  A05 composed witness and the source freeze invariant.
