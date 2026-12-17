# ACT-CLINEMM-VCC-04B — Completion-intent lifecycle formal qualification

ACT_ID=ACT-CLINEMM-VCC-04B-COMPLETION-INTENT-LIFECYCLE-FORMAL-QUALIFICATION-01
EPIC=EPIC-CLINEMM-VTK-COMPLETION-CONVERGENCE-01
PRIMARY_PURPOSE=FORMAL_QUALIFICATION
TERMINAL_DISPOSITION=D2 VCC04B_BOUNDED_FORMAL_QUALIFICATION_PARTIAL

## W0 — entry, reconciliation, toolchain

- ENTRY_HEAD=`373cf2ebfe6cc0c9882c264a513cd6473b00d4d9` (branch `main`),
  ENTRY_TREE=`054b16e5edaf3814b7a08b45eff019918c0d0b5c`; tracked/index clean, no
  untracked paths at entry.
- ACCEPTED_PREDECESSOR `dda6c6462…` is NOT an ancestor of ENTRY_HEAD: it is a
  SIBLING evidence-only closure on the parallel repair `9197c43b2`
  (REPAIR_SUBJECT_HEAD / TREE `9dad835b…`). `git diff dda6c6462..HEAD --
  apps/vscode/src/sdk` is EMPTY. Intervening main work is RID-02 (`193ccee4d` /
  `680a997ee`, `sdk/packages/core` codec/orchestrator + RID-02 evidence) and
  `a048b6eb3` (same repair as 9197c43b2; `git diff --stat 9197c43b2 a048b6eb3`
  lists only the five RID-02 paths). No conflicting authority change.
