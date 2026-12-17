# VCC-03I — Completion-intent conservation discriminator (test-only causal witness)

ACT_ID=ACT-CLINEMM-VCC-03I-COMPLETION-INTENT-CONSERVATION-01
EPIC=EPIC-CLINEMM-VTK-COMPLETION-CONVERGENCE-01
TERMINAL_DISPOSITION=D1 VCC03I_COMPLETION_INTENT_CONSERVATION_DEFECT_ESTABLISHED
PRIMARY_PURPOSE=CAUSAL_DISCRIMINATION
PRODUCTION_SEMANTIC_DELTA=ZERO (one new test witness only; no production file,
no runtime API, no wire field, no authority, no dependency, no prompt heuristic)

## 1. Source identity and frozen incident evidence

ENTRY_HEAD / ENTRY_TREE (W0): `8a2c56cefc8835483c85b7df138c63e3039393b0` /
`0b962277fe4c93bc29964ebfad50566a73b5aa32` (branch `main`, tracked/index clean;
the accepted predecessor `0cb0596ff4885af42a08a86bb7833ef8c66a31cc` is an
ancestor). Protected stashes conserved:
`cb839fdfc7e47df720c924c98b9ec6a744b0226d`, `7e501263a5a52a1793458e4d273ab29f9622461d`
(`git stash list` before/after identical; no pop/apply/drop/reset/push).

INCIDENT_ARCHIVE_SHA256_VERIFIED=6bf9de7b51dd2758847fbd65b5eab97e8bc08995cf5922f77612a2881e541664
(re-verified on the local copy in `~/Downloads`; the archive is preserved
outside the repository and never committed; no provider payload, prompt text,
report content or secret is copied into repository evidence).

INCIDENT_SOURCE_HEAD=2f20eb334e0df304f5e2046174916d670e026082
INCIDENT_SOURCE_TREE=65b5c167e3fca666f3cb246af25744b8167bd252

INCIDENT_SOURCE_RELATION: `2f20eb334` is an ancestor of ENTRY_HEAD
(`git merge-base --is-ancestor` = YES). Over the exercised completion-authority
closure — `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`,
`apps/vscode/src/sdk/message-translator.ts`,
`apps/vscode/src/sdk/completion-authority-elm-authority-runtime.ts`,
`apps/vscode/elm/completion-authority/` — `git diff 2f20eb334 HEAD` is EMPTY,
so the decision seam the witness drives is byte-identical to the installed
incident source. The intervening commits (VTK-06-C2, TANC-01-C1, VCC-03N)
touch other files only (test witnesses, qualification/gate/tsconfig). This is
still a CURRENT-SOURCE result and is not offered as proof of the historical
ordering. HISTORICAL_FIXTURE_RUN=NOT_EXECUTED (no disposable worktree needed).

## 2. Authority map (discovered at ENTRY_HEAD from source)

