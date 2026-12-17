# VCC-03I-R — Completion-intent conservation repair (bounded causal repair)

ACT_ID=ACT-CLINEMM-VCC-03I-R-COMPLETION-INTENT-CONSERVATION-REPAIR-01
EPIC=EPIC-CLINEMM-VTK-COMPLETION-CONVERGENCE-01
PRIMARY_PURPOSE=BOUNDED_CAUSAL_REPAIR
TERMINAL_DISPOSITION=D1 VCC03IR_COMPLETION_INTENT_REPAIR_SOURCE_QUALIFIED

## 1. W0 — entry state, toolchain, protected objects

- branch `main`; ENTRY_HEAD=`875b07b263f00a7aa8ea5a63f3e84e262a4e5383`;
  ENTRY_TREE=`0f56ab5bb9f8676a357d4bdcafaa3ba0942ca676`; tracked/index clean, no
  untracked paths at entry.
- Accepted predecessor `319e33914dc9a43686130ea79794153832a91648`
  (tree `14b31fb2d4e4d80100487a323a5dc7e00b852b2b`): NOT a merge-base ancestor of
  ENTRY_HEAD. It is a SIBLING VCC-03I commit; `git diff --name-only 319e339 HEAD`
  lists exactly 14 VTK-07 evidence/formal-verification paths and ZERO paths under
  `apps/vscode/src/sdk`, so the completion-authority closure is identical. No
  reset was performed.
- Protected stashes conserved by object identity (no pop/apply/drop/reset):
  `cb839fdfc7e47df720c924c98b9ec6a744b0226d` and
  `7e501263a5a52a1793458e4d273ab29f9622461d` (`git stash list` before/after
  identical: `stash@{0}: On main: daf01-wip`, `stash@{1}: WIP on main: b2bf0c6c1`).
- Toolchain: bun 1.3.14 (`/opt/homebrew/bin/bun`), node v26.0.0. Invocation PATH
  enforces `/opt/homebrew/bin` (the incumbent hook needs `bunx`).
- INCIDENT_ARCHIVE_SHA256: not re-verified in this run (the archive is outside the
  repository; no claim is made about it). HISTORICAL_INCIDENT_REPAIR=NOT_CLAIMED.

### Rediscovered source (current line numbers, ENTRY_HEAD)

| Seam | Location |
| --- | --- |
| promotion target field | `pendingCompletionAuthorityRow` L1349 |
| deferred barrier marker type | `DeferredCompletionBarrier` L1148 |
| deferred barrier field | `deferredCompletionBarrier` L1185 |
| supersession bookkeeping | `supersededCompletionAuthorityRows` L1493; `retainCompletionAuthorityTarget` L2569 |
| promotion seam | `promoteCompletionAuthorityMarker` L2347 (`published = pendingCompletionAuthorityRow`, clear L2366) |
| superseded demotion | `demoteSupersededCompletionAuthorityRows` L2504 |
| TODC retained payload | `acceptedCompletionRowBeforeDeferralFilter` L5652; retain L5830 / L5861 |
| turn-scoped clearing (C9C10CDAP01) | `pending_prompt_submitted` L5393 (`pendingCompletionAuthorityRow = undefined`), L5397 (superseded rows = []) |
| deferred commit | `reevaluateDeferredCompletionBarrier` L3075 → release L3817 → commit L3914 → promote L4043 |
| immediate commit | L7004 → promote L7024 |

## 2. W1 — strict RED (before any production edit)

Witness: `apps/vscode/src/sdk/__tests__/completion-intent-conservation-vcc03ir.strict.test.ts`
(real coordinator / translator / Elm kernel / turn-state tracker / webview reducer;
controlled notify+pending-prompt boundary and precondition inputs).

Command (cwd `apps/vscode`):
`bun x vitest run --config vitest.config.ts src/sdk/__tests__/completion-intent-conservation-vcc03ir.strict.test.ts`

Observed RED (pre-repair, exit 1): R01 passed; R02 passed every PRE-PROMOTION
prerequisite (one represented submission, genuine BCB hold at
`session-event-bcb-hold-resumable`, marker live, continuation without a second
submission, ELM `authorize:no_hold_reasons`, phase `completed`,
`AUTHORITATIVE_COMPLETION_COMMITMENTS=1`, `markerLive=false`) and failed exactly
at:

```
AssertionError: expected undefined to be true // Object.is equality
 ❯ .../completion-intent-conservation-vcc03ir.strict.test.ts:395:54
    395|   expect(original?.isAuthoritativelyCompletedResult).toBe(true)
```

