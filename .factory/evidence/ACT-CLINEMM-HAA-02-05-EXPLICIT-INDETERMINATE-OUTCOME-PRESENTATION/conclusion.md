# ACT-CLINEMM-HAA-02-05 — Conclusion (W4)

## Disposition
`D1 HAA02_05_EXPLICIT_INDETERMINATE_OUTCOME_PRESENTATION_SOURCE_QUALIFIED`

Classification: **NEW_CORRECTNESS_CAPABILITY** — strictly for the delivered read-only presentation behaviour.
It adds NO effect knowledge, NO durable admission, NO containment enforcement and NO execution authority.

## What was actually delivered
A persisted historical command occurrence whose matching result is ABSENT from the selected persisted transcript
now renders the explicit, fact-limited status **"No recorded result — outcome unknown"** in its existing status
slot, instead of the unsupported "Completed". A matched result, an observed EMPTY result and a reported ERROR keep
their original presentation; a live/pending streaming row keeps "Pending"; an unavailable transcript invents nothing.

## Strongest executed observations
1. Baseline RED at the REAL consumer (`ChatRowContent` + `CommandOutputRow`, jsdom): the unmatched row rendered
   exactly `"Cline wants to execute this command:Completed```shell\necho delta\n```"` — no distinction at all.
2. After the bounded delta at the same consumer: the same fixture renders
   `"Cline wants to execute this command:No recorded result — outcome unknown```shell\necho delta\n```"`.
3. At the projection seam (real FileSessionService writer → persisted `messages.json` → LocalRuntimeHost reader →
   SdkTaskHistory → `sdkMessagesToClineMessages`), the presence/absence distinction is positively established by
   the `tool_use_id` linkage; the marker is stamped only on unmatched `say:"command"` rows and appears nowhere in
   the persisted bytes.

## HAA-02 status (honest)
- `HAA01_I3` = **PARTIAL** (unchanged).
- `HAA02_A1_A2_A3` = **unchanged / not upgraded** (A1 admission gap, A2 result-delivery gap, A3
  partial/indeterminate-effect gap remain open).
- `HAA02_A4` = inherited qualified readback scope **plus** this ACT's presentation qualification at the selected
  consumer (one persisted historical command row).
- `DURABLE_ADMISSION=NOT_ESTABLISHED`, `EXTERNAL_EFFECT_STATUS=NOT_ESTABLISHED`,
  `RETRY_AUTHORITY=NOT_ESTABLISHED_OR_OUT_OF_SCOPE`, `RECOVERY_IMPLEMENTATION=NONE`,
  `RESTART_OR_CRASH_DURABILITY=NOT_QUALIFIED`, `FORMAL_VERIFICATION_EXECUTION=NOT_EXECUTED`,
  `LIVE_QUALIFICATION=NOT_EXECUTED`.

## Representation / attribution limits
- Attribution is per-row and derived solely from the persisted `tool_use_id` match; `ClineMessage` still carries no
  occurrence id, so the annotation cannot name an occurrence identity nor be correlated across surfaces.
- Non-command `say:"tool"` rows have no result surface (matched and unmatched project identically) — excluded.
- The selected history route cannot confirm live work for a persisted non-terminal status; the marker therefore
  states only the evidence fact.
- Accessibility observation is rendered DOM text; no screen-reader/visual audit was performed.

## Recommended next decision (NOT authorized)
One bounded future ACT could extend the same evidence-preserving distinction to `say:"tool"` rows only if a result
surface is introduced there (it does not exist today), or qualify the webview control consumer of
`completion_result` (Start New Task) by execution. Neither is authorized by this ACT.

## Residual review
- P0: none. P1: none. P2 (non-blocking): the selected `finalTurnCompleted`/`buttonConfig`/`filterVisibleMessages`
  consumers were source-read, not executed; the em-dash wording is a presentation choice that may be re-worded
  without semantic change.

## Reopen condition
Reopen if the selected projection (`flushUnmatchedToolUses`, matched branch), the `ClineMessage` presentation
flags, or the `CommandOutputRow` status precedence change, or if a separate ACT authorizes durable admission
evidence, occurrence-identity qualification on the runtime producer, or a broader evidence-unavailable surface.