| Boundary | File / symbol | Identity / inputs / effect |
| --- | --- | --- |
| submit candidate | `message-translator.ts` — `submit_and_exit` / `attempt_completion` `content_end` handler → `completion_result` row | candidate identity = the materialized row's `ts`; the row is the accepted payload |
| promotion target (turn-scoped) | `sdk-session-event-coordinator.ts` `pendingCompletionAuthorityRow` (field L1349; `retainCompletionAuthorityTarget` L2551–2555; deferral retain L5817 / L5848) | holds the ClineMessage that a successful commit promotes in place (same `ts` + `isAuthoritativelyCompletedResult: true`) |
| deferred barrier marker | `deferredCompletionBarrier` `{sessionId, taskId, epoch, deferredAt, reason?}` | carries NO candidate payload — a marker that blocks publication, not a stored candidate |
| BCB hold (TS predicate) | `outstandingAutonomousWork = pendingPromptAuthorityUnknown \|\| pendingPromptsKnown>0 \|\| activeNotifyCount>0 \|\| ownerStillRunning \|\| unconsumedOwnedTerminalResults>0`; hold → `setTurnPhase("resumable", …, "session-event-bcb-hold-resumable")` | hold suppresses the originating completion; the row is retained, not published as authoritative |
| ELM decision | `checkElmCompletionAuthority` → `getElmCompletionAuthorityDecision` (real Elm kernel via `setElmAuthorityProvider`) | returns `authorize:<…>` / `withhold:<reason>`; reasons include `pending_prompt`, `active_run` |
| turn boundary | `pending_prompt_submitted` handler L5379–5400 | `messageTranslatorState.clearTurnOutcome()`, **`this.pendingCompletionAuthorityRow = undefined`** (L5390, C9C10CDAP01 "promotion target is turn-scoped"), `supersededCompletionAuthorityRows = []`, then `setTurnPhase("streaming", …, "session-event-pending-prompt-submitted")` |
| commit seam (immediate) | `promoteCompletionAuthorityMarker(event)` L7011 | promotes `pendingCompletionAuthorityRow` in place |
| commit seam (deferred) | `reevaluateDeferredCompletionBarrier` L3062 → `setTurnPhase("completed", undefined, "session-event-turn-complete-completed")` L3901 → `promoteCompletionAuthorityMarker` L3974 | same promotion seam as the immediate path |
| promotion | `promoteCompletionAuthorityMarker` L2334–2352 | `const published = this.pendingCompletionAuthorityRow; if (!published) return` — the "nothing to promote" path; records `committed` provenance either way |
| production re-evaluation trigger | `SdkController.notifyAgentTurnDone` L4133 (called L4207 after `runTurn` resolves) → flush Elm → `reevaluateDeferredCompletionBarrier()`; also `onOwnedTerminalSetDrained` L2354 and `maybeReevaluateDeferredContinuation` L8365 | the witness calls `coordinator.notifyAgentTurnDone(sessionId)` — the same production entry point |
| presentation | `webview-ui/.../terminalReportFraming.ts` `resolveTerminalReportFraming` | PRIMARY = `isAuthoritativelyCompletedResult === true`; a `say` row without the marker is NOT framed "Completed" (`pending`) |

## 3. The witness (real authority, controlled boundary)

`apps/vscode/src/sdk/__tests__/completion-intent-conservation-vcc03i.witness.test.ts`
— runner `cd apps/vscode && bun x vitest run --config vitest.config.ts <file>`.

REAL (no substitution): the Elm completion-authority kernel
(`elm/completion-authority/vendor/completion-authority.js` via
`setElmAuthorityProvider`); `SdkSessionEventCoordinator.handleSessionEvent`;
`MessageTranslatorState` / `translateSessionEvent` (materializes the
`submit_and_exit` candidate row); `TurnStateTracker` with writer-tagged
`setTurnPhase`; the webview `applyMessage` reducer.

CONTROLLED (test-wire adapters, reported explicitly): the notify / pending
prompt boundary production reads through the coordinator's own option bag
(`getPendingPromptCount`, `getActiveNotifyCount`, `hasActiveNotify`,
`getLaunchedBackgroundJobIds`, `hasRunningBackgroundJobForOwner`,
`getUnconsumedOwnedTerminalResultIds`); `sessions.setRunning` is a spy; no
provider request is issued — a "submission" is the incumbent BJCC-07-C1
representation of ONE `submit_and_exit` tool invocation (`content_start` +
`content_end` with `toolName:"submit_and_exit"`). Read-only introspection:
`markerLive()` reads the private deferred-barrier field.

### I01 — normal completion control (`[VCC-03I] I01`)

1 submission → `authorize:no_hold_reasons` → phase `completed` → 1 authoritative
commit → the ORIGINAL candidate row `ts=1` carries
`isAuthoritativelyCompletedResult: true`; `visible[0].ts === 1`.

### I02 — temporarily withheld completion + genuine notification delivery

Identical candidate content; the notify marker is live at the first submission,
then retired and one pending prompt admitted (`pendingPromptCount=1`) before the
turn completes; the continuation is the real turn-start event
`pending_prompt_submitted` and the real `notifyAgentTurnDone(sessionId)` trigger.
The continuation processes the notification and ends normally with NO second
`submit_and_exit`.