i.e. the authorized deferred commit promoted NOTHING — the original candidate row
kept its text and carried no authoritative marker.

### Necessity / ablation (disposable, uncommitted, restored)

Intervention: a one-line disposable edit of
`sdk-session-event-coordinator.ts` commenting out ONLY the turn-boundary target
loss (`this.pendingCompletionAuthorityRow = undefined` at the
`pending_prompt_submitted` handler), holding the whole event sequence, validity
and authority inputs fixed. Result: the SAME strict witness went 2/2 GREEN (R02
promoted the ORIGINAL candidate `ts=1` authoritatively) — so the target loss at
that single transition is the causal necessity, not a co-factor. The edit was
restored immediately and `git diff` over the production file was empty before
the real repair (`git diff --stat` produced no output).

## 3. W2 — the smallest causal repair (production semantic delta)

File: `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` (only production file).

1. `DeferredCompletionBarrier` gains an optional `readonly completionAuthorityRow?: ClineMessage`
   — the exact accepted completion payload the barrier OWNS while the completion
   is deferred. Ownership is the marker's identity triple
   `{sessionId, taskId, epoch}`, so the candidate's lifetime IS the barrier's
   lifetime (cleared with the barrier, survives the continuation the barrier
   spans, absent on candidate-less barrier branches).
2. `heldCompletionAuthorityRowField(fallback?)` / `withoutCompletionAuthorityRow(barrier)`
   helpers: the marker carries the CURRENT turn's promotion target, falling back
   to a candidate the live marker already owns (only when the marker identity
   matched). Returns `{}` when there is no candidate.
3. All six marker-registration sites capture the field: BCB hold (~L6413),
   Elm withhold at immediate commit (~L6954), unrecoverable-settled hold
   (~L7036), containment-failure hold at immediate commit (~L7055), and the two
   deferred re-registrations after an Elm withhold / containment failure
   (~L3898, ~L3934) which KEEP the candidate they already own (`marker.completionAuthorityRow`).
4. `retainCompletionAuthorityTarget(row)` preserves incumbent SUPERSESSION: a
   fresh candidate with a DIFFERENT `ts` moves the marker's older candidate into
   `supersededCompletionAuthorityRows` and releases it from the marker (same
   `ts` is the same attempt, never supersession). Supersession stays
   identity-based; no textual comparison exists.
5. `promoteCompletionAuthorityMarker(event, heldCompletionAuthorityRow?)`:
   `published = pendingCompletionAuthorityRow ?? heldCompletionAuthorityRow`.
   The deferred commit passes `marker.completionAuthorityRow` from the marker that
   already passed the session/task/epoch identity checks and whose release that
   commit IS.

UNCHANGED: `pending_prompt_submitted` still clears `pendingCompletionAuthorityRow`
and the supersession rows (C9C10CDAP01 turn scoping untouched); BCB and Elm hold
predicates; containment and unrecoverable-settlement commit-boundary
revalidations; the immediate commit seam; publication machinery (in-place marker
promotion, telemetry/permission stamps, superseded demotion); candidate-less
completion paths (no candidate is forced onto the marker); no receipt store,
queue, retry, provider, persistence or wire change.

Decision/effect table (observable vs structural):

| Condition | Owner key | Candidate | Effect |
| --- | --- | --- | --- |
| candidate retained at completion `content_end` (published or withheld) | current turn | row `ts` + payload | promotion target (unchanged) |
| BCB/Elm/containment/settled hold | marker {session,task,epoch} | pending target (or inherited) | marker owns the exact row; nothing published |
| continuation turn starts (`pending_prompt_submitted`) | same | turn target cleared; marker keeps its candidate | candidate survives; no promotion while marker live |
| fresh candidate retained (different `ts`) | same turn | fresh | older marker candidate → superseded; fresh wins |
| reevaluation with blockers (pending prompt / active run / unconsumed terminal result / containment) | marker | unchanged | withheld: no commit, no promotion |
| identity mismatch (session/task/epoch) | marker | discarded WITH the marker | marker cleared; no promotion ever |
| authorized deferred commit | marker released | pending target else marker candidate | one promotion emission, one authoritative row; ownership retired |
| duplicate reevaluation / late turn-complete after commit | — | none | early return; no duplicate emission |
| candidate-less completion | — | none | no marker, no promotion (unchanged) |

## 4. W3 — executable acceptance (R01..R10) on the repaired subject