- Protected stashes conserved by identity (no pop/apply/drop/reset):
  `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (stash@{0}) and
  `7e501263a5a52a1793458e4d273ab29f9622461d` (stash@{1}).
- Toolchain (host): bun 1.4.4 (`~/.bun/bin`), Dafny 4.11.0
  (`/run/current-system/sw/bin/dafny`), Nix 2.34.8. The VTK flake
  (`tools/formal-verification/flake.nix`, pinned nixpkgs `8c91a71d…`) was not
  rebuilt in this sandbox; system Dafny 4.11.0 matches its pinned Dafny.
  `dafny run` cannot build C# here (dotnet sentinel/NuGet are sandbox-denied), so
  the executable reference ran with the **`--target:py`** backend of the same
  Dafny source.
- Baseline before edits: VCC-03I-R 9/9 + VCC-03I 3/3 = 12/12 pass; VCC-03N
  bridge config 1/1 pass.

## W1 — safety entry checkpoints (C01..C03)

File: `apps/vscode/src/sdk/__tests__/completion-intent-lifecycle-vcc04b.checkpoints.test.ts`
(real coordinator / translator / Elm kernel / turn-state tracker; controlled
notify, terminal, containment, unrecoverable-settled option inputs and mutable
session identity; C03 uses a deferred gate at the EXISTING
`flushElmAuthorityForSession` await — no production await added).

Command (cwd `apps/vscode`):
`bun x vitest run --config vitest.config.ts src/sdk/__tests__/completion-intent-lifecycle-vcc04b.checkpoints.test.ts`
→ **11 tests, EXIT=0.**

| Checkpoint | Result |
| --- | --- |
| C01 matched control | PASS — original held candidate promoted exactly once after a non-invalidating continuation. |
| C01 authority boundary | PASS (documented) — production has NO independent candidate-validity authority: substantive new work without a replacement completion does not invalidate the held report; clearing the genuine blocker promotes it (incumbent deferred-completion contract, not substantive revalidation). |
| C01 incumbent authority | PASS — identity-based supersession by a fresh candidate is the only invalidation-like path; superseded report demoted and not promoted. |
| C02 positive (BCB hold, deferred re-hold) | PASS — same-owner inheritance and re-hold keep the exact candidate. |
| C02 foreign (unrecoverable-settled hold) | PASS — after task drift the hold registers at the CURRENT owner and holds the CURRENT pending candidate; foreign stale candidate never promoted. |
| C02 foreign (containment hold) | PASS — same at the containment boundary. |
| C02 identity dimensions | PASS — SESSION, TASK, EPOCH each retire the candidate; repeated reevaluation never resurrects it. |
| C02 candidate-less control | PASS — turn without the completion tool registers no barrier, promotes nothing. |
| C03 session isolation | PASS — stale session events ignored, foreign session marker retired, no promotion. |
| C03 overlap fresh retention | PASS — fresh candidate retained during the Elm-flush await is the single promotion target; barrier retired; duplicate reevaluation re-promotes nothing. |
| C03 overlap ownership drift | PASS (retained observation) — task change during the Elm-flush await produced NO promotion, NO resurrected marker, phase not completed; recorded as the EXCLUDED reentrancy assumption of the atomic `Reevaluate` transition. |

C02 HONEST NOTE: the three immediate sites (Elm withhold, unrecoverable-settled,
containment hold) pass `this.deferredCompletionBarrier?.completionAuthorityRow`
without a helper-level identity guard. The enclosing invariant is that a
current-turn completion attempt retains `pendingCompletionAuthorityRow`, which
shadows the fallback (`pending ?? fallback`); the witnesses above confirm the
shadowing at the two reachable immediate sites. The exact "no-pending + foreign
marker" cut was NOT reachable through the modelled event language.

## W2/W3 — frozen specification and machine-checked proof

Kernel: `tools/formal-verification/verification/vcc04b.completion-intent-lifecycle.dfy`
(hand-authored direct Dafny; quantified sequence/state-machine contracts exceed
the pinned LemmaScript translator, the boundary VCC-04A recorded).

Proof (repo root):
`dafny verify tools/formal-verification/verification/vcc04b.completion-intent-lifecycle.dfy`
→ **62 verified, 0 errors, exit 0.** No `assume`, no axiom, no `verify false`,
no timeout-as-success.
`dafny verify tools/formal-verification/verification/vcc04a.reclamation-kernel.dfy`
→ 24 verified, 0 errors (incumbent kernel conserved).

| ID | Disposition | Scope |
| --- | --- | --- |
| F01 | PROVED | `NonInvalidatingRunsPreserveHeld` induction over arbitrary finite sequences of continuation/re-hold events (same-owner, same-candidate turn). |
| F02 | PROVED | `ForeignHoldNeverInherits`, `HoldFencesToCurrentOwner`, `ForeignReevaluateRetiresWithoutPromotion`, `StaleMarkerCannotCrossNewOwner`. |
| F03 | PROVED_CONDITIONAL | Proved over the kernel's explicit `valid` input; PRODUCTION HAS NO INDEPENDENT CANDIDATE-VALIDITY AUTHORITY (C01), so correspondence of independent invalidation is NOT established. |
| F04 | PROVED | `FreshCandidateSupersedesHeld`, `SameIdentityUpdateDoesNotSupersede`; superseded identities are not re-acceptable (Accept enabledness precondition). |
| F05 | PROVED | Promotion records the exact selected candidate (id+payload) modulo the declared payload token abstraction; presentation/metadata decoration is outside the model. |
| F06 | PROVED | `BlockerOrNegativeElmWithholds`, `BlockedTurnEvaluationHolds`. |
| F07 | PROVED | `AuthorizedDeferredCompletion`, `AuthorizedCandidateLessReevaluationCommits`, `ImmediateCommitPromotesExactCandidate`; candidate-less branches remain legal. |
| F08 | PROVED (model) | `PromotionsConsistent` preserved by every transition (at most one promotion effect). Independently observed authoritative commit cardinality is NOT observed. |
| F09 | PROVED | `ReevaluateIdempotent` (all states), `RetiredBarrierStaysRetired`, `ForeignRetirementNeverResurrects`. |
| F10 | PROVED_CONDITIONAL | One-step local progress on an authorized reevaluation with a valid candidate; eventual scheduling is an explicit assumption, not a decreasing-measure result. |
| F11 | PARTIAL | Model-to-source links are declared and exercised by the correspondence roster; the three model-only cases (candidate-less barrier, independent invalidation, negative Elm) have no production execution path. |

Non-vacuity: six executed witness lemmas cover the valid held candidate, foreign
candidate, invalidated + resolved blocker, blocked/candidate-less branches,
fresh replacement and duplicate reevaluation.



## W4.1 — direct executable correspondence

Reference: `tools/formal-verification/verification/harness_vcc04b_correspondence.dfy`
(executes the SAME verified transition functions; `dafny run --no-verify --target:py`).
Production driver: `tools/formal-verification/verification/vcc04b.differential.ts`
(run from `apps/vscode`: `bun ../../tools/formal-verification/verification/vcc04b.differential.ts`).

Compared case-by-case: promotion emissions by row identity + payload token,
completed-commit decision, barrier owner triple, held candidate, turn target,
superseded identities.

Result: **cases_compared=12, mismatches=0, excluded=3** (J candidate-less
barrier, N independent invalidation, O negative Elm — all model-only, no
production authority). Roster covers immediate commit, held/continue/release,
withheld-then-release, fresh replacement with supersession, EPOCH/TASK/SESSION
identity drift, terminal blocker withhold, duplicate reevaluation, candidate-less
turn, late turn-complete after commit, same-text replacement.

Frozen observation boundaries / exclusions:
- `completed` = the production completion-commit phase writer was observed for the
  case (commit-decision PROXY), not the final phase value: a late turn-complete
  rewrites the UI phase with NO duplicate promotion (case L).
- Candidate identity is mapped by an order-preserving bijection from production
  row `ts` values to model identity tokens; payload token = report text token.
- `elmAuthorized` / `blocked` are derived by the production adapter from the real
  Elm kernel and the genuine hold predicates; arbitrary combinations are a
  declared exclusion.
- Real provider dispatch, GUI rendering and host scheduling remain unexercised.

## W4.2 — mandatory semantic mutation controls

Disposable campaign: `tools/formal-verification/verification/vcc04b.mutants.ts`
(generates one-edit mutants into a temp dir, runs `dafny verify`, removes them).
Result: **7/7 REJECTED** (`mutants=7 rejected=7 not_rejected=0`, EXIT=0).

| ID | Property | Result |
| --- | --- | --- |
| M01 continuation clears the held candidate (historical VCC-03I defect) | F01/F07 | REJECTED (exit 4, 12 errors) |
| M02 inherit a foreign owner's candidate | F02 | REJECTED (exit 4, 3 errors) |
| M03 promote an invalidated candidate | F03 | REJECTED (exit 4, 4 errors) |
| M04 ignore a fresh replacement | F04/F05 | REJECTED (exit 4, 6 errors) |
| M05 promote while blocked / negative Elm | F06 | REJECTED (exit 4, 3 errors) |
| M06 repeat promotion on duplicate reevaluation | F08/F09 | REJECTED (exit 4, 5 errors) |
| M07 retire without promoting on authorized release | F07 | REJECTED (exit 4, 6 errors) |

M01 PRODUCTION-SIDE semantic mutation (disposable, restored): reverting
`heldCompletionAuthorityRowField` to `{}` (VCC-03I pre-repair behaviour) made the
strict suite RED — 7 of 9 tests failed (R02, R03, R04, R05, R07, R08, R09);
R01/R06 passed; the production file was restored byte-for-byte (`git diff --stat`
empty) before any commit.

## W4.3 — gate registration

The incumbent canonical gate (`tools/formal-verification/gate/vtk-qualify.ts`,
manifest `gate/kernels.ts`) is OVERLAY-based: VTK-04 generalized `productionSource`
per overlay and VTK-07 added `declarationSources`, but every registered family is
a LemmaScript-annotated overlay compiled by the pinned translator, while this
ACT's proof is a hand-authored direct-Dafny kernel (as VCC-04A's). Accommodating
a direct-Dafny correspondence family requires new gate infrastructure, out of

## W5 — exact-head qualification gates and oracle account

| Gate | Result |
| --- | --- |
| VCC-04B checkpoints C01–C03 | 11 passed, EXIT 0 |
| VCC-03I-R strict suite | 9/9 passed (23/23 with 3/3 characterisation and 11 checkpoints) |
| VCC-03I characterisation | 3/3, unmodified, passed |
| VCC-03N bridge (dedicated config `vitest.config.vcc03n.ts`) | 1 passed, EXIT 0 |
| Completion regressions (BJCC-07-C1, BCTL-01, PCCA-01, BJCC-08 bridge, C9C10CDAP01, TODC-01, EAC-08, CPA-01) | 7 files, 62 passed, EXIT 0 |
| New Dafny verification | 62 verified, 0 errors, EXIT 0 |
| Incumbent VCC-04A kernel | 24 verified, 0 errors, EXIT 0 |
| Direct reference/production correspondence | 12 compared, 0 mismatches, 3 model-only exclusions |
| Mutation campaign | 7/7 rejected (Dafny) + M01 production-side RED (7/9 failed) |
| Extension typecheck (`bun run check-types`) | EXIT 0 |
| Repository hygiene (`bun run verify:repository-hygiene`) | PASS, 18316 tracked paths, EXIT 0 |
| Patch hygiene (`git diff --check`) | EXIT 0 |

Oracle account:
- Represented `submit_and_exit` tool invocations only (no provider run).
- COMPLETED_PHASE_TRANSITIONS: 8 observed phase-writer transitions (proxy only).
- AUTHORITATIVE_COMMIT_EVENTS = **NOT_OBSERVED**.
- AUTHORITATIVE_PROMOTION_EMISSIONS: 8 across the 12 compared roster cases, by
  exact row identity (`emitHookMessage` with `isAuthoritativelyCompletedResult`).
- HISTORICAL_ROOT_CAUSE = UNPROVEN_UNLESS_NEW_CAUSAL_EVIDENCE
- LIVE_DUPLICATE_SUBMISSION_REPAIR = NOT_ESTABLISHED_UNLESS_LIVE
- LIVE_DUPLICATE_AUTHORITATIVE_COMMIT = NOT_ESTABLISHED_UNLESS_OBSERVED
- INSTALLED_ARTIFACT / LIVE_QUALIFICATION = NOT_EXECUTED (operator-only)

D2 — meaningful new machine-checked proof and executable correspondence were
earned, but three qualification items remain incomplete:
1. **Gate integration**: the direct-Dafny family is not registered in the
   incumbent VTK gate (needs gate infrastructure, out of scope).
2. **F03 / independent invalidation**: production has no independent
   candidate-validity authority (C01); F03 holds only over the kernel's explicit
   validity input. Smallest reopen: add an authoritative validity/invalidation
   seam in production, then re-run C01 and the correspondence roster.
3. **F11 / three model-only cases** and the C02 "no-pending + foreign marker"
   cut are not executed against production; the C03 ownership-drift await cut is
   an excluded reentrancy assumption (observed safely: no promotion, no
   resurrected marker).

No confirmed P0 safety counterexample was found; D2 does NOT hide a P0.

## VCC-05 operator-only runbook (handoff)

1. Package via the incumbent workflow on this committed subject HEAD (record
   HEAD, version, path, size, SHA-256; bind the installed identity).
2. Activate the dogfood profile if not already active.
3. Reproduce the completion scenario and capture the FIRST completion symptom
   promptly (before ring eviction): submissions, continuation runs,
   authoritative commits and report promotions measured separately.
4. A successful fixture publication does NOT prove the model will not resubmit
   during real notification handling; the live counters decide.

## Terminal account

ACT_ID=ACT-CLINEMM-VCC-04B-COMPLETION-INTENT-LIFECYCLE-FORMAL-QUALIFICATION-01
TERMINAL_DISPOSITION=D2 VCC04B_BOUNDED_FORMAL_QUALIFICATION_PARTIAL
ENTRY_HEAD / ENTRY_TREE=373cf2ebfe6cc0c9882c264a513cd6473b00d4d9 / 054b16e5edaf3814b7a08b45eff019918c0d0b5c
ACCEPTED_PREDECESSOR_RELATION=SIBLING (not ancestor); sdk closure identical (empty diff), RID-02 intervening conserved
PROTECTED_STASHES_CONSERVED=YES
PRODUCTION_SEMANTIC_DELTA=ZERO
FIRST_FAILED_OR_UNAVAILABLE_TRANSITION=NONE in production; C02 no-pending+foreign-marker cut unreachable; independent invalidation unavailable
FORMAL_METHOD=direct Dafny 4.11.0 verified transition system + executed reference (dafny run --target:py) + production differential
PROOF_COMMAND=dafny verify tools/formal-verification/verification/vcc04b.completion-intent-lifecycle.dfy
PROOF_EXIT=0 / VERIFIED_DECLARATIONS=62 / ERRORS=0
VTK_GATE_REGISTRATION=NONE (standalone reproducible proof; D2)
QUALIFICATION_TIER=NOT_VTK_V3
AUTHORITATIVE_COMMIT_EVENTS=NOT_OBSERVED
INSTALLED_ARTIFACT / LIVE_QUALIFICATION=NOT_EXECUTED
REOPEN_CONDITION=gate family integration; production validity/invalidation authority; live operator VCC-05
VCC05_AUTHORIZATION=HOLD pending review of the specific D2 gaps

scope for this ACT. The proof is preserved as a standalone reproducible artefact
with its own executable reference, differential driver and mutation campaign.
Qualification tier: NOT VTK V3; gate integration = unearned (D2).