Observed (`[VCC-03I] I02`):
- after submit: phase `idle`, barrier marker not yet live, candidate row ts=1 present
- after hold: phase `resumable` (writer `session-event-bcb-hold-resumable`), barrier marker LIVE, ELM not consulted at hold (`decisionReasons: []`)
- after continuation: phase `awaiting_followup`, marker LIVE
- after `notifyAgentTurnDone`: ELM `authorize:no_hold_reasons` → phase `completed` (writer `session-event-turn-complete-completed`), marker released
- `COMPLETION_SUBMISSIONS=1`, `CONTINUATION_DISPATCHES=1`, `AUTHORITATIVE_COMPLETION_COMMITMENTS=1`, `VISIBLE_TERMINAL_REPORTS=1`
- **the original candidate row `ts=1` carries NO `isAuthoritativelyCompletedResult`** — the authorized deferred commit published no authoritative terminal report.

### I02-R — rescue arm (one fresh genuine `submit_and_exit` in the continuation)

Same stimuli + one fresh submission in the continuation turn (identical
substantive content, new tool call, row identity `ts=3`):
submissions=2, commits=1, `visible = [ {ts:1, authoritative: absent}, {ts:3, authoritative: true} ]`.
The FRESH candidate is promoted; the ORIGINAL candidate never is.

### Discriminator

I01 vs I02 differ ONLY in the legitimate continuation turn boundary
(`pending_prompt_submitted`). In I01 the candidate is promoted; in I02 the same
valid candidate, with the completion still authorized and committed
(`authorize:no_hold_reasons`, phase `completed`, 1 commit), is NOT promoted.

FIRST FAILED OR UNAVAILABLE TRANSITION:
`sdk-session-event-coordinator.ts` L5384–5390 — the `pending_prompt_submitted`
handler clears `pendingCompletionAuthorityRow` ("the promotion target is
turn-scoped"), while the deferred barrier marker (which carries NO candidate
payload) survives the turn boundary. At the deferred commit,
`promoteCompletionAuthorityMarker` L2345–2352 finds `published === undefined`
and returns without promoting, so the accepted candidate becomes unusable for
finalization/publication. A fresh model-generated submission is what produces
the authoritative "Completed" report (I02-R).

Contract-level counterexample: TODC-01-C1-A1 §W4 retains the accepted completion
payload so "an AUTHORIZED deferred commit can finalize and publish the exact
payload the model submitted", and the deferred path calls
`promoteCompletionAuthorityMarker` for exactly that purpose; the turn-scoped
clearing at `pending_prompt_submitted` defeats both for every legitimate
continuation, so the authorized completion is published without any authoritative
candidate. This is the contract conflict the ACT asked to demonstrate rather
than assume.

## 4. Incident relation (honesty boundary)

The live incident's second `submit_and_exit` (07:22:16.757) and the commit
(16.806–.808, origin `deferred_continuation`) are consistent with this
mechanism: the deferred commit publishes what the promotion target holds; after
a continuation run starts (`pending_prompt_submitted`), that target is only
re-established by a fresh submission. The live export records one authoritative
commit, not two; this result does NOT prove historical root cause (no live
causal join; export omissions 2, snapshot truncations 508, BJLA evictions 921).
LIVE_DUPLICATE_SUBMISSION=ESTABLISHED,
LIVE_DUPLICATE_AUTHORITATIVE_COMMIT=NOT_ESTABLISHED (unchanged).
The ELM `pending_prompt` withhold of 07:22:10.684 was NOT exercised here: the TS
BCB predicate (`pendingPromptsKnown>0`) held first (ELM not consulted at hold);
ELM was consulted once, at the deferred reevaluation, and returned
`authorize:no_hold_reasons`.

## 5. Gates actually executed

