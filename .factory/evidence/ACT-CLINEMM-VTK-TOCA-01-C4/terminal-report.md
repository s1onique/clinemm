# ACT-CLINEMM-VTK-TOCA-01-C4 — Terminal Report (PARTIAL, D2)

Date: 2026-12-17. Branch `main`. **Disposition: D2 (partial) — NOT full
qualification.** No D1 claim. Only the first required correspondence increment
(C01) is executed; the remaining mandatory roster, mutations, inherited
necessity and canonical adoption are outstanding.

## Identity

- ENTRY_HEAD: `985efeb0b28ba2ef7b17e9d6fe563038431f97db`
  (C3 evidence-only closure commit; tree `658e8a0858c56d4d79e0bb2e32f55e005b4fd8c4`).
  Reported C3 closure `e5b53a24…` / `36a6dac1…` is the historical C3 report
  identity; the actual working HEAD was the clean C3 closure descendant above.
  Last C3 code subject was `8dcdbfb0a`; tools/tests unchanged since then.
- SUBJECT (code) HEAD: `7cea00106839261c78679be646e0a77e09b5e745` (W1 C01
  witness commit). Follow-up commits: `b26ab2e12` (exclude C01 bridge from base
  typecheck; first gate receipts), `afd157f39` (SHA-256SUMS fix after a parallel
  hygiene-log rewrite), `5bc14ea76` (refresh hygiene log to 18785 tracked paths
  and SHA-256SUMS).
- FINAL HEAD (at `5bc14ea76`): tree `23a1c7e2835069f60a3acf3aec868809e275b834`.
  FINAL HEAD: the evidence-only closure commit on top of `5bc14ea76`.
- Working tree clean before and after; no push.
- Model SHA-256 conserved byte-for-byte:
  `fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f`.
  35-row formal harness (`vtk_toca.execution-harness.dfy`) not modified.
- Protected stashes preserved: `cb839fdfc7e47df720c924c98b9ec6a744b0226d`,
  `7e501263a5a52a1793458e4d273ab29f9622461d`.
- Predecessor evidence roots (ACT-CLINEMM-VTK-TOCA-01, -C1, -C2, -C3) untouched
  byte-for-byte.

## W1 — C01 stale-generation paired witness (EXECUTED, COMMITTED)

New bridge:
`apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c01.generation-fence.bridge.test.ts`

- Drives the real D08 `SdkSessionEventCoordinator` + real
  `PendingPromptsController` queue + real `TurnStateTracker` phase/writer +
  real `BackgroundNotifyCoordinator` (scripted transport, REAL_PRODUCTION_SEAM).
- Compiles the byte-conserved model once (`dafny build --target:js`) from a
  generated driver `include`ing the unchanged model; compares EXACT ordered
  authority rows. Row vocabulary: `step|gen=<n>|phase=<Phase>|writer=<token>`.
- Captures the ACTUAL `bcbSuccessorAdmissionGeneration` and the ACTUAL committed
  `TurnStateTracker` phase+writer (declared injective writer-token map and
  declared phase map) — not fixture constants.
- Declared abstract-event -> production-microstep mapping (in file header):
  `Admit(1)` <-> `pending_prompt_submitted` admission (generation +1, streaming);
  `PhaseWrite(gen,7,1,Stalled)` <-> stalled-verdict publication at captured
  generation `gen` for owner 1 (error phase, blocked-stalled writer);
  `PhaseWrite(gen,7,2,Stalled)` <-> same verdict with FOREIGN captured owner
  (identity guard refuses).

Executed rows (model == production, exact):

| step | gen | phase | writer |
| --- | --- | --- | --- |
| s0 | 0 | Idle | 0 |
| s1 | 1 | Streaming | 1 |
| s2 | 1 | Stalled | 7 |
| s3 | 2 | Streaming | 1 |
| s4 | 2 | Streaming | 1 |
| s5 | 2 | Streaming | 1 |

- s2 = positive CURRENT callback publishes once (`blockedOutcomeStalledNoProgress`
  == 1).
- s4 = same-owner STALE generation callback after successor FENCED (refusal
  logged), phase/writer/generation conserved.
- s5 = foreign-owner control refused (generation/phase/writer conserved).
- Evidence: `w1-c01-run1/c01.log` (EXIT=0; `Tests 1 passed (1)`;
  `TOCA_C4_C01_RESULT` model/prod identical).
- `apps/vscode/vitest.config.toca-correspondence.ts` include extended to add the
  C01 bridge (the C2 bridge remains).

## W2 — C03 canonical intervention identity + dedupe at publication boundary (EXECUTED, GREEN)

New bridge:
`apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c03.intervention-publication.bridge.test.ts`

