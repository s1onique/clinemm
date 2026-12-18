# ACT-CLINEMM-VTK-08-C6 — frozen contract / source delta and B01-B04 binding

ACT_ID=ACT-CLINEMM-VTK-08-C6-ADVERSARIAL-CORRESPONDENCE-AND-CANONICAL-CLOSURE
PREDECESSOR=ACT-CLINEMM-VTK-08-C5-FORMAL-CONTRACT-AND-CANONICAL-QUALIFICATION-CLOSURE

## Entry custody (observed)

ENTRY_HEAD=ab8b80870d672f634e3941a54ed015d8207a99ac
ENTRY_TREE=3a56acf638bf8e46f9a250610644eea33ccd2804
BRANCH=main -> origin/main
WORKTREE=clean (git status --short empty)
IN_PROGRESS_GIT=none (no MERGE_HEAD/rebase; .git/AUTO_MERGE is a leftover file; two detached historical worktrees listed by `git worktree list` are NOT touched)
PROTECTED_STASH=stash@{0} 2419b000f533af247bce3457bbfa29118e96eb35 "SEP01-baseline-vscode" — present, untouched
TOOLCHAIN_MEASURED=dafny 4.11.0 (/run/current-system/sw/bin/dafny); bun at $HOME/.bun/bin/bun (not on the bare shell PATH — qualify.sh resolves it); node from the nix dev shell is NOT on the bare PATH

## Predecessor applicability

C5 manifest verified from the repository root: 9/9 OK (shasum -a 256 -c).
C5 model sha256=d620d6ab5bfc2f29e916d746e0976a895352b13dc740ae8102721c94e243e0c6 (unchanged).
Inherited witnesses at ENTRY_HEAD:
  vtk08c2  sha256=d62efee434cb54698218be1dc5cae50e48afcada7be84b12b06e016a14dc45ef
  vtk08c3  sha256=6772a6b60e48e795544be1fb690c5223759611d0985d6e38244281307861efd6
  vtk08c4  sha256=8cc3af88fdd4d97a79d5c3623339de7bba505f4e8e1d9622c329c4eaf4df81f1
Baseline formal recheck at entry: `dafny verify --warn-contradictory-assumptions --warn-redundant-assumptions tools/formal-verification/verification/vtk08c5.completion-admission-qualification.dfy` exit 0, "67 verified, 0 errors" (logs/g05-baseline-dafny.log).

## Mapped production source at ENTRY_HEAD (sha256, byte identity)

| File | sha256 | Role |
| --- | --- | --- |
| apps/vscode/src/sdk/cline-session-factory.ts | 6fbdca137d614c2c29b0fbc5ea3657dcdd121b1f062a51a3ef1772501de3e89d | installs `completionPolicy.completionGate` (1921-1929) |
| apps/vscode/src/sdk/task-work-ledger/session-host.ts | d70b291529a7b684c71bc145177b082ad4fb97b3bc48902c1742f7ced2f590ca | `taskWorkLedgerCompletionGate` 2869; hold 2618/2634; release 2745-2758; terminal observation hold 2676-2741 |
| apps/vscode/elm/task-work-ledger/src/Transition.elm | bf7685a6a3310973ef3e0bd2ab5b0a913df7f5ed2bb924bfc98b219ddfabd0e1 | `requireActive` 282-292; qualification transitions 189-277; completion authorization + freeze 2002-2087 |
| apps/vscode/src/sdk/sdk-session-event-coordinator.ts | 89a78d1b7f509b07e6eb01fa6e0a13962cc8093b7716ff7a8a5fbb8bc1651520 | deferred barrier 3161; guards 3440-3498; forbidden paths 3700-3987; permitted writer 4016 |
| apps/vscode/src/sdk/background-notify-coordinator.ts | 01bb4e617ec9d6c663f069d48b02958e332b4bd8289ed17c67678b3fa6e0ff1f | count reader 3791-3811; list reader 3830-3850; drain hook 4309-4316 |
| sdk/packages/agents/src/agent-runtime.ts | 42469c19ae468c5fdd10c6f6814106861082673906e15944bc7e31be4d158de5 | `getCompletionGateHold` 3780-3816; consult sites 4145, 7529 |
| sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts | 9bb5a2bdf7a858852816f7f4e4e17a0d8b41a14759bf8c394a96866bf7459c0d | `translate` 186; `translateRunFinished` 477 |
| apps/vscode/src/sdk/SdkController.ts | e2d9342427f6f911baa25dc901ece7c7228e9de2173d36d7b9401e0a90c3373a | upstream provider 2592; downstream count/list wiring 3989/4003 |

## B01 — release -> freeze ordering (source-resolved)

- The FREEZE is produced by the SAME kernel transition that produces the authorization
  effect: `Transition.elm:2080-2086` runs
  `advance "evaluate_completion" { m | status = Terminal (DispositionCompleted "parent_completion_authorized") }`
  and returns `AuthorizeParentCompletion advanced.revision`. `advance` (298-310) bumps the
  monotonic revision and emits `PersistSnapshot`.
- Release is downstream of the COMMITTED outcome: `session-host.ts:2745` calls
  `binding.coordinator.evaluateCompletion()`; `2758` returns `undefined` (release) ONLY when
  `outcome.kind === "committed"` AND `outcome.effect.kind === "authorize_parent_completion"`.
  `not_persisted` / `refused` / `commit_failed` (2762-2790) all HOLD.