- focused witness: `bun x vitest run --config vitest.config.ts src/sdk/__tests__/completion-intent-conservation-vcc03i.witness.test.ts` → 3 passed (exit 0)
- incumbent: `deferred-completion-publication.bjcc07c1.connected.test.ts` PASS; `bcb-blocked-terminal-liveness01.bctl01.test.ts` PASS (13/13); `pending-prompt-coalescence-finalization-liveness.bjcc08.c24-c-bridge.test.ts` PASS; `post-consumption-completion-authority01.pcca01.test.ts` PASS
- BASELINE FAILURE (pre-existing, identity recorded): `pending-prompt-completion-convergence-vcc03n.witness.test.ts` fails to LOAD under this runner with `Cannot find package '@cline-internal/core/runtime/host/local-runtime-host'` (it needs the dedicated bridge vitest config, not `vitest.config.ts`); untouched by this ACT.
- canonical extension typecheck: `cd apps/vscode && bun run check-types` → EXIT=0

## 6. Required terminal account

```
ACT_ID=ACT-CLINEMM-VCC-03I-COMPLETION-INTENT-CONSERVATION-01
TERMINAL_DISPOSITION=D1 VCC03I_COMPLETION_INTENT_CONSERVATION_DEFECT_ESTABLISHED
ENTRY_HEAD / ENTRY_TREE=8a2c56cefc8835483c85b7df138c63e3039393b0 / 0b962277fe4c93bc29964ebfad50566a73b5aa32
SUBJECT_HEAD / SUBJECT_TREE=the single commit carrying this evidence record and the witness (reported as FINAL_HEAD in the terminal report)
FINAL_HEAD / FINAL_TREE=SUBJECT_HEAD (working tree clean after the commit)
PROTECTED_STASHES_CONSERVED=yes (cb839fdfc7e47df720c924c98b9ec6a744b0226d, 7e501263a5a52a1793458e4d273ab29f9622461d)
INCIDENT_ARCHIVE_SHA256_VERIFIED=6bf9de7b51dd2758847fbd65b5eab97e8bc08995cf5922f77612a2881e541664
INCIDENT_SOURCE_RELATION=2f20eb334 is an ancestor of ENTRY_HEAD; the completion-authority closure is byte-identical (empty diff); claim scoped to current source
HISTORICAL_FIXTURE_RUN=NOT_EXECUTED
PRODUCTION_SEMANTIC_DELTA=ZERO
EVIDENCE_CLASS=executable matched production-seam witness (real Elm kernel, real coordinator, real translator, real turn-state tracker, real webview reducer) with controlled notify/pending-prompt boundary inputs
ACTUAL_SUBMIT / BCB / ELM / COMMIT_AUTHORITY=real translator submit_and_exit content_end candidate row; real TS BCB predicate hold (writer session-event-bcb-hold-resumable); real Elm kernel consult at reevaluation (authorize:no_hold_reasons); real deferred commit + promoteCompletionAuthorityMarker
COMPLETION_CANDIDATE_OWNER / IDENTITY / VALIDITY_DEPENDENCIES=coordinator pendingCompletionAuthorityRow (turn-scoped) holding the completion_result row identity ts; validity = unchanged evidence/obligations (nothing invalidated)
I01=1 submission, authorize:no_hold_reasons, phase completed, 1 authoritative commit, original candidate promoted (authoritative=true)
I02=1 submission, BCB hold (phase resumable, marker live), continuation turn (pending_prompt_submitted), continuation ends normally with no second submission, notifyAgentTurnDone -> ELM authorize:no_hold_reasons, phase completed, 1 commit, 0 extra submissions, original candidate NOT promoted (no isAuthoritativelyCompletedResult)
I03/I04/I05/I06=NOT EXECUTED (primary pair + rescue arm decisive); I04 cardinality oracle partially covered by I02-R (2 submissions -> 1 authoritative commit)
FIRST_CANDIDATE_VALIDATION / HOLD / RETENTION=accepted at content_end; held by the BCB predicate, retained in pendingCompletionAuthorityRow; retained across the hold and released at the turn boundary
LEGITIMATE_CONTINUATION_REASON / PROMPT_RUN_JOIN=one pending prompt admitted by the notification drain (controlled boundary count); continuation turn started by the authentic pending_prompt_submitted event
INVALIDATION_OR_REVALIDATION=no invalidation; ELM revalidated and authorized at the deferred reevaluation
ORIGINAL_CANDIDATE_AT_REEVALUATION=UNAVAILABLE (pendingCompletionAuthorityRow cleared at pending_prompt_submitted; the deferred barrier marker carries no candidate)
FIRST_FAILED_OR_UNAVAILABLE_TRANSITION=pending_prompt_submitted clears pendingCompletionAuthorityRow (coordinator L5384-5390) while the candidate-less deferred barrier marker survives; promoteCompletionAuthorityMarker L2345-2352 finds published===undefined and returns
MATCHED_DISCRIMINATOR / NECESSITY=I01 vs I02 (same candidate content, only the continuation turn boundary differs): promoted vs not promoted; I02-R shows a fresh submission is what restores the authoritative report
RESCUE_ARM_IF_EXECUTED=I02-R: fresh submit_and_exit in the continuation -> fresh row ts=3 authoritative=true, original ts=1 never authoritative, 1 authoritative commit total
RUN_STARTS / RUN_COMPLETIONS / PROVIDER_REQUESTS=harness: 1 model-submit representation per arm (I01 1, I02 1, I02-R 2); 1 continuation turn dispatched in I02/I02-R; 0 provider requests (no model transport)
SUBMISSIONS / VALID_CANDIDATES / AUTHORITATIVE_COMMITS / PUBLICATIONS=I01 1/1/1/1; I02 1/1/1/1 (of which 0 authoritative); I02-R 2/2/1/1 authoritative (fresh row)
QUIESCENCE_EVIDENCE / REMAINING_QUEUE_AND_OBLIGATIONS=no pending prompts, no active notify, no unconsumed owned terminal results, no running job at reevaluation; barrier marker released; no residual debt
HISTORICAL_CAUSALITY=not established (current-source witness only); no historical repair claim
LIVE_DUPLICATE_SUBMISSION=ESTABLISHED
LIVE_DUPLICATE_AUTHORITATIVE_COMMIT=NOT_ESTABLISHED
HISTORICAL_INCIDENT_REPAIR=NOT_CLAIMED
FORMAL_PROOF_EXPANSION=NOT_EXECUTED
INSTALLED_ARTIFACT / LIVE_QUALIFICATION=NOT_EXECUTED
GATES / EXACT_SUBJECT_BINDING=focused witness PASS (3/3); incumbent BJCC-07-C1 / BCTL-01 / BJCC-08 bridge / PCCA-01 PASS; VCC-03N witness baseline load failure recorded; extension check-types EXIT=0; all run on the subject working copy
ENGINEERING_DELIVERY / HOST_LEDGER_STATE / ORACLE_BLOCKERS=witness + evidence committed; ledger attestation is the host-controlled step
REOPEN_CONDITION / SUCCESSOR_AUTHORIZATION=reopen if pendingCompletionAuthorityRow survives a legitimate continuation turn or the deferred commit promotes the original candidate without a turn-boundary re-establishment; a separate bounded repair ACT for the turn-boundary clearing / deferred promotion seam is required (not this ACT)
```

## 7. Successor boundary (record only)

Freeze-able inputs for a later VCC-04B: candidate row identity (`ts`) and owner
(`pendingCompletionAuthorityRow`), the deferred barrier marker triple
(sessionId, taskId, epoch) which carries NO candidate, the turn-boundary
clearing of the promotion target, the ELM authorization inputs at reevaluation,
and the deferred commit + promotion effect. Candidate properties: a temporary
hold must conserve the valid candidate; a continuation turn must not drop it;
substantive invalidation must still prevent stale authorization; completion
cardinality stays singular per epoch. Not modelled here; no Dafny/LemmaScript
change in this ACT.



