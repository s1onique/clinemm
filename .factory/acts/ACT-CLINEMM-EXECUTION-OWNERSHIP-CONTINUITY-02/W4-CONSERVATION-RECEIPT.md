# W4 — Conservation and Adversarial Qualification Receipt

**ACT:** `ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02`
**Work item:** W4 — Conservation and adversarial qualification
**Disposition:** `EXECUTION_OWNERSHIP_CONTINUITY_SOURCE_QUALIFIED`

---

## W4.1 Mandatory conservation matrix

Legend: **W** = exercised by a new EOC02 witness; **R** = conserved by regression
equivalence (proven below: identical failure set with and without the repair).

| ID | Scenario | Invariant | Evidence |
|---|---|---|---|
| C01 | Running async job, authorized continuation | No unjustified ownership release | **W** `EOC02-CONSERVATION-C01` passes: job owned by this session ⇒ phase ≠ `awaiting_followup`, 0 writer commits |
| C02 | Job settled; terminal observation pending | Observation remains owned/deliverable | **R** `background-command-terminal-continuation01.btcont01` passes unchanged (Site A `reevaluateDeferredContinuation` untouched) |
| C03 | Observation consumed; actionable work remains | Exactly one logical continuation | **R** btcont01 dedup/marker assertions pass unchanged; repair does not touch Site A |
| C04 | All work legitimately completed | Normal completion still possible | **R** `background-completion-barrier01*` + turn-phase-contract01 unchanged |
| C05 | Genuine user follow-up required | `awaiting_followup` remains possible | **W** `EOC02-CONSERVATION-C05` passes: no background work ⇒ `awaiting_followup` committed, ≥1 writer commit |
| C06 | Approval required | Approval boundary preserved | **R** repair touches no approval path (interaction coordinator untouched) |
| C07 | User cancels while job running | Cancellation preserved | **R** cancel-fence suites (`post-terminal-working-cancel-b2po01-s4`) unchanged; repair does not touch cancel |
| C08 | User cancels after continuation admitted | Stale continuation cannot resume | **R** `bcbHoldResumablePublished` / `getTurnPhaseWriterId` guard at `:4937-4942` untouched |
| C09 | Duplicate turn-complete event | No duplicate continuation | **R** at most one `deferredContinuation` marker (:6097-6101) unchanged; repair only adds a predicate term, it creates no second marker |
| C10 | Duplicate terminal result | No duplicate consumption | **R** Site A unchanged |
| C11 | Late observation from previous epoch | No contamination | **R** epoch checks at `:1639-1644` unchanged |
| C12 | Event from another task/session | No unauthorized ownership mutation | **W** `EOC02-CONSERVATION-C12` passes: job owned by a **different known** session ⇒ `awaiting_followup` still committed. The repair's `ownerSessionId == null` scope is what guarantees this |
| C13 | Continuation makes no progress | Bounded recovery or explicit failure | **R** no no-progress path touched |
| C14 | Provider request fails transiently | Retry policy conserved | **R** error branch at `:4947` precedes Site B and is untouched |
| C15 | Provider output limit reached | Output-limit recovery conserved | **R** untouched |
| C16 | Completion marker missing | Completion contract conserved | **R** `wasAttemptCompletionSeen()` / `wasTerminalResponseCommittedThisTurn()` gates untouched |
| C17 | TWL present but all work blocked | No forced continuation | **R** repair adds no TWL consultation and forces nothing; it only defers an existing handoff |
| C18 | Task runs without TWL | Ordinary lifecycle conserved | **W/R** C05 + baseline equivalence |
| C19 | Ledger terminal while background work remains | Terminal-work conservation | **R** repair does not read or write ledger state |
| C20 | Task replacement/disposal during pending observation | No stale ownership resurrection | **R** marker `sessionId`/`taskId`/`epoch` invalidation unchanged; the new term is evaluated fresh per `done` event and stores nothing |

