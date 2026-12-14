# EAC-03A — Terminal Presentation Ownership Conservation

**ACT:** `ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03A` (EAC-03A)
**Epic:** `EPIC-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-01`
**Type:** bounded reproduction, repair and source qualification
**Disposition:** `TERMINAL_PRESENTATION_OWNERSHIP_SOURCE_QUALIFIED`

## W0 — Reconciliation and the actual production seam

| Field | Value |
| --- | --- |
| ENTRY_HEAD | `ab7ea8204ca6b3a46e136f07fbd6a22aa6a884ff` |
| SUBJECT_HEAD | `ab7ea8204ca6b3a46e136f07fbd6a22aa6a884ff` (the measured surface) |
| Worktree at entry | clean (`git status --short` empty) |
| Protected stashes | preserved: `stash@{0}` `daf01-wip`, `stash@{1}` `WIP on main: b2bf0c6c1 …` |

**Predecessor ancestry reconciliation (actual Git evidence, no new floor).**
`b295c3f7e7768dce21a5db5bb7d4cfffa153a5a6` — the ENTRY_HEAD recorded by
`.factory/evidence/EAC-03/durable-completion-classification.md` — **is** an
ancestor of `ab7ea8204` (`git merge-base --is-ancestor` returned true).
`bec6b17f` is a **sibling** of it (same parent `ad8fd83eb`, same message) and is
**not** an ancestor of HEAD; the EAC-02A witness content is identical
(`git diff b295c3f7e:<witness> ab7ea8204:<witness>` is empty). The `EAC-02A`
predecessor (`ad8fd83eb`) is also an ancestor. No ancestry floor was imposed or
changed: no existing trust invariant requires one and no ancestry was found
broken.

**Production seam.** The TaskHeader presentation decision has TWO surfaces:

1. **Production authority** — `pickTaskHeaderPresentationForPublication`
   (`apps/vscode/src/sdk/task-header-elm-authority.ts`), the adapter
   `SdkController.getStateToPostToWebview` awaits at the
   `taskHeaderPresentation` field (`SdkController.ts:9288-9313`). It drives the
   compiled Elm kernel
   (`apps/vscode/elm/task-header-orchestration/src/Orchestration.elm`,
   `projectPresentation`, R1 → R2 → R2.5 → R3 → R4).
2. **Retained TS reference helper** — `selectTaskHeaderPresentation`
   (`apps/vscode/src/sdk/task-state-shadow-arbiter-mapper.ts`), documented at
   `SdkController.ts:9279-9283` as an invariant fixture, **not** a production
   authority. The EAC-02A R06 witness exercised this helper.

`TurnStateTracker` remains the sequence/phase owner; the shadow observation is
stamped with the tracker `seq` at acceptance
(`wiring.getLastObservedTurnSeqForPhase`). The selected phase is consumed by the
webview header through the shared label vocabulary
(`taskHeaderPresentationStateLabel` → `stateLabel` → `taskHeaderPhaseLabel`,
`@shared/task-header-state-label`). The selector consumes **no message input**,
so it can change the operator-facing label and its glyph/live facet only — never
downstream message visibility.


## W1 — Authority contract and the RED

**UNBOUND (incumbent definition).** `canonicalShadowObservedTurnSeq ===
undefined` — the sampled shadow carries no TurnState-domain provenance stamp.
The `activity.publication.v1` recording seam classifies exactly this shape as
`shadowPublicationBinding = "UNBOUND"`. **BOUND** = a numeric stamp in the same
sequence domain as `seq`; it is the only evidence that the shadow's projection
is NEWER than a host transition.

Incumbent R3 fall-through predicates (identical on both surfaces):

- `isShadowStale` — BOUND shadow with `seq > canonicalShadowObservedTurnSeq`.
- `isUnboundDemotingActiveToTerminal` — UNBOUND + terminal shadow ⇒ ACTIVE
  (`streaming` / `awaiting_approval`) legacy.
- `isUnobservedIdleDemotingCompletion` — UNBOUND + `idle` shadow ⇒ `completed`
  legacy.

`completed` + UNBOUND `resumable` matched **none** of them, so the shadow won.

**RED, executed at ENTRY_HEAD before any edit** (existing EAC-02A R06 witness,
real TS selector):

```
[EAC-02A] R06 {"phase":"resumable","source":"shadow","seq":93}
```

**RED at the production authority** — established by rebuilding the Elm kernel
from HEAD's `Orchestration.elm` and running the new suite against it:

```
× P01-PRODUCTION: the Elm publication authority agrees with the reference helper
× P01-LABEL: the operator-facing state label is the committed completion …
× P07-PRODUCTION: replacement does not let prior ownership leak …
Tests  3 failed | 17 passed (20)
```

(The TS-seam cases passed in that run because the reference helper had already
been repaired — the two seams were measured independently, and the production
authority was still RED.)

**Required discriminator — satisfied.**

```
INCUMBENT: authoritative completed + unbound resumable shadow -> resumable/shadow
EXPECTED : authoritative completed + unbound resumable shadow -> completed,
           unless a newer owned transition is established
```

**Legitimate resumption is not suppressed.** A resumed task either (a) advances
the host tracker (`currentLegacyPhase` is no longer `completed`), or (b)
produces a fresh BOUND observation whose stamp is at-or-newer than `seq`, which
still wins through R3. Task/session/epoch replacement clears shadow ownership
identity: `resetForNewTask()` calls
`translator/comparator/recorder/coordinator.debugReset()` and clears the
canonical run id, so a prior task's stamp cannot survive.

## W2 — Minimal repair

`apps/vscode/elm/task-header-orchestration/src/Orchestration.elm` — new
predicate `isUnboundDemotingCommittedCompletion`, OR-ed into the R3
fall-through:

```
unbound_demoting_committed_completion =
    (canonicalShadowObservedTurnSeq == Nothing)
    AND terminalShadowPhase canonicalShadowPhase
    AND (canonicalShadowPhase != PhaseCompleted)
    AND currentLegacyPhase == PhaseCompleted
```

Mirrored in the TS reference helper (`isUnboundDemotingCommittedCompletion`) so
the differential correspondence fixture does not drift.

## W3 — Executable qualification

New suite
`apps/vscode/src/sdk/__tests__/execution-authority-convergence03a.eac03a.terminal-presentation-ownership.test.ts`
(same Vitest framework and conventions as the incumbent selector suites): 20
assertions across P01–P09, each driven through the **production publication
adapter** and/or the real reference selector.

| ID | Scenario | Witnessed invariant |
| --- | --- | --- |
| P01 | completed host + UNBOUND resumable shadow | no unsupported demotion; `completed/legacy/93`; label "Complete" ≠ "Paused" |
| P02 | completed host + UNBOUND idle shadow | existing protection conserved (`completed/legacy`) |
| P03 | active host + stale terminal shadow (BOUND, older stamp) | no premature terminal (`streaming` / `awaiting_approval` conserved) |
| P04 | completed host + legitimately newer owned resumption (BOUND, at-or-newer) | `streaming/shadow` conserved |
| P05 | completed host + stale previously bound shadow | stale shadow rejected (`completed/legacy`) |
| P06 | operator stop commits resumable | truthful `resumable/host`, label "Paused" |
| P07 | task/session/epoch replacement | prior ownership cannot leak (`completed/legacy`) |
| P08 | matching committed and shadow phases | `completed/shadow` (UNBOUND) conserved; BOUND-stale still legacy |
| P09 | error / approval / follow-up / compaction overrides | host authority conserved |

The EAC-02A R06 **pinned incorrect expectation was inverted** into the intended
regression assertion (`completed` / `legacy` / `93`, key set unchanged).

`DOWNSTREAM_CONSUMER_WITNESS`: the shared label vocabulary
(`taskHeaderPhaseLabel`) is executed against the production projection's phase.
This witnesses the operator-facing label value; **no React render is claimed**.

## W4 — Conservation

| Gate | Result |
| --- | --- |
| EAC-03A suite | 20/20 pass (post-repair) |
| EAC-02A suite (R06 inverted) | 7/7 pass |
| Focused task-header/override batch (EAC-03A, EAC-02A, TUSA01, TUIDC01, THCP01, PTBPC01, AUTHORITY03, elm-orchestration-authority01) | 166/166 pass across 8 files |
| Post-terminal / operator-stop / continuation batch (post-terminal liveness, PTWCR01, TCCC01, TCR01, THCP11, host-wiring) | 75/76 pass across 7 files |
| Typecheck (`bun run check-types`) | ACT-owned delta **0** (the 2 `TS2345`s in the new suite were fixed). Remaining **166 `TS6059`** errors are the pre-existing `apps/vscode` rootDir baseline, all in `sdk/packages/core/**`, none in a changed file |
| Biome lint (changed files) | clean |
| Dogfood feature conservation | `OK — 9 runtime capability switch(es) inventoried; every one is enabled in the dogfood profile or carries an explicit, justified exclusion` |
| Patch hygiene | 4 modified + 1 added file, exactly the paths committed |