- Drives the ACTUAL `SdkSessionEventCoordinator` publication choke point
  `applyBlockedCompletionContinuationOutcome` (stalled_no_progress), its real
  deferred-completion-barrier marker (`getCurrentDeferredCompletionBarrier`),
  the real production publication counter
  (`getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress`),
  the real `TurnStateTracker` phase/writer, the real `PendingPromptsController`
  admission path and the real `BackgroundNotifyCoordinator`
  (`recordNonNotifyTerminalObservation`, `recordTerminalReceiptFromLifecycle`,
  `consumeTerminalReceipt`) — scripted transport, REAL_PRODUCTION_SEAM.
- Compiles the byte-conserved model once from a generated driver; strict row
  parse rejects unknown/malformed/out-of-order model rows (never drops them).
- Row vocabulary: `step|gen=<n>|phase=<Phase>|writer=<tok>|publishes=<n>|reason=<n>`.
- `SCN_C03_INTERVENTION_PUBLICATION` (6 steps): one effective publication per
  canonical key (counter 1, marker reason stamped, `error` / blocked-stalled
  writer); duplicate same-key publication refused (dedupe); stale captured
  generation refused (generation fence); foreign-owner control refused
  (identity guard). Rows:
  `s0 gen0 Idle w0 p0 r0; s1 gen1 Streaming w1 p0 r0; s2..s5 gen1 Stalled w7 p1 r1`.
- `SCN_C03_NEW_EPISODE_ADMITS` (4 steps): after the REAL receipt consume
  (`consumeTerminalReceipt`) of one held obligation and the episode epoch
  advance (`minter.bumpEpoch()`), the NEW canonical key is admitted — counter 1,
  reason stamped, phase written. Rows:
  `s0 gen0 Idle w0 p0 r0; s1 gen1 Streaming w1 p0 r0; s2 same; s3 gen1 Stalled w7 p1 r1`.
- Both scenarios: model == production EXACT ordered rows.
- `apps/vscode/vitest.config.toca-correspondence.ts` include extended with the
  C03 bridge; `apps/vscode/tsconfig.json` excludes the C03 bridge from the base
  compile for the same deep-relative `sdk/packages/core` (TS6059) reason as C01.
- Evidence: `w1-c03-run1/c03.log` (EXIT=0; `Tests 2 passed (2)`).

## W3 — C09 actual Elm hold reasons (EXECUTED, GREEN; bounded scope)

New bridge:
`apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c09.elm-hold-reasons.bridge.test.ts`

- Drives the REAL compiled Elm authority kernel through the production CCARD
  stage vocabulary (`enqueueElmAuthorityRecord` + `flushElmAuthorityForSession`)
  and reads the ACTUAL decision through `getElmAuthorityCompletionDecision`.
  Row: `step|decision=<authorize|hold>|holds=<names>`.
- `SCN_C09_ELM_HOLD_REASONS` (6 steps): no-hold positive (authorize) →
  active_run → +unconsumed_terminal_observation,+running_background_job →
  +pending_prompt (simultaneous jobs/prompts) → active_run cleared by
  agent_turn_done → job consumed (pending_prompt remains). model == prod exact.
- `SCN_C09_NO_HOLD_POSITIVE` (5 steps): no-hold positive → active_run → job
  holds → run end → consume clears all holds → authorize again. model == prod
  exact.
- **Kernel-path P1 correction**: the C01/C03 harnesses resolved the Elm kernel
  to `apps/elm/...` (one `..` short), so `getElmAuthorityCompletionDecision`
  was returning a `KERNEL_LOAD_FAIL` failure decision silently. Fixed to the
  real path (3 `..`) in all three C4 bridges and added an
  `isElmAuthorityAvailable()` assertion; C01/C03 re-run GREEN with unchanged
  rows (`w1-c09-run1/c01-c03-after-elm-kernel-path-fix.log`).
- **Seam gap found (recorded, not repaired)**: the vendored Elm kernel's decoder
  has no `pending_prompt_removed` msg tag; the production adapter maps
  `pending_prompt_removed` to that tag → the authority kernel rejects it
  (`unknown msg tag: pending_prompt_removed`) and returns a decode failure.
  C09 therefore does not exercise prompt retirement; a prompt's pending hold is
  cleared only by a real continuation/run-close path, not yet covered here.
- C09 **partial**: the authorization-to-commit change and no-duplicate-effective
  completion requirement of C09 is NOT yet executed (model Authorize/Commit at
  the real coordinator commit seam remains outstanding).
- Evidence: `w1-c09-run1/c09.log` (EXIT=0; `Tests 2 passed (2)`).
- Gates on the working tree: check-types EXIT=0 (0 TS6059),
  repository-hygiene EXIT=0 (18787 tracked paths).

## W4 — C08/C02 recovery allowance 2/4 (EXECUTED, GREEN)

New bridge:
`apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c08.recovery-allowance.bridge.test.ts`

