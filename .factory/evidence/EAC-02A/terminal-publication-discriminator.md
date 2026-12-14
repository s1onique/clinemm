# ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-02A (EAC-02A)

**Authoritative Completion Publication and History Consistency**

Epic: EPIC-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-01
Type: incident-driven reproduction and causal discrimination
Production semantic delta: **ZERO**
Predecessors: EAC-01, EAC-02 (delivery `e65eff3072214ec05575eec8683cb4e9aae7ccf8`)

```text
ACT_ID=ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-02A
ENTRY_HEAD=e65eff3072214ec05575eec8683cb4e9aae7ccf8
SUBJECT_HEAD=e65eff3072214ec05575eec8683cb4e9aae7ccf8
FINAL_HEAD=<see "Repository identity" below>

DISPOSITION=HISTORY_HYDRATION_DEFECT_CAUSALLY_ESTABLISHED
CURRENT_HEAD_RED=YES (R02/R03/R04 at SUBJECT_HEAD; pinned, NOT repaired)
HISTORICAL_RED=NOT_REQUIRED (current-HEAD RED reproduced)

DEV01_INCIDENT_CLASSIFICATION=
  PARTIAL — two independent defects, neither of which is the frozen C-1 subject:
    (a) completion-attempt classification on restoration (ESTABLISHED, see below)
        explains "completion cards visible only after reopen";
    (b) header projection can present `resumable` for committed `completed`
        (ESTABLISHED as selector behaviour; header-only, no message effect).
  The exact DEV-01 background-job consumption chain remains CAPTURE_INSUFFICIENT.
EAC02_INCIDENT_CLASSIFICATION=
  REPRODUCED at the classification boundary: N completion ATTEMPTS with
  K < N authorized effects produce N successful-looking cards after reopen
  (live produces K). This matches "two terminal accounts" for one terminal
  disposition without requiring two authorizations.

COMPLETION_ATTEMPTS=2 (R02) / 3 (R03)
AUTHORIZED_COMPLETION_EFFECTS=1 (R02, R03)
TERMINAL_PHASE_COMMITS=1 (["completed/session-event-turn-complete-completed"])

PERSISTED_COMPLETION_MESSAGES=2 (R02) / 3 (R03)
PUBLISHED_COMPLETION_MESSAGES=2 (R02) / 3 (R03)
COMMITTED_UI_MESSAGES=2 (R02) / 3 (R03)
RENDERED_SUCCESS_CARDS=1 (R02) / 1 (R03)
HYDRATED_SUCCESS_CARDS=2 (R02) / 3 (R03)

LIVE_HISTORY_EQUIVALENCE=NO (live success texts ["AUTHORIZED"], hydrated
  ["AUTHORIZED","HELD"]; R04)
UNBOUND_SHADOW_SELECTION={"phase":"resumable","source":"shadow","seq":93}
  for legacy=completed + UNBOUND shadow=resumable (R06)
SHADOW_INFLUENCES_MESSAGE_VISIBILITY=NO (the selector is a pure header
  projection of {phase,source,seq} and consumes no message input)

RUNTIME_TERMINATION_COMPLETION_RELATION=NOT_IMPLICATED (EAC-02's
  INDEPENDENT_CHAINS conserved; the reproduced defect needs no run
  termination or stagnation)
BACKGROUND_OBSERVATION_CONSUMPTION=CAPTURE_INSUFFICIENT (incident job chain
  unreconstructable; BOCR01-04 baseline failure classified, not repaired)

EARLIEST_INCORRECT_BOUNDARY=COMPLETION_ATTEMPT_CLASSIFICATION
  (restoration path: message-translator.ts finalizePersistedToolUse /
   isCompletionToolHeld)
CAUSAL_DISCRIMINATOR=R02 vs R02-D in one run: the ONLY varied condition is the
  persisted runtime-control completion_continuation_control marker; hydrated
  success cards 2 -> 1 while live stays 1
ISOLATED_REMOVAL_WITNESS=INCUMBENT=RED(2) / PERTURBED=GREEN(1) /
  RESTORED_INCUMBENT=RED(2) in the same execution environment

EAC02_CONCLUSION_CONSERVED=YES (C1_DISPOSITION=HALT_RED_NOT_REPRODUCED;
  PHASE_RUN_SETTLEMENT_RELATION=INDEPENDENT_CHAINS; suppression gates
  publication only; BCTL writer, late-verdict fence, same-episode
  suppression and the run-scoped settlement record untouched)
BASELINE_FAILURES_RELEVANT=PARTIAL (BCAPT-CMD.2.1 UNRELATED;
  BOCR01-04 POTENTIALLY_RELEVANT to background observation;
  vitest.config.b2po01.ts / pending-prompt-service.ts:547
  POTENTIALLY_RELEVANT to stale publication, none on the completion path)
PRODUCTION_SEMANTIC_DELTA=ZERO
LIVE_QUALIFICATION=NOT_EXECUTED

RECOMMENDED_SUCCESSOR=A bounded repair ACT that gives the restoration path a
  durable held-completion identity for ELM-held attempts (extend the
  TRCR01 held classification beyond the persisted runtime-control marker),
  with R02/R03/R04 as its RED witnesses and R01/R02-D as its GREEN guards.
REDUNDANT_AUTHORITY_REMOVAL_JUSTIFIED=NO (no duplicated completion authority
  was found; the Elm authority, the C10 commit and the message-layer filter
  each own a disjoint decision)
ELM_EXTENSION_JUSTIFIED=NO

## W0 — Baseline and evidence reconciliation

`ENTRY_HEAD` equals the EAC-02 delivery `e65eff3072214ec05575eec8683cb4e9aae7ccf8`
(verified with `git merge-base --is-ancestor`); the tracked worktree was clean and
both protected stashes (`stash@{0}` `daf01-wip`, `stash@{1}` `WIP on b2bf0c6c1`)
were present. `SUBJECT_HEAD` is the same commit: no intervening commit exists.
Both incidents are preserved as **distinct** evidence subjects and neither is
promoted to the other:

| Incident | Subject | Identity status |
| --- | --- | --- |
| I01 / DEV-01 | installed source `b983f271a877c9227a69e93b93f74eba912bbb6a`, task `1797229987108_h429k`, run `run_lnBFZWdF`, epoch `2` | INSTALLED_RUNTIME_IDENTITY unknown; **not** substituted by the repository HEAD |
| I02 / EAC-02 | delivered HEAD `e65eff3072214ec05575eec8683cb4e9aae7ccf8`, host ledger rev 93, 4 settled obligations, zero outstanding, two exported terminal accounts | message identities / publication history UNKNOWN unless separately captured |

Consequence: the reproduction below is a *current-HEAD* production-seam
reproduction of the completion-cardinality defect, not a reconstruction of either
installed run.

### Baseline failures classified (executed at SUBJECT_HEAD, before any edit)

| Failure | Classification | Why |
| --- | --- | --- |
| `BCAPT-CMD.2.1` (`bcb-observation-unavailable-capture.bcapt01.test.ts:688-694`) | **UNRELATED** | debug-command-registry id-suffix string assertion; no completion or publication code executes |
| `BOCR01-04` (`blocked-observation-capability-recovery-probe01.bocr01.test.ts:553-581`) | **POTENTIALLY_RELEVANT** | `command_status` on a held `notify=true` job resolves (`'resolved'`) where the probe expects `'no_marker'`; this is the background terminal-observation consumption chain (R08), not the completion-message path |
| `vitest.config.b2po01.ts` (2 files / 9 tests passed, **10 unhandled errors, exit 1**) | **POTENTIALLY_RELEVANT** | post-teardown pending-prompt emission reaches the coordinator (stale-publication shape, R07) but fails outside the completion path |
| `pending-prompt-service.ts:547` | **POTENTIALLY_RELEVANT** | the same origin: `PendingPromptsController.drain → emitPrompts → handleSessionEvent` after the test's task lifetime; unrelated to completion cardinality |

None of these was repaired, and no aggregate green claim is made for the runs
that exit non-zero.

## W1 — Completion semantics, bound to source

Seven distinct objects (they are **not** one-to-one):

| Object | Where | Established by |
| --- | --- | --- |
| **completion attempt** | `message-translator.ts:1888-1898` — completion-tool `content_start` sets `attemptCompletionSeen` and materializes a *partial* `say:"completion_result"` row at the streaming-tool `ts` | source + R01–R03 |
| **completion authorization** | `sdk-session-event-coordinator.ts:2326-2420` `checkElmCompletionAuthority` → REAL Elm decision (`authorize` / `hold` / `failure`) | real kernel, `authorize:no_hold_reasons` / `hold` |
| **completion message** | `message-translator.ts:2200-2293` — `content_end` finalizes the same `ts` (`partial:false`), sets `terminalResponseCommittedThisTurn`, and stamps `isAuthoritativelyCompletedResult` **only** from an explicit `isAuthoritativeCompletion` bit | source |
| **authorized completion effect** | C10 commit: the committed `(phase, writerId)` pair changes to `completed/session-event-turn-complete-completed` | R01–R04 |
| **successful completion card** | `isAuthoritativelyCompletedResult === true` on a finalized `say:"completion_result"` row (the primary authority the webview framing reads) | R01, R02, R02-D |
| **execution-run termination** | run-scoped settlement record (`recordExecutionStagnationSettlement`, keyed `(sessionId, runId)`) | EAC-02, conserved |
| **terminal phase commit** | `TurnStateTracker.setWithWriter` via the coordinator's `setTurnPhase` | R01–R04 |

Additional load-bearing facts:

- **LIVE vs RESTORATION publication.** The live path publishes the row *without*
  the marker; the C10 commit promotes it in place by `ts`
  (`promoteCompletionAuthorityMarker`, `sdk-session-event-coordinator.ts:2115-2135`),
  so promotion never changes visible-row cardinality.
- **The message-layer filter is a DROP, not a hold-record**
  (`sdk-session-event-coordinator.ts:5303-5418`): when owned background work is
  outstanding the completion rows are removed from the batch entirely. A filtered
  attempt therefore leaves no row to promote — but it also leaves no row at all.
- **Restoration reuses the same translators with an explicit bit**
  (`finalizePersistedToolUse`, `message-translator.ts:3141-3193`). The bit is
  computed by `isCompletionToolHeld` (`message-translator.ts:3326-3335`) from a
  **persisted runtime-control `completion_continuation_control` user message**
  in the interval `(tool_result index, next completion tool_use index)`.
- **The webview reducer is an upsert by `ts` with an epoch fence**
  (`messageReducer.ts:180-223`): older epochs are dropped outright, older `seq`
  copies of the same `ts` are ignored.
- **The header selector is a pure projection** of
  `(canonicalShadowPhase, currentLegacyPhase, seq, canonicalShadowObservedTurnSeq)`
  (`task-state-shadow-arbiter-mapper.ts:559-696`) with four host overrides
  (`compacting`, `awaiting_followup`, `error`, `resumable`), a shadow branch and
  a legacy fallback, guarded by a staleness test and **two** UNBOUND guards.

## W2 / W3 / W4 — Minimal reproduction and independent cardinalities

Witness (new, committed):
`apps/vscode/src/sdk/__tests__/execution-authority-convergence02a.eac02a.completion-publication-cardinality.test.ts`
— **1 file / 7 tests passed, exit 0**.

No mock substitutes the boundary under investigation:

| Boundary | Exercised as |
| --- | --- |
| completion authorization | the **REAL** compiled Elm kernel (`elm/completion-authority/vendor/completion-authority.js`) via `completion-authority-elm-authority-runtime.ts`; decisions are the kernel's own (`authorize:no_hold_reasons`, `hold`) driven by production CCARD stages `task_started` / `run_turn_started` / `agent_turn_done` |
| message materialization | the **REAL** `translateSessionEvent` + `MessageTranslatorState` |
| persistence | the production upsert-by-`ts` semantics of `MessageStateHandler.addMessages` (transport faked, semantics mirrored) |
| host publication | the **REAL** `SdkSessionEventCoordinator.handleSessionEvent` including the message-layer completion filter and `promoteCompletionAuthorityMarker`; payloads captured |
| webview reduction | the **REAL** `applyMessage` reducer from `apps/vscode/webview-ui/.../messageReducer.ts` |
| terminal phase | the **REAL** `TurnStateTracker`; commits counted as changes of the committed `(phase, writerId)` pair — never as writer calls |
| restoration | the **REAL** `sdkMessagesToClineMessages` |

Evidence level: **REAL_PRODUCTION_SEAM** for every boundary above; the persisted
transcript is constructed (**SYNTHETIC_REAL**) and its held-marker absence is
measured (`PUBLISHED_RUNTIME_CONTROLS=0`), not assumed. A reducer witness is not
proof of a React commit, and this document does not claim one.

### Measured cardinalities (verbatim report lines)

| Metric | R01 ordinary | R02 held→authorized | R03 repeated | R02-D discriminator |
| --- | --- | --- | --- | --- |
| COMPLETION_ATTEMPTS | 1 | 2 | 3 | 2 |
| HELD_COMPLETION_ATTEMPTS | 0 | 1 | 2 | 1 |
| REJECTED_COMPLETION_ATTEMPTS | 0 | 0 | 0 | 0 |
| AUTHORIZATION_DECISIONS | `["authorize"]` | `["hold","authorize"]` | `["hold","hold","authorize"]` | `["hold","authorize"]` |
| AUTHORIZED_COMPLETION_EFFECTS | 1 | 1 | 1 | 1 |
| TERMINAL_PHASE_COMMITS | `completed/session-event-turn-complete-completed` | same | same | same |
| COMPLETION_MESSAGE_CREATIONS | 1 | 2 | 3 | 2 |
| PERSISTED_COMPLETION_MESSAGES | 1 | 2 | 3 | 2 |
| PUBLISHED_COMPLETION_MESSAGES | 1 | 2 | 3 | 2 |
| RECEIVED_COMPLETION_MESSAGES | 1 | 2 | 3 | 2 |
| COMMITTED_UI_MESSAGES | 1 | 2 | 3 | 2 |
| RENDERED_SUCCESS_CARDS | 1 | **1** | **1** | 1 |
| HYDRATED_SUCCESS_CARDS | 1 | **2** | **3** | **1** |
| PUBLISHED_RUNTIME_CONTROLS | 0 | 0 | 0 | 0 (marker injected into the transcript only) |

Identity-level detail (R02, live): `ts=1` "HELD summary" `marker=false`,
`ts=2` "AUTHORIZED summary" `marker=true`; hydrated: **both** `marker=true`.
Live success texts `["AUTHORIZED"]` vs hydrated `["AUTHORIZED","HELD"]` (R04).

### Verdicts

| ID | Scenario | Verdict |
| --- | --- | --- |
| R01 | ordinary completion | **NOT_REPRODUCED** — 1 attempt, 1 effect, 1 card live, 1 card on reopen |
| R02 | held then authorized | **REPRODUCED** — the held attempt becomes a success card after reopen |
| R03 | repeated held attempts | **REPRODUCED** — multiplicity grows with held attempts (3 cards / 1 effect) |
| R04 | live vs reopened history | **NOT EQUIVALENT** — semantic card inventories differ |
| R05 | runtime termination + host completion | **NOT_IMPLICATED** (EAC-02's independent chains conserved) |
| R06 | UNBOUND shadow disagreement | selector returns `resumable/shadow`; header-only |
| R07 | stale publication | **REJECTED** by the epoch/seq fence |
| R08 | background terminal observation | **CAPTURE_INSUFFICIENT** |

## W5 — Extended incident composition

**R05 (runtime termination + host completion) — NOT_IMPLICATED.** EAC-02
established executably that the phase-terminal settlement chain and the
run-scoped settlement record are `INDEPENDENT_CHAINS`, and that the BCB
suppression predicate gates *publication only*. This ACT adds no contrary
evidence and does not reopen C-1: the reproduced defect needs **no** run
termination and **no** stagnation (`AUTHORIZATION_DECISIONS` are only
`hold`/`authorize`; the single committed effect is
`completed/session-event-turn-complete-completed`). Run-termination status and
task-completion status therefore need not be identical, and the two outcomes are
compatible under the incumbent contract.

**R06 (UNBOUND shadow) — EXECUTED.** Input
`{canonicalShadowPhase:"resumable", currentLegacyPhase:"completed", seq:93}` with
no observation stamp yields `{"phase":"resumable","source":"shadow","seq":93}`.
This combination **is reachable**: the shadow branch is skipped only when the
explicit staleness gate fires (it needs a numeric
`canonicalShadowObservedTurnSeq`) or when one of the two UNBOUND guards matches —
*terminal shadow vs ACTIVE legacy* (`streaming` / `awaiting_approval`) or *idle
shadow vs committed `completed`*. `completed` + UNBOUND `resumable` matches
neither. The selection is consistent with the selector's own (deliberately
narrow) contract, so it is not itself a contract violation, but it explains the
I01 header observation (`resumable` shown while the committed host phase is
`completed`). The selector returns exactly `{phase, seq, source}` and consumes no
message input: **header state cannot change message visibility**, and it has no
bearing on execution admission beyond the label it projects.

**R07 (stale publication) — EXECUTED.** The real reducer rejects a completion row
published at epoch 1 into a replica already at epoch 2 (identical state object
returned; the completion-row set is unchanged) and rejects an older-`seq` copy of
the same `ts`. Obsolete ownership is rejected at the message-application seam.
Limitation: reducer-level witness, not a capture of the host publication path
during a real epoch replacement.

**R08 (background terminal observation) — CAPTURE_INSUFFICIENT.** The DEV-01 job
chain cannot be reconstructed, so *job terminality*, *terminal-result
availability*, *tool-result delivery*, *observation-credit admission*,
*authoritative observation consumption* and *hold release* cannot be separated
executably. The only executable lead is the pre-existing `BOCR01-04` failure,
whose subject is the observation-capability probe's own marker classification. It
was not repaired, and without the chain it cannot be tied causally to the
reproduced classification defect. No synthetic clearing of a held-job count was
substituted for real consumption.

## W6 — Causal discriminator

One primary defect was selected:
**`COMPLETION_ATTEMPT_CLASSIFICATION`** at the restoration path.

- **INCUMBENT = RED** (R02): 2 attempts, decisions `["hold","authorize"]`, 1
  authorized effect, 1 live success card, **2 hydrated success cards**.
- **ISOLATED PERTURBATION = GREEN** (R02-D): identical lifecycle, identical live
  side (1 card), with **only** one persisted runtime-control
  `completion_continuation_control` user message added between the held attempt's
  `tool_result` and the next completion `tool_use` → **1 hydrated success card**.
- **RESTORED INCUMBENT = RED**: R02, R03 and R04 execute in the *same run*,
  reporting 2 / 3 / 2 hydrated cards against 1 live card each. The RED and the
  GREEN perturbation therefore share one execution environment and one lifecycle
  history — a strictly isolated ablation, not a comparison of two differently
  configured fixtures.

**Mechanism.** The restoration path derives held-vs-committed **only** from a
persisted runtime-control marker (`message-translator.ts:3260-3335`). An attempt
held by the **Elm** authority writes no such marker
(`PUBLISHED_RUNTIME_CONTROLS=0` in every scenario), so
`finalizePersistedToolUse` is called with the default
`isAuthoritativeCompletion = true` and stamps `isAuthoritativelyCompletedResult:true`
on an attempt that was never authorized. The card then presents as a successful
completion on reopen while the live row carried no marker.

**Boundaries excluded by the same measurements.** Authorization is correct (the
kernel held, then authorized). Materialization is correct (one row per attempt,
distinct `ts`). Publication is correct (rows published without the marker at
`content_end`). Promotion is in-place by `ts`. The reducer merged by `ts` without
multiplying rows (`COMMITTED_UI_MESSAGES` tracks `PERSISTED`).

## W7 — Diagnostic discipline

No production instrumentation was added: **no** DEFAULT_OFF switch, no new wire
field, no mutable global, no permanent test-only branch. The witness's report
lines are emitted by the test harness (never by production code) and perform no
work inside any reducer or functional updater — `applyMessage` is invoked as a
pure function and its return value is observed, never mutated. Request-time
observations are labelled as request-time; no React commit is claimed.

## W8 — Conservation (honest, per-run)

| Group | Files | Result |
| --- | --- | --- |
| A — BCTL01, BCTL01-C1, CPC01, EAC-02A witness | 4 | **65 passed, exit 0** |
| B — BCAPT01, BOCR01, TUSA01 | 3 | 39 passed / **2 failed, exit 1** (pre-existing `BCAPT-CMD.2.1`, `BOCR01-04`) |
| b2po01 bridge config | 2 | 9 passed but **10 unhandled errors, exit 1** (`pending-prompt-service.ts:547`) |

Conserved and observed green: legitimate authorized completion (R01), held
completion semantics (R02-D), stale ownership rejection (R07, BCTL01-C1), BCTL
terminal liveness (BCTL01), the completion-presentation authority contract
(CPC01), the UNBOUND active-demotion and unobserved-idle guards (TUSA01). Group B
and the b2po01 bridge **exit non-zero** and are reported as such; no aggregate
green claim is made. EAC-02's passing witnesses were reused unchanged.

## W9 — Delivery

- Production semantic delta: **ZERO** — one new test file plus this document; no
  production source, no kernel, no generated protobuf, no diagnostic surface.
- No intentionally failing test was added to the default suite: the reproduced
  defect is **pinned as an explicit observation** with
  `// CURRENT DEFECT (PINNED — not approved)` at each such assertion, while the
  discriminator asserts the corrected behaviour. The RED state is preserved as
  executable, attributable evidence inside a green suite rather than as a
  permanently failing test.
