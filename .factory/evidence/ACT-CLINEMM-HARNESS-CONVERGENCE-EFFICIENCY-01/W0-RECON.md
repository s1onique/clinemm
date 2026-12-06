# HCE-01 / W0 — Recon and evidence preservation

## Entry identity

- **ENTRY_HEAD:** `0c414c602c9e8e1e25cbd4b14c6047f7b3de0c26` (branch `main`, clean working tree).
- Installed artifact identity root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-second`.
- MC-02 parent session (NOT resumed): `1796565898843_8rc28` under
  `/Volumes/UserData/Users/chistyakov/.vscodium-clinemm4/cline-data/sessions/1796565898843_8rc28/`.

## MC-02 incident evidence classification (available vs unavailable)

Session metadata (`1796565898843_8rc28.json`):

- **AVAILABLE:** `metadata.totalCost = 28.804835699999995` (displayed runtime-accounted cost).
- **AVAILABLE:** `metadata.aggregatedAgentsCost = 27.78763787999999`; `usage` /
  `aggregateUsage` block (`totalCost 27.78763787999999`, inputTokens 453425554,
  outputTokens 297455, cacheReadTokens 452487393, cacheWriteTokens 0).
- **AVAILABLE:** provider `minimax`, model `MiniMax-M3`, `status: idle` (session never
  resumed by this investigation), checkpoint refs (`a431d90…` stash, `ad6cf12…` commit).
- **AVAILABLE:** full transcript `…messages.json` — 2539 messages (1390 user / 1149
  assistant), 3.9 MB; 462 occurrences of `command_status` / completion-continuation /
  terminal-result vocabulary.
- **AVAILABLE:** `…compaction.json` (125 KB).

- **UNAVAILABLE / UNRECONCILED:** the two retained experimental trials' $0.070194 figure is
  present in the transcript corpus (`0.070194`) but there is **no separate incident-bundle
  export** under `.factory/evidence/` for MC-02 (no `MC-02`/`MC02` directory), so the two
  trials cannot be isolated as their own sealed artifacts from this checkout.
- **UNAVAILABLE:** no per-turn provider-token attribution that isolates *completion-drain*
  expenditure from other inference. The displayed cost is aggregate; the prompt explicitly
  forbids inferring the whole difference was completion draining.
- **NOT LOCATED:** the literal transaction/error token `2056` with surrounding context did
  not surface in a direct transcript scan (the allowance-exhaustion error is reported by the
  ACT, not independently verifiable from the retained transcript data here).

Conclusion: current abandoned evidence is **sufficient to characterize the incident shape**
(aggregate cost, TWL terminal, repeated terminal-result consumption vocabulary) but
**insufficient to attribute a dollar amount specifically to completion draining**. Current-
source reproduction (W1) is therefore the primary witness; historical attribution is
disclosed separately.

## Production seams (real paths, with citations)

1. **CommandJobManager terminal results** — `apps/vscode/src/sdk/command-job-manager.ts`:
   heavy terminal FIFO cap `MAX_TERMINAL_JOBS = 128` (`:1141`), `maxTerminalJobs`
   (`:1608`); evicted read returns `null` truthfully (`:4094`).

2. **BackgroundNotifyCoordinator** — `apps/vscode/src/sdk/background-notify-coordinator.ts`
   (owns markers, held results, non-notify observations, receipts).

3. **Canonical `command_status` observation** — `apps/vscode/src/sdk/command-status-tool.ts`:
   manager snapshot (`:406`), Path B resolve (`:620`), Path C non-notify drain (`:663`),
   Path C' containment drain (`:699`), evicted-receipt / capacity-drop receipt paths
   (`:447`, `:487`).

4. **Primary & secondary observation receipts** — `background-notify-coordinator.ts`:
   `MAX_TERMINAL_RECEIPTS = 128` (`:76`), `MAX_CAPACITY_DROPPED_RECEIPTS = 128` (`:94`),
   `MAX_OBSERVATION_CAPACITY = 256` (`:110`), `recordTerminalReceipt` (`:2843`),
   `consumeTerminalReceipt` (`:3117`).

5. **Held and reserved terminal-result representations** —
   `unconsumedTerminalCountForOwner` (`:2574`, sums live markers + held results +
   non-notify observations), `unconsumedOwnedTerminalJobIdsForOwner` (`:2613`),
   `activeNotifyCountForOwner` (`:2537`), `hasActiveNotify` (`:3282`),
   `resolveObligation` (`:4024`).

6. **Completion barrier & continuation generation** — `apps/vscode/src/sdk/SdkController.ts`:
   `getUnconsumedOwnedTerminalResultCount` (`:3384`), `getUnconsumedOwnedTerminalJobIds`
   (`:3399`), `enqueueCompletionContinuation` builder (`:996–1130` which formats the prompt
   at `:1092` and sends at `:1110`); `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`:
   `enqueueCompletionContinuationIfHeld` (`:3647`) fired fire-and-forget at `:2997`.

7. **Held-set progress policy** — kernel classifier consumed at
   `sdk-session-event-coordinator.ts` (`:3826–3920`, `stalled_no_progress` at `:3918`);
   reference matrix `apps/vscode/src/sdk/__tests__/completion-continuation-held-set-progress-reference.cchsp01.test.ts`.

8. **Completion notice truncation** — `background-notify-coordinator.ts`:
   `COMPLETION_CONTINUATION_PROMPT_MAX_BYTES = 2048` (`:475`), `[+N more]` truncation of the
   held-jobId list (`:676–679`); wake prompt `NOTIFY_WAKE_PROMPT_MAX_BYTES = 8192` (`:51`).

9. **Existing enumeration / batch-observation capabilities** —
   `unconsumedOwnedTerminalJobIdsForOwner` (list-form enumeration, `:2613`) and
   `diagnosticObservationCapacitySnapshot` exist. **`command_status` is single-job only**
   (`inputSchema` requires one `jobId`, `command-status-tool.ts:258–272`): there is **no
   batch-observation tool**. Enumeration is aggregate; per-result disposition requires one
   tool call per jobId.

## Preserved prior invariants (must not regress)

- CHRP-01 parked-result settlement: `apps/vscode/src/sdk/__tests__/completion-held-result-progress01.chrp01.test.ts`.
- Observation-capacity admission (HTEC02): `MAX_OBSERVATION_CAPACITY = 256`, secondary store
  append-only with in-place refresh (`background-notify-coordinator.ts:2907–2950`).
- Completion barrier conservation + NoProgress (`bcb01*`, `cchsp0*`, `ccslt01`, `ccsrl01` suites).
- Running-owner protection (`hasRunningBackgroundJobForOwner`), outstanding-result
  protection, exact identity, duplicate idempotence, foreign/stale exclusion.