- Drives the REAL production execution-stagnation authority (`@cline/shared`:
  `foldExecutionRound`, `decideExecutionStagnation`,
  `applyExecutionStagnationDecision`) with the REAL production policy
  (`PRODUCTION_EXECUTION_STAGNATION_POLICY`: threshold 5, episode 2, total 4).
  Row: `step|episode=<n>|total=<n>` from the ACTUAL returned accounting
  (`instructionsInjected` / `runInstructionsInjected`).
- `SCN_C08_RECOVERY_ALLOWANCE` (12 steps), model == prod EXACT:
  `0/0, 0/0, 0/0, 1/1, 2/2, 2/2, 2/2, 0/2, 1/3, 2/4, 0/4, 0/4`.
  - s3/s4 = inject charges episode then 2/2 (episode bound).
  - s5 = episode allowance exhausted → `allowance_exhausted`, unchanged (2/2).
  - s6 = stale/unchanged/presentation-only rounds do NOT renew (still 2/2,
    decision `allowance_exhausted`).
  - s7 = GENUINE progress (edited round) resolves the episode (episode → 0)
    while CONSERVING the run ceiling (total stays 2).
  - s9 = total reaches 4; s10 genuine progress → 0/4; s11 the ABSOLUTE ceiling
    blocks injection → `allowance_exhausted` (0/4).
- Declared mapping of model events to production microsteps is in the file
  header (Admit = active run context; StagnationDetected = streak reaches the
  production threshold; RecoveryInstruction = decide+apply when inject;
  Observe = genuine productive round resolving the episode).
- Evidence: `w1-c08-run1/c08.log` (EXIT=0; `Tests 1 passed (1)`).

## W5 — C07 containment reconciliation (EXECUTED, GREEN)

New bridge:
`apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c07.containment-reconciliation.bridge.test.ts`

- Drives the REAL containment authority of `BackgroundNotifyCoordinator`
  (`recordTerminalReceiptFromLifecycle` for `command_job_containment_failed`
  and `command_job_containment_reconciled` -> `resolveContainmentRequirement`,
  `terminalDispositionFor`, the real held predicate
  `unconsumedTerminalCountForOwner`, and `consumeTerminalReceipt`).
  Row: `step|pending=<0|1>|held=<n>|settlements=<n>`.
- `SCN_C07_CONTAINMENT_RECONCILIATION` (10 steps), model == prod EXACT:
  `0/0/0, 0/1/0, 1/1/0, 1/1/0, 1/1/0, 1/1/0, 1/1/0, 0/1/0, 0/0/1, 0/0/1`
  (`pending/held/settlements`).
  - s2: `command_job_containment_failed` retains the job-specific
    `containment_failed` disposition with the ORIGINAL owner + PGID 5.
  - s3: FOREIGN owner session -> `owner_mismatch` (non-mutating).
  - s4: evidence naming NO PGID -> `insufficient_evidence` (fail closed).
  - s5: different PGID -> `stale_evidence` (non-mutating).
  - s6: observation attempt answers the typed `observation_unavailable`
    ground; obligation stays HELD (debt conserved, no fabricated settlement).
  - s7: ORIGINAL owner + ORIGINAL PGID -> `resolved`; disposition retired;
    observation obligation NOT touched (held still 1).
  - s8: `gone` terminal fact (`command_job_terminal_committed`) backs the same
    obligation and `consumeTerminalReceipt` settles it: ONE settlement.
  - s9: repeated reconciliation -> `no_matching_requirement` (idempotent).
- Declared mapping of model events to production microsteps is in the file
  header (`RecordReceipt(10)` is realized by the retained containment
  disposition because production never issues a receipt for a
  `containment_failed` job; model evidence PGID 0 is production ABSENT pgid).
- Evidence: `w1-c07-run1/c07.log` (EXIT=0; `Tests 1 passed (1)`) and
  `w1-c07-run1/model-rows.txt` (10 raw model rows).

## W6 — C06 observation-capacity pressure / reservations (EXECUTED, GREEN)

New bridge:
`apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c06.observation-pressure.bridge.test.ts`

- Drives the REAL observation-capacity admission contract of
  `BackgroundNotifyCoordinator`: `tryReserveObservationCapacity`,
  `attachReservationToJob`, `recordNonNotifyTerminalObservation({permitId})`,
  `releaseReservation`, `consumeNonNotifyTerminalObservation` (settlement
  releasing the attached permit), `computeObservationUsed` and
  `diagnosticObservationCapacitySnapshot`. REAL threshold:
  `maxObservationCapacity: 2`.
  Row: `step|reservations=<n>|protected=<n>|used=<n>`.
