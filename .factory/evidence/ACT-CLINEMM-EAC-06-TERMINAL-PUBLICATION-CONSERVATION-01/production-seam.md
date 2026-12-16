# EAC-06 — the real production publication seam

## 1. Ownership inventory (source-bound)

| # | Responsibility | Owner |
|---|---|---|
| 1 | Completion proposal creation | SDK model response → `submit_and_exit` tool call |
| 2 | Completion-result streaming | `message-translator.ts` completion-tool `content_start` → partial `say:"completion_result"` |
| 3 | Completion-result finalization | `message-translator.ts` completion-tool `content_end` → **non-partial** `say:"completion_result"`; sets `terminalResponseCommittedThisTurn` |
| 4 | Completion barrier decision | `sdk-session-event-coordinator.ts` C10 `completion_attempt` (`suppress_originating_completion`, `owner_still_running`, `held_obligation`, `outstanding_autonomous_work`, `unresolved_containment_failure`) |
| 5 | Authority commit | `checkElmCompletionAuthority` (real Elm kernel) → `completion_authority` authorized/withheld, then `setTurnPhase("completed", …, "session-event-turn-complete-completed")` |
| 6 | Deferred terminal publication | `deferredCompletionBarrier` marker + `reevaluateDeferredCompletionBarrier` |
| 7 | Background result continuation | `background-notify-coordinator.ts` → runtime-control `completion_continuation_control` continuation prompt |
| 8 | Authority marker publication | `promoteCompletionAuthorityMarker` (publishes `isAuthoritativelyCompletedResult:true` **after** the C10 commit) |
| 9 | Presentation persistence | `MessageStateHandler.addMessages` / host message store (upsert by `ts`) |
| 10 | Historical transcript conversion | `sdkMessagesToClineMessages` / `finalizePersistedToolUse` / `sdkMessagesToDisplayClineMessages` |
| 11 | User-visible completion rendering | `webview-ui/src/components/chat/terminalReportFraming.ts` (primary authority = the per-row marker) |

## 2. The composition that decides cardinality

The finalization (3) happens at the completion tool's `content_end` — i.e. **before** any
authority decision (4)(5). That is deliberate: the row is published, but the *terminal
authority* is withheld. Cardinality is therefore decided by two later, independent steps:

* the C10 commit republishes the surviving row with the authority marker (8);
* the superseded proposal is **demoted to `say:"text"`** with its content and identity
  conserved — not deleted.

Reopening re-derives the same distinction from the persisted transcript: a completion whose
tool result is followed by a runtime-control `completion_continuation_control` record inside
the same episode (`isCompletionToolHeld`) is HELD and gets **no** marker; everything else is
treated as authoritative (`finalizePersistedToolUse(..., isAuthoritativeCompletion)`).

## 3. Why the incident shape is conserved

The incident persisted a real continuation (the pending prompt was admitted and a successor
request ran). The restoration reader therefore has the attribution input it needs and
classifies report A as held.

Executed (real kernel, real coordinator, real translator, real reducer, real restoration,
real framing predicate):

```
[EAC-06] E01 COMPLETION_PROPOSALS=2 AUTHORITY_COMMITS=1 COMPLETION_PUBLICATIONS=2
              AUTHORITATIVE_VISIBLE_REPORTS=1 HYDRATED_AUTHORITATIVE_REPORTS=1
              HYDRATED_FRAMED_REPORTS=1 supersededConserved=true
              hydratedRows=[{marker:false,"Report A (terminal"},{marker:true,"Report B (final co"}]
```

## 4. The residual shape that IS amplified (independent of this incident)

When a completion is held and **no** continuation record is persisted, the restoration reader
has no attribution input and defaults to authoritative. Already pinned at ENTRY_HEAD by
`execution-authority-convergence02a…`:

```
[EAC-02A] R02  AUTHORIZED_COMPLETION_EFFECTS=1 RENDERED_SUCCESS_CARDS=1 HYDRATED_SUCCESS_CARDS=2 PUBLISHED_RUNTIME_CONTROLS=0
[EAC-02A] R02-D (same, hold record present)                HYDRATED_SUCCESS_CARDS=1
[EAC-02A] R03  two holds then authorize                     HYDRATED_SUCCESS_CARDS=3
```

R02 vs R02-D is the causal discriminator: the ONLY difference is the persisted hold record.
This violates I07 for that shape. It is **not** the incident's shape and is not repaired here
(see §5).

## 5. Scope decision

The incident's claim is reclassified (`TERMINAL_PUBLICATION_DEFECT_RECLASSIFIED`). The residual
shape is a genuine, reproducible I07 violation with an established discriminator and an
existing pinned witness, but repairing it requires introducing a persisted hold record on
**every** hold path — a persistence-contract change outside this ACT's established incident
cause. Recommended successor: `ACT-CLINEMM-EAC-07-HELD-HOLD-RECORD-PERSISTENCE-01`.
No production behaviour was changed by EAC-06.