- Every later ledger mutation is refused by `requireActive` (`Transition.elm:282-292` ->
  `TerminalLedgerFrozen`, violation name `terminal_ledger_frozen` at 2105-2106), applied at
  18 transition entry points (191,237,315,929,1044,1129,1185,1247,1415,1514,1554,1617,1714,
  1839,1925,1968,2005).
- Therefore NO admissible intervening mandatory mutation exists between the authorization
  decision and the freeze: they are one transition. The C5 model's
  `PostRelease(s_u, ts) = Trace(Step(s_u, MarkTerminal), ts)` is a CONSERVATIVE
  over-approximation of this ordering (it permits a transition between the gate evaluation
  and `MarkTerminal`), so the proved exclusion carries to the real ordering.
- Executed real-seam confirmations already on record: C4 F01 (post-terminal mandatory
  registration refused with a nonterminal positive control), C4 F02 (record mutation and
  invalidation refused on a terminal ledger; external artifact change leaves the record
  unchanged), C4 F03 (frozen ledger and later commit bound to the same identity).
- C6 residual to execute: capture the ledger revision at release and after a genuine
  post-release mutation attempt, and assert the frozen mandatory domain equals the domain
  observed at release.

Observable: `outcome.effect.kind`; refusal kind `terminal_ledger_frozen`; ledger revision.

## B02 — handoff identity correlation (source-resolved)

- The real event carries NO taskId and NO epoch: `RuntimeEventAdapter.translate(event)`
  (runtime-event-adapter.ts:186, `translateRunFinished` 477) produces `AgentEvent`s and the
  production boundary delivers them as `{ type: "agent_event", payload: { sessionId, event } }`.
- The correlation production ACTUALLY accepts is: the enclosing SESSION ROUTING
  (`payload.sessionId` vs the active session: coordinator 3234-3235; mismatch branch 3273
  clears the marker and returns with zero phase writes) plus the coordinator-local deferred
  MARKER TRIPLE `(sessionId, taskId, epoch)` and the held candidate row
  (`heldCompletionAuthorityRowField`), PRESERVED on re-registration (3941-3950, 3977-3985).
- Sample time: deferred re-evaluation `reevaluateDeferredCompletionBarrier` (3161) and the
  commit boundary (3929-4016).
- Executed real-seam confirmations: C4 HJ03 (same authentic events, mismatched session
  envelope -> 0 commits); C4 F03 (frozen revision and completion identity correlation).
- C6 residual to execute: a production-accepted mismatch (wrong session routing / wrong owner
  for the observation registry) with the matched positive held fixed, asserting zero
  completed-phase writes for the target and unaffected other identities.

## B03 — commit authorization bound to the permitted writer (source-resolved)

- The C5 alias `CommitPermitted = Decide == Admit` maps at source to the conjunction:
  four conservation guards (owner liveness, observation guard, autonomous-work disjuncts,
  per-job originating suppression; 3440-3498, 3711-3716), no unrecoverable settled
  observation (3799-3820), no unresolved containment failure (3821-3878), the Elm FINAL gate
  `checkElmCompletionAuthority("session-event-turn-complete-completed")` (3929, hold branch
  re-registers the marker 3941-3951 and returns), and the FINAL containment revalidation at
  the commit boundary (3971-3987, also re-register + return).
- The PERMITTED writer is exactly one call: `setTurnPhase?.("completed", undefined,
  "session-event-turn-complete-completed")` at 4016, preceded by the incident record naming
  `phaseWriter`/`phase: "completed"` (4001-4015).
- Every path that returns before 4016 writes ZERO completed phases for the target.
- C6 residual to execute: observe the permitted writer with its writer id, and a
  forbidden-writer path (Elm hold / containment defect) with all other facts fixed.

## B04 — qualification validity and count/list sampling (source-resolved)

- RECORD vs CURRENT AUTHORITY: `record_qualification_evidence` (Transition.elm:189-209) sets
  BOTH `qualificationEvidence` (durable record) and `qualificationAuthority` (current
  authority). `invalidate_qualification_evidence` (235-277) CONSERVES the record and clears
  the authority. Both are guarded by `requireActive` (191/237), so a terminal ledger refuses
  them (executed: C4 F02).
- Real freshness policy is enforced at the gate: `runAuthorizedQualificationIfRequired`
  (session-host.ts:2939-) conditions on the CURRENT `qualificationAuthority` being applicable
  to the subject under evaluation, re-reads live bytes, revokes on loss (2965-2985).
  External artifact loss does not rewrite the frozen record (C4 F02).
- COUNT/LIST SAMPLING: `unconsumedTerminalCountForOwner` (3791-3811) and
  `unconsumedOwnedTerminalJobIdsForOwner` (3830-3850) are two SYNCHRONOUS readers of the SAME
  three in-memory maps (`notificationMarkers`, `heldTerminalResults`,
  `nonNotifyTerminalObservations`) under the same owner key; the consumer reads the count
  (3463-3464) then the ids (3496-3497) in ONE synchronous segment with NO `await` between
  them (verified: 3463-3500 contains no `await`), so no interleaving mutation is possible
  between the two reads in the JS event loop.
- The OR guard `heldObligation = count > 0 || ids.length > 0` (3498) is RETAINED, so a
  divergent pair cannot clear the barrier; the unavailable-read path holds
  (session-host.ts:2690-2705, `observationRead.kind === "unavailable"`).
- C6 residual to execute: more than one owned observation plus a FOREIGN owner (CP08/CP09),
  partial/repeated settlement, and a real stale/wrong qualification binding (CP04).