- `SCN_C06_PRESSURE_RESERVATIONS` (9 steps), model == prod EXACT:
  `0/0/0, 1/1/1, 2/1/2, 2/1/2, 2/1/2, 1/1/1, 2/1/2, 1/0/1, 2/1/2`
  (`reservations/protected/used`).
  - s1: PROTECTED (attached obligation-backed) reservation admitted BELOW the
    threshold (1/2).
  - s2: ORDINARY (unattached) permit admitted to the threshold (2/2).
  - s3: above-threshold admission -> `at_capacity` (model state-identity: the
    model reservation store has no capacity bound — declared abstraction).
  - s4: pressure attempt at the threshold refused; the PROTECTED reservation
    and its held obligation survive (model `PressureEvict(10)` no-op).
  - s5: LEGITIMATE release of the ordinary permit -> `released`, capacity
    progress revision advances, credit freed.
  - s6: admission succeeds again below the threshold.
  - s7: LEGITIMATE release of the protected reservation via authoritative
    settlement (obligation settled, attached permit released).
  - s8: a new PROTECTED reservation is admitted.
- Declared observation gap: production has NO producer that evicts an ordinary
  (unattached) permit under pressure, so `PressureEvict` is exercised only on
  the protected reservation (where both sides are identity/no-op).
- Evidence: `w1-c06-run1/c06.log` (EXIT=0; `Tests 1 passed (1)`) and
  `w1-c06-run1/model-rows.txt`.

## W7 — C10 composed multi-obligation/generation/scope trace (EXECUTED, GREEN)

New bridge:
`apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c10.composed-trace.bridge.test.ts`

- ONE real `BackgroundNotifyCoordinator` with REAL `maxObservationCapacity: 3`,
  the real `MessageIdMinter` admission fence (advanced only at admissions, used
  as `gen`), the real `@cline/shared` execution-stagnation authority with the
  REAL `PRODUCTION_EXECUTION_STAGNATION_POLICY`, and the real
  `recordTerminalReceiptFromLifecycle` / `consumeTerminalReceipt` paths — two
  owner scopes A and B, three obligations (10, 11, 12).
  Row: `step|gen=<n>|owner=<n>|held=<n>|contain=<n>|res=<n>|rec=<n>|sett=<n>`.
- `SCN_C10_COMPOSED_TRACE` (15 steps), model == prod EXACT:
  `0/0/0/0/0/0/0, 1/1/0/0/0/0/0, 1/1/1/0/1/0/0, 1/1/2/0/2/0/0, 1/1/2/1/2/0/0,
  1/1/2/1/2/1/0, 1/1/2/1/2/1/0, 2/2/2/1/2/0/0, 2/2/3/1/3/0/0,
  2/2/3/0/3/0/0, 2/2/2/0/2/0/1, 2/2/2/0/2/0/1, 2/2/1/0/1/0/2,
  2/2/1/0/1/1/2, 2/2/0/0/0/0/3` (`gen/owner/held/contain/res/rec/sett`).
  - s1/s7: two admissions (generation 1→2, scope A→B), per-run stagnation
    accounting reset each admission.
  - s2/s3/s8: three protected reservations + owner-bound obligations; capacity
    reaches the real threshold 3/3.
  - s4: job 10 retains the containment disposition (owner A, PGID 5).
  - s5/s13: REAL stagnation authority charges one run-scoped instruction in
    each admitted run (rec 1, then reset by admission to 0, then 1).
  - s6: foreign + stale reconciliation rejected (no mutation), DUPLICATE
    terminal receipt is a no-op.
  - s9: above-threshold probe -> `at_capacity` (state-identity in the model);
    authoritative reconciliation (owner A, PGID 5) resolves job 10.
  - s10: job 10 settled by scope A -> settlement 1, obligation AND permit
    released (res 3→2).
  - s11: DUPLICATE settle (`not_present`) + FOREIGN-owner settle
    (`owner_mismatch`) — no settlement, no state change.
  - s12: reordered settle of job 11 by its own scope (settlement 2, res→1).
  - s14: final settlement of job 12 under scope B (settlement 3, res→0).
- Declared omission: the settlement-driven model `epoch` is not in this row
  (the single production fence is used as `gen`); the settlement epoch is
  witnessed in C01/C03/C07.
- Evidence: `w1-c10-run1/c10.log` (EXIT=0; `Tests 1 passed (1)`) and
  `w1-c10-run1/model-rows.txt`.

## W8 — C11 canonical ownership resolver (EXECUTED, GREEN)

New bridge:
`apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c11.canonical-ownership.bridge.test.ts`

- Drives the REAL canonical ownership resolution of
  `BackgroundNotifyCoordinator`: launch-time owner triple recorded with the
  held obligation (`recordNonNotifyTerminalObservation`), state-backed
  resolution in `recordTerminalReceipt` (caller fallback ignored when a held
  record exists), the real ownership lists
  `unconsumedOwnedTerminalJobIdsForOwner`, and `consumeTerminalReceipt`.
  Row: `step|own10=<n>|own11=<n>|held=<n>|sett=<n>`.