Command (cwd `apps/vscode`, subject `9197c43b204519384cf51e9500f995fb5bd1664d`):
`bun x vitest run --config vitest.config.ts src/sdk/__tests__/completion-intent-conservation-vcc03ir.strict.test.ts src/sdk/__tests__/completion-intent-conservation-vcc03i.witness.test.ts`
→ 2 files, 12 tests, EXIT=0 (strict 9/9, predecessor witness 3/3 unchanged).

| ID | Status | Evidence (strict witness assertions) |
| --- | --- | --- |
| R01 | PASS | 1 submission, completed phase, 1 completed-phase transition (proxy), authoritative rows = `[original ts]`, text = REPORT, `AUTHORITATIVE_MARKER_EMISSIONS=1`, `markerLive=false`, no pending target |
| R02 | PASS (was strict RED) | pre-hold candidate + payload; BCB hold (`session-event-bcb-hold-resumable`, marker live, unpromoted); continuation without submission; ELM `authorize:no_hold_reasons`; `COMPLETION_SUBMISSIONS=1`, `CONTINUATION_DISPATCHES=1`, phase `completed`, commit-transition proxy = 1, `markerLive=false`; original row `isAuthoritativelyCompletedResult=true`, text = REPORT, single promotion emission, authoritative rows = `[original ts]`, pending target retired |
| R03 | PASS | 3 continuations + 2 withheld reevaluations (pending prompts) retain the SAME candidate: no premature promotion, no authoritative row until the final authorization, then exactly one (`[original ts]`), 1 promotion emission |
| R04 | PASS | fresh candidate with DIFFERENT content during the continuation supersedes the held one: authoritative rows = `[fresh ts]` with the fresh text; the original row keeps its text verbatim, loses the authority marker, and is classified `supersededCompletionReport=true`; 1 emission |
| R05 | PASS | held-authority reevaluations with (a) active owner run, (b) unconsumed owned terminal result, (c) pending prompt each withhold commit and promotion (`phase !== completed`, marker live, no authoritative row); after clearing the SAME retained candidate is promoted once, 1 emission, marker retired |
| R06 | PASS | epoch fence bump and task identity change each clear the foreign barrier and retire the candidate: no authoritative row, marker gone, phase not completed, 0 emissions; a later reevaluation cannot resurrect it |
| R07 | PASS | I02-R rescue (fresh submission, IDENTICAL text, new identity): fresh row promoted, original demoted (`say=text`, `supersededCompletionReport=true`, no marker) — supersession by identity, not text; `AUTHORITATIVE_MARKER_EMISSIONS=1`, commit-transition proxy = 1 |
| R08 | PASS | two duplicate `notifyAgentTurnDone` plus a late turn-complete after the commit: authoritative rows and emission count unchanged, phase stays `completed`, commit-transition proxy stays 1 |
| R09 | PASS | candidate-less turn (no completion tool): no marker, no authoritative row, 0 emissions, phase not completed; after the authorized deferred commit the held ownership is fully retired (marker absent, pending target undefined) |
| R10 | PASS | incumbent gates listed in §5 all exit 0; no safety oracle weakened (BCB/ELM holds, containment/CFD10 revalidation and identity fences untouched) |

Observations of the R02 arm (explicit oracle boundary):
- I02_SUBMISSIONS=1 (represented `submit_and_exit`), I02_CONTINUATIONS=1
  (`pending_prompt_submitted` + text-only turn).
- I02_COMPLETED_PHASE_TRANSITIONS=1 — PHASE-TRANSITION PROXY only.
- I02_AUTHORITATIVE_COMMIT_EVENTS=NOT_OBSERVED: this fixture produces no
  independently observable commit receipt/event; `AUTHORITATIVE_COMPLETION_COMMITMENTS`
  remains the named proxy.
- I02_AUTHORITATIVE_PROMOTION_EMISSIONS=1 at row identity `ts=1` (the original
  candidate, full payload conserved verbatim).
- Real tool executor, host queue scheduling, provider behaviour, history read and
  GUI rendering remain UNQUALIFIED by this witness.
- The predecessor characterization witness is immutable and was not edited; under
  the repaired source its I02 arm now shows the original row promoted and its
  I02-R arm shows the original demoted to `text` (visible terminal reports = 1).

## 5. W4 — executable gates and receipts