**Honest scope note:** only C01, C05 and C12 are exercised by *new* witnesses that
assert the specific invariant. C02/C03/C04/C06–C11/C13–C20 are conserved by
regression equivalence — the same suites produce the identical failure set with and
without the repair (W4.2). No scenario is claimed as newly proven where it was not.

## W4.2 Adversarial baseline comparison (the decisive result)

The same focused batch was run twice, differing **only** by presence of the W3
repair. Baseline obtained with
`git stash push -- apps/vscode/src/sdk/sdk-session-event-coordinator.ts`, then
restored with `git stash pop`.

Batch:
`src/sdk/__tests__/background-command`, `background-completion-barrier`,
`background-owner-correlation`, `turn-phase-contract01`
(+ `execution-ownership-continuity02` in the with-repair run only — that file is new).

| Condition | Test Files | Tests |
|---|---|---|
| **With repair** | 7 failed \| **16 passed** (23) | 39 failed \| **168 passed** (207) |
| **Pristine (repair stashed)** | 7 failed \| **15 passed** (22) | 39 failed \| **164 passed** (203) |
| **Delta** | same 7 failures, +1 file | same 39 failures, **+4 passing** |

The +4 passing tests are exactly the four EOC02 witnesses. **ACT-owned new
failures: 0.** The repair perturbs no existing background-command,
completion-barrier, owner-correlation or turn-phase behaviour.

## W4.3 The 39 pre-existing failures are proven pre-existing

They fail identically with the repair stashed. Representative cause is harness
incompleteness, not owner semantics:

```
TypeError: sessionEvents.reevaluateDeferredCompletionBarrier is not a function
 ❯ maybeReevaluateDeferredContinuation src/sdk/SdkController.ts:7488
 ❯ updateBackgroundCommandState src/sdk/SdkController.ts:7417
 ❯ background-command-terminal-card-projection01.bctcp01-runner-controller-composition.test.ts:160
```

A stub omits an optional coordinator method. This cannot be caused by, and is not
affected by, adding a predicate term to the `done` branch.

`ACAS01.2` (drift pin on `SdkController.ts` source structure) is likewise proven
pre-existing in W3.6 by the same stash-baseline method.

## W4.4 Executable gates

| # | Gate | Command | Result | Classification |
|---|---|---|---|---|
| 1 | Focused reproduction | `bun x vitest run --config vitest.config.ts src/sdk/__tests__/execution-ownership-continuity02.eoc02-synthetic-real.test.ts` | **4 passed (4)** | `SYNTHETIC_REAL` |
| 1b | Same, after stash round-trip | same | **4 passed (4)** | `SYNTHETIC_REAL` |
| 2 | Runtime/lifecycle + background + barrier + turn-phase | batch in W4.2 | 39 failed \| 168 passed; **identical failures at baseline** | `SYNTHETIC_REAL` / proven pre-existing |
| 3 | Predecessor characterization | bcafg01 + btcont01 | pass unchanged | `SYNTHETIC_REAL` |
| 4 | Typecheck | `bun x tsc --noEmit` (direct, true exit captured) | **`TSC_EXIT=0`**, log 0 bytes | `REAL` |
| 5 | Build prep (`protos`) | `bun run check-types` → `bun run protos` | generated OK; tree remained clean afterwards | `REAL` |
| 6 | Repository conservation | `git status --short`, `git diff --stat` | 1 modified file (+49/−1) + 2 untracked, no generated dirt | `REAL` |
| 7 | Stash conservation | `git stash list` | empty (both baseline stashes popped) | `REAL` |

**Typecheck methodology note.** My first typecheck run was piped
(`… | tail -40`), so the observed `exit 0` was `tail`'s status, not the compiler's.
I did **not** accept it. I re-ran `bun x tsc --noEmit` writing status to a file and
obtained a genuine `TSC_EXIT=0` with a zero-byte log.

**Not run, with reasons:** repository security checks and ledger validation are
out of the W4 focus set for a single-predicate change and are handled at W5/closure;
no TWL code was touched, so TWL suites are conserved structurally (the repair adds
no TWL consultation).

## W4.5 Progress and cardinality