- `SCN_C11_CANONICAL_OWNERSHIP` (9 steps), model == prod EXACT:
  `0/0/0/0, 0/0/0/0, 1/0/1/0, 1/2/2/0, 1/2/2/0, 1/2/2/0, 0/2/1/1,
  0/2/1/1, 0/0/0/2` (`own10/own11/held/sett`).
  - s2: job 10 registered under scope A -> canonical owner 1.
  - s3: scope B registers job 11 while job 10 stays owned by A.
  - s4: `command_job_terminal_committed` with a DELIBERATELY FOREIGN fallback
    triple -> the state-backed resolver keeps owner A (fallback ignored).
  - s5: NEGATIVE — foreign owner consume -> `owner_mismatch`.
  - s6: POSITIVE — canonical owner A settles job 10 (`resolved`).
  - s7: a job with no held obligation -> `no_obligation` (the resolver never
    invents an owner; state-identity).
  - s8: canonical owner B settles job 11 (`resolved`).
- Trust assumptions recorded in the file header: the held-obligation record is
  the authority, the caller fallback triple is untrusted, the owner identity
  is a launch-time capture, and no owner is invented for an unknown job.
- Evidence: `w1-c11-run1/c11.log` (EXIT=0; `Tests 1 passed (1)`) and
  `w1-c11-run1/model-rows.txt`.

## W9 — C12 no autonomous evidence restoration producer (EXECUTED, GREEN)

New bridge:
`apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c12.no-autonomous-restoration.bridge.test.ts`

- Drives the REAL observation/evidence paths of `BackgroundNotifyCoordinator`:
  unbacked obligation (`recordNonNotifyTerminalObservation`),
  `consumeTerminalReceipt` (truthful `not_present` when no terminal fact
  exists), the REAL correlated producer
  `recordTerminalReceiptFromLifecycle` (`command_job_terminal_committed`), and
  the real diagnostics (`diagnosticTerminalReceiptCount`,
  `diagnosticCapacityDroppedReceiptCount`,
  `diagnosticTerminalDispositionCount`,
  `observationCapacityProgressRevision`).
  Row: `step|held=<n>|receipts=<n>|secondary=<n>|disp=<n>|sett=<n>`.
- `SCN_C12_NO_AUTONOMOUS_RESTORATION` (9 steps), model == prod EXACT:
  `0/0/0/0/0, 0/0/0/0/0, 1/0/0/0/0, 1/0/0/0/0, 1/0/0/0/0, 2/1/0/0/0,
  1/0/0/0/1, 1/1/0/0/1, 0/0/0/0/2` (`held/receipts/secondary/disp/sett`).
  - s2: job 10 registered with NO terminal fact (no backing).
  - s3/s4: repeated observation attempts answer truthful `not_present`, fabricate
    NO receipt, do NOT settle, and do NOT advance the capacity progress revision.
  - s5/s6: job 11 backed by the REAL correlated producer settles once.
  - s7/s8: the same real producer backs job 10, which then settles.
- Evidence: `w1-c12-run1/c12.log` (EXIT=0; `Tests 1 passed (1)`) and
  `w1-c12-run1/model-rows.txt`.

## W10 — C09 remainder: authorization-to-commit change and no duplicate effective completion (EXECUTED, GREEN)

New bridge:
`apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c09.commit-authorization.bridge.test.ts`

- Drives the REAL D08 `SdkSessionEventCoordinator.handleSessionEvent`
  turn-complete commit seam (the `agent_event` `done` handling →
  `checkElmCompletionAuthority("session-event-turn-complete-completed")` →
  `setTurnPhase("completed", …, "session-event-turn-complete-completed")`
  + `promoteCompletionAuthorityMarker`) together with the REAL Elm completion
  authority (`getElmAuthorityCompletionDecision` driven by the real kernel via
  `enqueueElmAuthorityRecord`/`flushElmAuthorityForSession`), the real
  `TurnStateTracker` / `MessageTranslatorState` / phase-write sink.
  Row: `step|holds=<n>|auth=<0|1>|commits=<n>`.
- `SCN_C09_COMMIT_AUTHORIZATION` (14 steps), model == prod EXACT:
  `0/1/0, 1/0/0, 0/1/0, 0/1/0, 2/0/0, 2/0/0, 0/1/0, 0/1/1, 0/1/1, 1/0/1,
  0/1/1, 0/1/1, 0/1/2, 0/1/2` (`holds/auth/commits`).
  - s0: `task_started` only → real Elm decision `authorize`, no commit.
  - s1: `run_turn_started` → real Elm hold `active_run` (holds=1), not authorized.
  - s2: `agent_turn_done` → holds cleared → authorized.
  - s3: Authorize(1) — the real Elm decision is `authorize`.
  - s4: `terminal_committed` → holds = `unconsumed_terminal_observation` +
    `running_background_job` (2).
  - s5: commit attempt WHILE HELD → **refused** (Elm decision hold; NO completed
    phase write at all).
  - s6: `notify_consume_enter` → holds cleared, authorized.
  - s7: commit attempt → **one effective completion** (writer
    `session-event-turn-complete-completed`).
  - s8: replay of the same-scope `done` → the sink re-writes `completed`
    (idempotent second write) but produces **no second effective completion**.
  - s9/s10: SECOND OWNER SCOPE (a second real D08 harness with a fresh phase
    state; model scope = (owner, gen), production owner = session) enters via
    `task_started` + `run_turn_started` → `active_run` hold; then
    `agent_turn_done` clears it.
  - s11: authorize. s12: commit → effective completions observed = 2.
  - s13: replay → still 2 effective completions.