All commands run from `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
with `PATH=/opt/homebrew/bin:$PATH` (bun 1.3.14, node v26.0.0).

| Gate | Command | Result |
| --- | --- | --- |
| strict witness (subject) | `cd apps/vscode && bun x vitest run --config vitest.config.ts src/sdk/__tests__/completion-intent-conservation-vcc03ir.strict.test.ts` | 9 passed, EXIT=0 |
| predecessor witness (subject) | same runner, `...completion-intent-conservation-vcc03i.witness.test.ts` | 3 passed, EXIT=0 |
| BJCC-07-C1 deferred publication | `...deferred-completion-publication.bjcc07c1.connected.test.ts` | 1 passed |
| BCTL-01 | `...bcb-blocked-terminal-liveness01.bctl01.test.ts` | 13 passed |
| PCCA-01 | `...post-consumption-completion-authority01.pcca01.test.ts` | 4 passed |
| BJCC-08 bridge | `...pending-prompt-coalescence-finalization-liveness.bjcc08.c24-c-bridge.test.ts` | passed |
| C9C10CDAP01 publication | `...c9-c10-commit-driven-authority-publication01.c9c10cdap01.test.ts` | 20 passed |
| TODC-01 drain convergence | `...terminal-observation-drain-convergence01.todc01.test.ts` | 6 passed |
| EAC-08 superseded presentation | `...execution-authority-convergence08.eac08.superseded-completion-presentation.test.ts` | 4 passed |
| CPA-01 presentation authority | `...completion-presentation-authority01.cpa01.test.ts` | 14 passed |
| VCC-03N bridge config | `cd apps/vscode && bun x vitest run --config vitest.config.vcc03n.ts` | 1 passed, EXIT=0 |
| extension typecheck | `cd apps/vscode && bun run check-types` | EXIT=0 |
| repository hygiene | `bun run verify:repository-hygiene` | PASS (18311 tracked paths, 0 ephemeral root fixtures), EXIT=0 |
| whitespace | `git diff --check` | EXIT=0 |

Baseline failures: none observed on this subject. (The VCC-03N witness load
failure recorded by VCC-03I was a wrong-runner artifact; under its dedicated
config it passes.)

The changed test file was included in the extension typecheck run (no observed
typecheck exclusion gap for `src/sdk/__tests__/`).

## 6. Terminal account

```
ACT_ID=ACT-CLINEMM-VCC-03I-R-COMPLETION-INTENT-CONSERVATION-REPAIR-01
TERMINAL_DISPOSITION=D1 VCC03IR_COMPLETION_INTENT_REPAIR_SOURCE_QUALIFIED
ENTRY_HEAD / ENTRY_TREE=875b07b263f00a7aa8ea5a63f3e84e262a4e5383 / 0f56ab5bb9f8676a357d4bdcafaa3ba0942ca676
SUBJECT_HEAD / SUBJECT_TREE=9197c43b204519384cf51e9500f995fb5bd1664d / 9dad835bf75dea0b171b2fb01491462742cb0249
FINAL_HEAD / FINAL_TREE=the evidence-only closure commit above the subject (tree differs from SUBJECT_TREE only by this evidence file)
PROTECTED_STASHES_CONSERVED=cb839fdfc7e47df720c924c98b9ec6a744b0226d, 7e501263a5a52a1793458e4d273ab29f9622461d (object identity verified; stash list identical; no pop/apply/drop/reset)
INCIDENT_ARCHIVE_SHA256=NOT_RE_VERIFIED (outside repository; no claim)
PRODUCTION_SEMANTIC_DELTA=one file (apps/vscode/src/sdk/sdk-session-event-coordinator.ts): barrier-owned held completion candidate (DeferredCompletionBarrier.completionAuthorityRow), candidate inheritance at the six marker-registration sites, identity-based supersession of a held candidate on a fresh candidate retention, and the deferred commit's promotion target falling back to the releasing marker's owned candidate
CANDIDATE_OWNER / IDENTITY / VALIDITY_AUTHORITY=owner = DeferredCompletionBarrier {sessionId, taskId, epoch}; identity = completion_result row ts (materialized by message-translator.ts); validity = barrier identity match + non-supersession (retainCompletionAuthorityTarget) + ELM completion authorization at the commit seam (no textual inference)
FIRST_FAILED_TRANSITION=pending_prompt_submitted clears pendingCompletionAuthorityRow (coordinator L5393) while the candidate-less deferred barrier survives; promoteCompletionAuthorityMarker then found published===undefined
STRICT_RED=completion-intent-conservation-vcc03ir.strict.test.ts R02, AssertionError at expect(original?.isAuthoritativelyCompletedResult).toBe(true) (line 395), EXIT=1, pre-repair ENTRY_HEAD working copy
NECESSITY_ABLATION=disposable uncommitted comment-out of the pending_prompt_submitted target clearing -> same witness 2/2 GREEN; restored, production diff empty
STRICT_GREEN=subject 9197c43b204519384cf51e9500f995fb5bd1664d, strict witness 9/9 PASS EXIT=0, predecessor witness 3/3 PASS
R01..R10=PASS/PASS/PASS/PASS/PASS/PASS/PASS/PASS/PASS/PASS (see §4, §5)
I02_SUBMISSIONS / CONTINUATIONS=1 represented submission / 1 continuation
I02_COMPLETED_PHASE_TRANSITIONS=1 (phase-transition proxy)
I02_AUTHORITATIVE_COMMIT_EVENTS=NOT_OBSERVED (fixture has no independent commit receipt)
I02_AUTHORITATIVE_PROMOTION_EMISSIONS / ROW_IDENTITIES=1 emission / ts=1 (original candidate)
I02_ORIGINAL_PAYLOAD_CONSERVED=verbatim (text REPORT conserved on ts=1; no bytes changed)
INVALIDATION / SUPERSESSION / OWNER_ISOLATION / RETIREMENT=R04 fresh different-content candidate supersedes; R07 fresh identical-text candidate supersedes by identity; R06 epoch/task change retires; R09 commit retires ownership
GENUINE_BLOCKER_CONSERVATION=R05 active run, unconsumed owned terminal result and pending prompt each withhold commit/promotion
HISTORICAL_ROOT_CAUSE=UNPROVEN (no live causal join; current-source result only)
LIVE_DUPLICATE_SUBMISSION=ESTABLISHED (historical)
LIVE_DUPLICATE_AUTHORITATIVE_COMMIT=NOT_ESTABLISHED
HISTORICAL_INCIDENT_REPAIR=NOT_CLAIMED
FORMAL_PROOF_EXPANSION=NOT_EXECUTED
INSTALLED_ARTIFACT / LIVE_QUALIFICATION=NOT_EXECUTED
GATES / EXACT_SUBJECT_BINDING=see §5, bound to SUBJECT 9197c43b204519384cf51e9500f995fb5bd1664d / 9dad835bf75dea0b171b2fb01491462742cb0249
WORKTREE / INDEX / EXEMPT_PATHS=clean tracked/index at subject; no exempt VTK-05 generated directory present; one accidental editor-only file OUTSIDE the repository (/Volumes/UserData/Projects/SPbNIX/clinemm/apps/vscode/src/sdk/sdk-session-event-coordinator.ts) could not be removed because the shell has no write permission there — it is not in the repository and does not affect repository trust
ENGINEERING_DELIVERY / HOST_LEDGER_STATE=source+tests committed and evidenced; ledger attestation is the separate host-controlled step
FIRST_UNESTABLISHED_BOUNDARY=real commit receipt/event cardinality; real tool executor/queue/provider/history/GUI qualification
REOPEN_CONDITION / SUCCESSOR_AUTHORIZATION=VCC-04B authorized for the established scope (proof boundary §7); VCC-05 operator live qualification remains separate; reopen if the held candidate can be promoted after a barrier identity/supersession invalidation
```

## 7. VCC-04B proof boundary (record only; no Dafny/LemmaScript change here)

Production-owned inputs: barrier identity `{sessionId, taskId, epoch}`; the held
candidate row (`ts` + payload) owned by the barrier; the turn promotion target
(`pendingCompletionAuthorityRow`); the supersession set; the ELM authorization
decision at the commit seam; blocker predicates (pending prompt authority,
active notify, owner running, unconsumed owned terminal results, containment,
unrecoverable settled observations).

Decision and effects (source spans in §1 and §3): preserve under a
non-invalidating hold/continuation; supersede on a fresh candidate; retire on
identity mismatch; authorized promotion of the exact retained row at the deferred
commit; singular authoritative emission; idempotent retirement on duplicate
reevaluation.

Observable vs unobservable: the witness observes phase writes, marker liveness,
pending-target identity, emitted messages and reducer state; it does NOT observe
a commit receipt or provider/host scheduling. Suggested independent properties
for VCC-04B: retention under non-invalidating holds; owner isolation; no stale
promotion; exact candidate preservation; publication consistency for a required
valid candidate; singular authoritative effect per authorized epoch; idempotent
retirement. Conditional progress must state fair-processing assumptions; a local
proof is not host-scheduling proof.