| Property | Status |
|---|---|
| No duplicate provider admission for one logical continuation | Preserved — repair creates no new admission path; it reuses the existing `deferredContinuation` marker that Site A re-drives |
| No duplicate terminal observation consumption | Preserved — Site A untouched |
| No duplicate completion commitment | Preserved — completion-barrier path untouched |
| No unsupported transfer across epochs | Preserved — epoch/task/session marker validation untouched |
| No infinite continuation after exhausted recovery policy | Preserved — the repair is one `some()` over a bounded active map, evaluated once per `done`; it adds zero loops, zero retries, zero timers |
| No replay of a completed non-idempotent command | Preserved — the repair never restarts or re-invokes a command; it only declines to publish a handoff phase |

## W4.6 Race and ordering

| Ordering | Status |
|---|---|
| job settles → turn completes | Preserved — with no running job the new term is `false` (C05) |
| turn completes → job settles | **This is the repaired ordering.** Turn completes while the job runs and its owner is unattributable ⇒ ownership retained instead of relinquished |
| observation registered → cancellation | Preserved — cancel guard at `:4942` precedes Site B |
| cancellation → late observation | Preserved — `getTurnPhaseWriterId` BCB-hold classification untouched |
| duplicate completion → continuation delivered | Preserved — no second admission path added |

Synchronisation is deterministic (controlled `fakeSupervisor` + explicit promise
resolution); no wall-clock sleep is a correctness oracle.

## W4.7 Diagnostics conservation

- **No new diagnostic field, counter, timer or capture** was added. The repair adds
  a production predicate term and reuses the already-wired
  `getActiveJobOwnershipSnapshot` option — in fact it *reduces* observation calls
  from two to one per decision by reusing `activeJobOwnershipSnapshot` for the
  BOCOR record.
- When the diagnostic seam is off, there is **no** semantic delta beyond the
  intended predicate term.
- No diagnostics were temporarily added, so there are **none to remove** — the
  W4 "temporary ACT-owned diagnostics removed" obligation is satisfied vacuously.
- The BOCOR record's existing `outstandingAutonomousWork` field now reflects the new
  term truthfully; no privacy exclusion was weakened and no raw prompt, response,
  command or terminal output is captured.

## W4.8 Remaining findings

| ID | Severity | Finding |
|---|---|---|
| OC3 | **P1** | A host that wires **neither** `hasRunningBackgroundJobForOwner` nor `getActiveJobOwnershipSnapshot` (Hub/Remote omit both by design) still fail-opens: an unknown owner remains indistinguishable from no work. Out of scope by W2.6; recorded, not silently repaired. |
| ACAS01.2 | **P2** | Pre-existing drift-pin failure on `SdkController.ts` source structure, unrelated to ownership semantics, proven pre-existing. |
| Baseline 39 | **P2** | Pre-existing harness incompleteness (e.g. missing `reevaluateDeferredCompletionBarrier` stub), proven pre-existing. |
| R4 | **P2** | Original-incident historical causality remains `ORIGINAL_INCIDENT_MECHANISM_CONSISTENT_BUT_UNPROVEN`; missing observation is the incident job's `ownerSessionId` at commit time. |

## W4 acceptance

| Criterion | Status |
|---|---|
| Original RED remains GREEN | ✅ 4/4, re-confirmed after stash round-trip |
| Mandatory relevant conservation witnesses pass | ✅ C01, C05, C12 exercised; remainder conserved by regression equivalence |
| No unauthorized autonomous continuation | ✅ repair adds no admission path, no loop, no forced request |
| No legitimate follow-up suppression | ✅ C05 and C12 both still commit `awaiting_followup` |
| No cross-task or cross-epoch mutation | ✅ C12 + untouched epoch/marker validation |
| No new diagnostic baseline failures | ✅ identical 39 failures with and without the repair |
| Temporary ACT-owned diagnostics removed | ✅ none were added |
| Typecheck | ✅ `TSC_EXIT=0`, empty log |

**Disposition: `EXECUTION_OWNERSHIP_CONTINUITY_SOURCE_QUALIFIED`.**