- Declared abstraction gap (in the bridge header): the model Commit is
  once-per-scope (`completedScopes`); the production phase-write sink is not
  keyed by scope, so a same-scope replay re-writes `completed` (state-idempotent).
  "No duplicate EFFECTIVE completion" is therefore measured at the production
  effective transition (non-`completed` → `completed`), an identity with the
  model `commits` counter; the redundant write is recorded in the evidence
  `completedWriters` field.
- Evidence: `w1-c09commit-run1/c09commit.log` (EXIT=0; `Tests 1 passed (1)`),
  `w1-c09commit-run1/model-rows.txt`, `w1-c09commit-run1/result.json`.
- Also wired into `apps/vscode/vitest.config.toca-correspondence.ts` (include)
  and excluded from the base compile in `apps/vscode/tsconfig.json` for the same
  deep-`PendingPromptsController` import reason as the C01/C03 bridges.

## W11 — C04 receipt-boundary extension: stale receipt + evidence/target mismatch mapping (EXECUTED, GREEN)

Extends the C3 corrected paired bridge
`apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c2.bridge.test.ts` (and
the correspondence gate roster in
`tools/formal-verification/verification/vtk_toca.correspondence.ts`) with two
NEW scenarios; the existing six scenarios are conserved byte-for-byte.

- `SCN_RECEIPT_STALE_RECEIPT` (5 steps): two held obligations (10, 11); a
  receipt retained for job 10 is a STALE receipt for target job 11 →
  `consumeTerminalReceipt({jobId: JOB2_ID})` answers `not_present` (no
  settlement, no mutation); the target's own receipt still settles job 10 once
  and the unrelated debt 11 is conserved.
  Rows: `s0 held=… ; s1 10,11 ; s2 10,11 receipts=1 ; s3 10,11 receipts=1 ;
  s4 held=11 settlements=1` — model == production EXACT.
- `SCN_RECEIPT_EVIDENCE_MISMATCH` (5 steps): EVIDENCE/TARGET MISMATCH mapping
  (the C3 P1 correction). Evidence held for job 11 is NOT transferable to
  target job 10 — production `consumeTerminalReceipt` is keyed strictly by the
  TARGET `jobId`, so a target-10 query answers `not_present` (the prediction
  is structurally unrepresentable at this seam and the production structural
  exclusion is demonstrated); the model `Observe(1,10,11)` is the exact
  mismatched-evidence no-op. Job 11 then settles on its own receipt once.
  Rows: `s0 held=… ; s1 10,11 ; s2 10,11 receipts=1 ; s3 10,11 receipts=1 ;
  s4 held=10 settlements=1` — model == production EXACT.
- The C3 `SCN_RECEIPT_WRONG_EVIDENCE` (wrong-target negative, `Observe(1,10,11)`
  vs a consume query on a different job) is PRESERVED unchanged.
- Correspondence gate extended to the exact roster of 8 scenarios / 35 steps
  (`SCENARIO_COUNT=8`, `STEP_COUNT=35`, `TESTS_PASSED=4`, `GATE_CONTROLS_DETECTED=8/8`,
  `VITEST_EXIT=0`, `VTK_TOCA_CORRESPONDENCE=PASS`).
- Evidence: `w1-c04ext-run1/c2bridge.log` (EXIT=0; `Tests 4 passed (4)`),
  `w1-c04ext-run1/model-rows.txt`, `w1-c04ext-gate1/correspondence-receipt.txt`,
  `w1-c04ext-gate1/correspondence.log`.

## W12 — fresh formal verification + fresh M01–M13 mutation campaign (EXECUTED, GREEN)

- Fresh `vtk_toca.formal-verify.ts` (evidence `w12-fv-run1/`): PASS —
  `VERIFIED=130`, `ERRORS=0`, `TIMEOUTS=0`, `AUDIT_FINDINGS=0`,
  `NO_BYPASS_STATIC_SCAN=CLEAN`, `EXECUTED_ROWS=35`,
  `HARNESS_EXPECTED_EQUALITY=EXACT`, `DAFNY_VERSION=4.11.0`, model sha
  `fab72cc5…` conserved, invocation nonce
  `72d902122468f586f023e903413605d9`.