- No VSIX packaging, no installation, no GUI dogfood execution, no Leamas repair,
  no gate-summary regeneration, no stash change.

### Repository identity

`ENTRY_HEAD` = `SUBJECT_HEAD` = `e65eff3072214ec05575eec8683cb4e9aae7ccf8`.
`FINAL_HEAD` is the commit that delivers this document and the witness — the
direct child of `SUBJECT_HEAD` — and is reported in the ACT terminal handoff.
The worktree is clean after that commit and both protected stashes are untouched.

## What changed our architectural understanding

The completion-cardinality symptom is **not** produced where it is observed. The
live UI is correct: each attempt materializes exactly one row, the Elm authority
holds the incomplete one, the C10 commit promotes exactly one row in place, and
the reducer merges by `ts`. The multiplicity is manufactured **on the way back
in**: the restoration path has exactly one classification input — a persisted
runtime-control marker that the Elm-owned hold path never writes — so every
Elm-held attempt is re-read as an authorized completion. That is why the cards are
invisible live and appear on reopen, and why their number equals the number of
*attempts* rather than the number of *authorizations*.

The header observation is a **separate** defect surface: an UNBOUND shadow in
`resumable` can legitimately win over a committed `completed` under the current
narrow guards, but the selector is a pure projection with no message input, so
fixing the header cannot fix completion messages and vice versa. Both
classifications stand independently; no causal link between them is claimed.






WORKTREE_CLEAN=YES (after the terminal commit)
PROTECTED_STASHES_PRESERVED=YES (stash@{0} daf01-wip, stash@{1} WIP on b2bf0c6c1)
OUTSTANDING_ACT_OWNED_OBLIGATIONS=NONE (this ACT); pre-existing and out of
  scope: EPIC-CLINEMM-FACTORY-INFRASTRUCTURE/FWL-AUTHORITATIVE-CUTOVER-APPROVAL-V2
```