**Pre-existing failure, NOT ACT-owned.**
`operator-stop-authority.production-seam-red.osa01.test.ts` fails
(`expect(m.gateHolds.length).toBeGreaterThan(0)` — `expected 0 to be greater
than 0`). It imports neither `task-state-shadow-arbiter-mapper`, nor
`task-header-elm-authority`, nor `task-header-elm-shadow` (zero matches), so it
cannot be influenced by this ACT's change; the failing assertion is its own
completion-gate precondition, not presentation. It remains a pre-existing RED
outside this ACT's scope.

## Terminal report

```
ACT_ID=ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03A
ENTRY_HEAD=ab7ea8204ca6b3a46e136f07fbd6a22aa6a884ff
SUBJECT_HEAD=ab7ea8204ca6b3a46e136f07fbd6a22aa6a884ff
FINAL_HEAD=(this delivery commit; exact SHA in the terminal attestation)

DISPOSITION=TERMINAL_PRESENTATION_OWNERSHIP_SOURCE_QUALIFIED
CURRENT_HEAD_RED=YES (TS reference selector pre-edit; Elm authority pre-repair build)
PRODUCTION_SELECTOR_REACHABLE=YES (Elm kernel via pickTaskHeaderPresentationForPublication; TS helper is fixture-only)
UNBOUND_SHADOW_CONTRACT=canonicalShadowObservedTurnSeq===undefined (no TurnState-domain provenance)
EARLIEST_INCORRECT_BOUNDARY=R3 canonical-shadow branch (Elm Orchestration.projectPresentation / TS selector)

TERMINAL_PRESENTATION_CONSERVED=YES
LEGITIMATE_RESUMPTION_CONSERVED=YES (P04)
OPERATOR_STOP_CONSERVED=YES (P06)
STALE_OWNERSHIP_REJECTED=YES (P05, P07)
DOWNSTREAM_CONSUMER_WITNESS=shared label vocabulary executed (Complete vs Paused); no React render

EXECUTION_AUTHORITY_CHANGED=NO
NEW_AUTHORITY_INTRODUCED=NO
ELM_KERNEL_CHANGED=YES (one predicate widened inside the existing R3 fall-through; no new phase/state machine)
PRODUCTION_DELTA=UNBOUND terminal shadow can no longer demote a committed `completed` host phase

FOCUSED_GATES=PASS (see table)
TYPECHECK=no ACT-owned errors; 166 pre-existing TS6059 baseline
EXACT_FINAL_CONTENT_QUALIFIED=YES (suites re-run against the rebuilt kernel after the type fix)

RESTORATION_DEFECT=INDEPENDENT_OPEN
MISSING_LIVE_COMPLETION=INDEPENDENT_OPEN
LIVE_QUALIFICATION=NOT_EXECUTED

PROTECTED_STASHES_PRESERVED=YES
WORKTREE_CLEAN=YES (after the delivery commit)
OUTSTANDING_ACT_OWNED_OBLIGATIONS=NONE
```

## Evidence classification (honest classes)

- **Actual production code executed:** the compiled Elm kernel via
  `pickTaskHeaderPresentationForPublication`, the TS reference selector, and the
  shared label mapping.
- **Incident-shaped fixtures:** the inputs are the DEV-01 / EAC-02A R06 tuple,
  not a live capture — `SYNTHETIC_REAL via REAL_PRODUCTION_SEAM`.
- **Not executed:** VSIX packaging/installation, GUI dogfood, React rendering,
  live incident reproduction.

## Explicitly out of scope (unchanged, still open)

Completion transcript persistence; duplicate completion-card restoration;
missing legitimate live completion message; background observation-drain
redesign; pending-prompt teardown errors; C-1 blocked-terminal authority
consolidation; general Elmization; new diagnostic infrastructure; and the
independently blocked EAC-03 restoration repair.


The guard is ownership- and freshness-based, not phase-precedence-based: only
the missing-provenance signature fires, and only for a **disagreement**
(`canonicalShadowPhase != PhaseCompleted`), so the matching-phase ABSEQUAL
projection is conserved. R1/R2/R2.5 host overrides are untouched. No new phase,
no new state machine, no second source of lifecycle truth, no change to
`TurnStateTracker`, and no change to execution lifecycle authority.

The compiled kernel was rebuilt with
`elm/task-header-orchestration/scripts/build-elm.sh` (elm 0.19.2, vendored
compiler); the `Orchestration.elm.sha256` sidecar was regenerated to
`f79dac25…`. The bundle itself is a gitignored build artifact.