- Fresh `vtk_toca.mutants.ts` (evidence `w12-mutants-run1/`): PASS —
  `MODEL_MUTANTS_KILLED=10/10` (each M01–M10 exit=4 semantic proof_failed
  inside the expected lemma with the expected scenario row discriminated),
  `M11_PROJECTION_COMPARATOR=DETECTED`, `M12_NON_VACUITY=DETECTED`,
  `M13_STALE_MISMATCHED_RECEIPT=REJECTED`, `BASELINE_ROWS=35`,
  `BASELINE_DISTINCT_SEMANTIC=30`.

## W13 — Canonical TOCA registration in kernels.ts + vtk-qualify.ts dispatch (EXECUTED)

- `tools/formal-verification/gate/kernels.ts`: adds `VTK_TOCA_TARGET` (target id
  `vtk-toca-terminal-authority`) exactly once, plus `TocaTargetSpec`,
  `TocaExternalGateSpec`, `VTK_TOCA_SCENARIO_IDS` (8-scenario roster) and the
  frozen model sha `fab72cc5…`, harness sha `0619be4c…`, `expectedVerified=130`,
  `expectedRows=35`, 13 mutation ids, and three external gates with EXACT
  `KEY=VALUE` marker rosters (formal-verify / mutation-campaign / correspondence)
  and `forbiddenKeys: ["FAILURE"]`.
- `tools/formal-verification/gate/vtk-qualify.ts`: imports the registered target
  and dispatches `--target vtk-toca-terminal-authority` to `tocaMain()` (fresh
  `dafny verify` at the pinned 120s budget, `dafny audit`, no-bypass static scan,
  mutation-roster check, then FRESH execution of the three external gates into
  the invocation-owned run dir with `TOCA_EVIDENCE_OUT`, strict receipt
  validation, and before/after bound-identity snapshot). Unscoped default run
  includes `toca_target` exactly once (`tocaScopeSelection`); a scoped kernel
  selection keeps incumbent semantics and does not claim it. RID and the other
  targets are unchanged.
- `tools/formal-verification/gate/vtk-qualify.test.ts`: adds the TOCA regression
  block (positive exact receipts, PASS_EXTRA spoof, wrong model sha, FAILURE
  key, wrong gate path, partial mutation kill count, missing/reordered scenario
  roster, duplicate/malformed receipt lines; executeTocaExternalGate nonzero
  exit / signal / spawn failure / missing receipt; tocaScopeSelection). Gate
  suite result: `41 pass / 0 fail` (140 expect calls).
- Gates on the W13 working tree: `check-types` EXIT=0;
  `verify:repository-hygiene` PASS 18819 tracked paths, EXIT=0.

## W14 — Scoped canonical TOCA target gate execution (EXECUTED, PASS)

- First attempt (`w14-canonical-toca-target-gate1/`): FAILED at the
  `TOCA_MUTATION_ROSTER` check because M11–M13 are comparator/roster/admission
  sections (`M11_…`, `M12_…`, `M13_…` markers) rather than `id: "Mxx"`
  `MODEL_MUTANTS` entries. Fixed the roster probe to accept either form
  (bounded fix; kept the failed attempt as honest evidence).
- Second attempt (`w14-canonical-toca-target-gate2/`): PASS —
  `VTK_CANONICAL_QUALIFICATION=PASS`, `VTK_TOCA_TARGET=REGISTERED`,
  `VTK_TOCA_TARGET_ID=vtk-toca-terminal-authority`, `TOCA_MODE=qualify`,
  `TOCA_VERIFIED=130` (fresh `dafny verify` at the pinned 120s budget),
  `TOCA_AUDIT_FINDINGS=0`, `TOCA_NO_BYPASS_STATIC_SCAN=CLEAN`,
  `TOCA_MUTATION_IDS=13`, `TOCA_STEP_COUNT=35`, 8-scenario roster as registered,
  a `TOCA_BIND` line for every bound input (model, harness, comparator,
  evidence-out, all three gates, bridge, bridge config, vtk-qualify.ts,
  kernels.ts), and three FRESH external gates executed into the
  invocation-owned run dir: `formal-verify` exit 0 (receipt sha `39a38b21…`,
  26276ms), `mutation-campaign` exit 0 (receipt sha `d365f8a4…`, 432092ms),
  `correspondence` exit 0 (receipt sha `b5626157…`, 10478ms).

## Mandatory gates on committed subject `5bc14ea76`

| Gate | Command | Result |
| --- | --- | --- |
| Q12 repository hygiene | `bun run verify:repository-hygiene` | exit 0 — PASS 18792 tracked paths, 0 ephemeral root fixtures (W5 subject) |
| Q11 extension typecheck | `cd apps/vscode && bun run check-types` | exit 0 on the W5 subject (0 `error TS`, see correction below) |

Correction: on the `7cea001` code commit, `check-types` actually returned exit 2
with `TS6059` errors (the C01 bridge imports `sdk/packages/core`, outside
`apps/vscode` `rootDir`); the earlier "exit 0" reading was a shell
`PIPESTATUS`/`tail` artifact. The fix excludes the bridge from the base compile
in `apps/vscode/tsconfig.json` (identical to the D08 probe exclusion) and the
gate now genuinely exits 0. The stale failing log was replaced by the passing
receipt `gates-check-types.log` (0 `TS6059`).

Note: the Dafny JS backend requires `node` on PATH
(`/opt/homebrew/opt/node/bin`); the harness's own PATH lacked `node`, so runs
were invoked with that directory prepended. No repo script was changed for this.

## Correspondence roster (honest)

| ID | Status |
| --- | --- |
| C01 | **Executed (GREEN)** — W1 stale-generation paired witness (see above). |
| C02 | **Executed (GREEN)** via W4 (C08/C02 recovery-allowance witness: actual 2/4 bounds, exhaustion, continuation vs independent run) — see W4 above. |
| C03 | **Executed (GREEN)** — W2 canonical intervention identity/dedupe at the publication boundary — see W2 above. |
| C08 | **Executed (GREEN)** — W4 genuine progress after exhaustion renews only the episode — see W4 above. |
| C09 | **Executed (GREEN)** — W3 actual Elm hold reasons (simultaneous jobs/prompts, no-hold positive) + W10 authorization-to-commit change and no duplicate effective completion at the real coordinator commit seam — see W3/W10 above. |
| C06 | **Executed (GREEN)** — W6 observation-capacity pressure/reservations — see W6 above. |
| C10 | **Executed (GREEN)** — W7 composed multi-obligation/generation/scope trace — see W7 above. |
| C04 | **Executed (GREEN) — W11 extension**: C3 receipt/foreign/duplicate/unrelated-debt tests conserved; stale receipt (`SCN_RECEIPT_STALE_RECEIPT`) and correct evidence/target mismatch mapping (`SCN_RECEIPT_EVIDENCE_MISMATCH`) added, 8 scenarios / 35 steps, gate PASS. |
| C05 | **Conserved from C3 (historical)** — snapshot path (SCN_SNAPSHOT_PATH) preserved in the 8-scenario gate roster; bounded-eviction extension not separately added. |
| C07 | **Executed (GREEN)** — W5 containment reconciliation — see W5 above. |
| C11 | **Executed (GREEN)** — W8 canonical ownership resolver — see W8 above. |
| C12 | **Executed (GREEN)** — W9 no autonomous evidence restoration producer — see W9 above. |
| C13, C14 | **Not executed** (no ablation; including-config typecheck only proven by repo check-types exit 0 / explicit vitest include). |

Bounded P1 fixes from the ACT: the NEW bridges W5–W9 each pin the model SHA,
reject malformed/unknown/out-of-order model rows (strict parse) and record real
per-step authority facts with outcome assertions. Still **NOT** performed:
wrong-evidence mapping, `admitSettlement` generalization, base-config discovery
proof, pinned correspondence compiler version, exact roster/source binding with
child invocation correlation.

## Mutation / Q-gate status

- M01–M13: **NOT executed fresh** on this subject. No mutation receipt.
- Q01–Q15: **NOT met** except Q11 (check-types exit 0), Q12 (hygiene exit 0),
  and the entry/evidence preservation items above. Q02 (fresh Dafny proof),
  Q03 (T01–T10 roster), Q04 register, Q06 full roster, Q07, Q08, Q09/Q10
  canonical gate (TOCA not registered), Q13 regression suites, Q14 full
  manifest/ancestry are outstanding.
- Canonical adoption: TOCA is **not registered** in
  `tools/formal-verification/gate/kernels.ts` and not dispatched in
  `vtk-qualify.ts`.

## Limitations

- All stimuli are scripted (`REAL_PRODUCTION_SEAM`, not LIVE). No live evidence.
- No universal refinement, liveness or live historical causality claim.
- No D1 claim: the correspondence roster is not complete, no fresh mutations,
  no canonical adoption.

## Concrete reason stopping execution

The work is genuinely incomplete. Executed and committed on this subject line:
C01, C03, C08/C02, C09 (hold reasons — PARTIAL), C06, C07, C10, C11, C12 (see
W1–W9). Still missing:

1. C04/C05 extensions (stale receipt, correct evidence/target mismatch mapping;
   snapshot path, bounded eviction, correlated handoff).
3. C13 repair ablation in a disposable checkout; C14 replay (D08/K11/F03/K12/
   D02-C/D03/D05/K10) with explicit including-config typecheck.
4. Fresh M01–M13 mutation campaign.
5. Canonical TOCA registration in `tools/formal-verification/gate/kernels.ts`
   and dispatch in `vtk-qualify.ts` (fail-closed on missing/partial/stale).
6. Freeze HEAD/TREE and run Q01–Q15 on the clean subject (evidence-only closure
   commit, clean, no push).

The next missing step is the C09 commit-seam witness, then C13/C14, the fresh
mutation campaign, canonical registration, and the Q01–Q15 freeze on top of the
current head of the W1–W9 commit line.
