# W1 — Evidence reconciliation (CURRENT 30-row canonical correspondence roster)

Entry subject: commit `25a24d3c6` (working tree admitted clean; no intervening
change discarded). Scope: reconciliation of the CURRENT canonical roster against
the SIXTEEN composed witnesses that this subject actually EXECUTES.

## 0. What was inspected (current bytes, not historical pins)

| Artifact | Location | Observed |
| --- | --- | --- |
| 30-row roster | `tools/formal-verification/gate/kernels.ts` → `TOCA_HANDOFF_CORRESPONDENCE_ROWS` | 30 rows: L01–L08, R01–R07, D01–D09, Q03–Q08 (identity roster unchanged) |
| Producer | `tools/formal-verification/verification/vtk_toca.committed-handoff.correspondence.ts` | case-derived verdicts; fails closed on empty `cases`, unpassed case, or `scope: "PARTIAL"`; separate `tsc --noEmit` and `--noFilesOnly`/listing runs |
| Acceptance validator | `tools/formal-verification/gate/vtk-qualify.ts` → `validateTocaHandoffCorrespondenceRoster` / `validateTocaHandoffGateReceipt` | requires `ROWS_NOT_ESTABLISHED=NONE`, exact ordered 30-row equality, one verdict per row, 32-hex nonce, dynamic digest bindings |
| Canonical bridge | `apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts` | 16 executed cases |
| Dafny model identity | `tools/formal-verification/verification/vtk_toca.committed-handoff-settlement.dfy` | sha256 `c9b8ec06fdb4a19551278ac799b94d03df8f32ad2fc5196b91a282c7198dd17d` = frozen `TOCA_HANDOFF_MODEL_SHA`; `dafny verify --verification-time-limit:120` → **147 verified, 0 errors** = frozen `TOCA_HANDOFF_VERIFIED=147` (re-measured: `raw/dafny-verify.log`) |

Staleness reconciliation actually performed: **no model-hash or verifier-count
reconciliation was needed and none was invented**. Model hash current, verified
count current (147 measured), bridge/config/typecheck-project digests re-bound
dynamically by the validator. The only stale thing was the witness `cases`/
`scope` bindings — that is the W2 delta.


## 1. The sixteen executed composed witnesses (fresh Vitest JSON)

`BRIDGE_TESTS_PASSED=16`, `REQUIRED_CASE_IDENTITIES=16` (`correspondence-run/correspondence.log`).

| # | Executed case identity (abbreviated) |
| --- | --- |
| 1 | `C01-C07: same-run composed witness — commit delivers the handoff, discharges J and admits exactly one completion` |
| 2 | `incident-shaped continuation: hold -> delivered continuation -> status commit -> settlement -> one completion` |
| 3 | `C08-C12: negative handoff authentication — wrong tool/error/foreign payload cannot discharge J; a re-observed valid commit settles J exactly once` |
| 4 | `L04/R01: authorized successor run settles the predecessor-owned terminal job J while a stale predecessor commitment cannot, and exactly one authoritative completion is published` |
| 5 | `L02/R04: bounded deferred-invocation eviction releases exactly the oldest registration without consuming J, and a real re-observation under a new invocation settles J exactly once` |
| 6 | `L05/R06: bounded no-progress exhaustion — the real production recovery authority spends its budget over redundant terminal observations, reaches its bounded exhaustion condition and publishes no completion` |
| 7 | `L05/R06-late: an authentic terminal-fact handoff retained at bounded recovery exhaustion is settled late through the real production commit boundary exactly once, without replenishing recovery authority or restarting autonomous provider dispatch` |
| 8 | `L05/L06/R05: authorized operator intervention after bounded recovery exhaustion … operator Resume boundary re-establishes fresh recovery authority and permitted dispatch` |
| 9 | `L05/L06/R05-queued: an autonomous continuation QUEUED BEFORE exhaustion and replayed by the host's own drain AFTER exhaustion is refused at admission with zero provider dispatches and conserved recovery authority` |
| 10 | `W1/W3 REAL SessionRuntime lifecycle: exhaustion stays authoritative after activeRuntime release … operator Resume and authorized activation remain functional` |
| 11 | `W1/W3 REAL SessionRuntime queued-before-exhaustion replay … refused with zero provider dispatches and conserved recovery authority` |
| 12 | `L07/R07 lifetime isolation: retained exhaustion survives teardown and repeated autonomous admission attempts … late stale events fabricate neither settlement nor completion` |
| 13 | `L07/R07 stale continuation of an older activation: a stale A-continuation cannot renew B's exhausted recovery authority or acquire B's authorization …` |
| 14 | `L07/R07 capture boundary (unavailable): …` |
| 15 | `L07/R07 capture boundary (capture_failed): …` |
| 16 | `L07/R07 capture boundary (throws): …` |

Classification below is derived from the ASSERTIONS each case makes (and the
production boundary it actually crosses) — never from a title or a pass count.

## 2. Per-row classification (30 rows)

COMPLETE (23): L01, L02, L03, L04, L05, L06, L07, L08, R01, R02, R03, R04, R05,
R07, D02, D04, D07, D08, D09, Q03, Q04, Q05, Q06.
PARTIAL (7): R06, D01, D03, D05, D06, Q07, Q08.
NOT_ESTABLISHED (0).


| Row | Status | Cases bound | Assertion basis / why not COMPLETE |
| --- | --- | --- | --- |
| L01 | COMPLETE | 1 | hook identity (`runtimeHook === hostHook`), committed handoff payload, conditional settlement of J |
| L02 | COMPLETE | 5 | capacity 12, exceeding evicts exactly A, evicted commit settles 0, J conserved, re-observation under B settles once |
| L03 | COMPLETE | 3, 5 | identity rejection + idempotent consumption (`commit(valid)=1` then `0`; duplicate B / late A = 0) |
| L04 | COMPLETE | 4 | request is not progress, registration never discharges, supersession conserves J, stale predecessor = 0, successor = 1 |
| L05 | COMPLETE | 6,7,8,10,12,14,15,16 | budget spent, no replenishment, exhaustion conserved across settle/refusals/teardown incl. failed diagnostic capture, only authorized intervention clears |
| L06 | COMPLETE | 6,8,9,10,11 | derived thresholds forwarded verbatim; 15 dispatches then stop; surplus never dispatched; autonomous admission refused |
| L07 | COMPLETE | 1,2,7 | singular authoritative publication (`authoritativePublications=1`) reachable once eligibility holds (incl. late settlement) |
| L08 | COMPLETE | 3,5,4 | wrong tool / isError / foreign jobId rejected; foreign obligation conserved throughout |
| R01 | COMPLETE | 4 | successor settles J once, stale predecessor rejected, one publication |
| R02 | COMPLETE | 1,5,4 | foreign K conserved while local J settles |
| R03 | COMPLETE | 3 | wrong job payload cannot settle the owed job |
| R04 | COMPLETE | 5 | eviction + re-observation + exactly-one settlement |
| R05 | COMPLETE | 6,8,9,10,11 | bounded autonomy, no budget reset, operator Resume re-establishes fresh authority |
| R06 | **PARTIAL** | 7,8 | late fact + intervention asserted; a genuine PAUSE retaining exhaustion is NOT asserted (only the completion HOLD `session-event-bcb-hold-resumable`; the witness disclaims UI-pause correspondence) |
| R07 | COMPLETE | 12,13,7 | duplicate impossible (publication cardinality 1, duplicate commits 0), stale rejected, new episode identity (new runId + fresh allowance) |
| D01 | **PARTIAL** | 1,10 | owned terminal (exit 0) + running asserted; NONZERO, CANCELLED, UNKNOWN and UNRETAINED classes NOT asserted |
| D02 | COMPLETE | 1 | registered/not-committed (`deferredCountBeforeCommit=1`, J still owed) vs valid handoff |
| D03 | **PARTIAL** | 3 | wrong tool / isError / foreign jobId asserted; MISSING FACT, WRONG INVOCATION, ABORTED and dropped-callback ablation NOT asserted |
| D04 | COMPLETE | 1,4 | same-run + successor authority, stale predecessor superseded/fenced |
| D05 | **PARTIAL** | 5,3 | capacity, eviction, re-observation asserted; duplicate REGISTRATION accumulation under the SAME invocation and a mixed-JOBS case NOT asserted |
| D06 | **PARTIAL** | 1,2 | sequential status→completion admitted; PARALLEL/BATCH ordering NOT asserted (every dispatch emits one tool call) |
| D07 | COMPLETE | 6,7,8,10 | redundant registration vs progress, exhaustion, late fact, budget, final phase / publication cardinality |
| D08 | COMPLETE | 12,13 | owner/session/task/activation/job/invocation scoping, stale+duplicate events fabricate nothing, exact affected set both ways |
| D09 | COMPLETE | 10,11,8,9,13 | autonomous re-entry refused; authorized activation / operator Resume admitted as new episode |
| Q03 | COMPLETE | 1,2,3,7 | held completion, real commit/discharge, one authoritative publication |
| Q04 | COMPLETE | 1,3,5 | L01–L03 production + callback identity + idempotency + bounded eviction/re-observation |
| Q05 | COMPLETE | 4,6,8,10 | L04–L06 production: successor fencing, truthful exhaustion, independent intervention authority |
| Q06 | COMPLETE | 1,3,7,12 | L07–L08 production: singular publication + fail-closed invalid evidence |
| Q07 | **PARTIAL** | 3,5,12 | mixed owner, no foreign discharge, no relaunch asserted; SAME-OWNER MULTI-JOB and PARALLEL-BATCH conservation NOT asserted |
| Q08 | **PARTIAL** | 1,10 | owned-terminal success + running asserted; NONZERO/CANCEL/UNKNOWN/UNRETAINED and the REAL notify/wake predicates NOT asserted (fixture substitutes them) |


## 3. The six required accounts

**(1) Recovery-cycle versus provider-dispatch granularity.** The witness asserts
the production policy OBJECT by identity, not a copy
(`f.seam.agentConfig?.executionStagnationPolicy === productionPolicy`,
`f.seam.runtimeStagnationPolicy === productionPolicy`), with
`unproductiveRoundThreshold=5`, `maxRecoveryInstructions=2`,
`maxTotalRecoveryInstructions=4`, and derives `EXHAUSTION_ROUNDS = 5*(2+1) = 15`.
Provider dispatches (`model.requests.length`), runtime iterations
(`runResult.iterations`) and corrective-instruction placement
(`stagnationInstructionCount` 0,0,1,2 then 2 forever — cycles at rounds 5 and 10,
terminal decision at 15) are asserted. The granularity correspondence holds for
THIS fixture shape only: one dispatch = one runtime iteration = one
`command_status` observation = one unproductive round. An observation-batch
dispatch (several tool calls per provider request) and a recovery cycle that does
not coincide with a dispatch are NOT exercised.

**(2) Runtime teardown and diagnostic-capture-failure conservation.** Teardown is
the REAL `SessionRuntime`: `getActiveRuntimeSnapshot` /
`getActiveRuntimeDecisionSnapshot` asserted `undefined` after the exhausted run,
and the applied exhaustion stays authoritative (autonomous continuations yield
zero provider dispatches, queued-before-exhaustion replay refused, repeated
refusals conserve `episodeRecoveryInstructions`/`runRecoveryInstructions`,
runId/status/stop reason unchanged). Cases 14–16 fault ONLY the diagnostic read
(`executionStagnationDecisionSnapshot`) with `unavailable` / `capture_failed` /
`throws`, assert the authoritative terminal outcome FIRST, assert the fault was
genuinely in effect AND genuinely invoked at the teardown boundary
(`decisionSnapshotReadFaultCalls() > 0`), and assert post-teardown conservation
with zero dispatches. Conservation does not depend on the diagnostic capture
succeeding.

**(3) Stuttering physical completion-phase writes versus logical publications.**
Case 7 counts the physical writer separately from the logical transition:
`completedWritesAtCommit === 1` at the commit boundary and
`completedWritesAfterReevaluation >= completedWritesAtCommit` after repeated
barrier re-evaluation (a re-assertion of the SAME completed phase may stutter),
while `completionCommits() === 1` and `authoritativePublications` length stays 1.
Singularity is asserted on the logical commit and the authoritative publication,
not on the physical write count. Honest limit: only case 7 asserts the
stutter-tolerant form; the other witnesses assert the exact count `1`.

**(4) Completion intent retained across late settlement without a fresh
completion request.** Case 7 issues ONE completion request before the burst
(`emitSubmitAndExit()` at the held boundary) and it is HELD
(`completionCommits()=0`, `authoritativePublications` empty, phase `resumable`
written by `session-event-bcb-hold-resumable`). After the late settlement
(`commitSettledCounts=[1]`, outstanding `[]`) the completion is admitted
(`completionCommits()=1`, `authoritativePublications=1`, phase `completed`) with
NO second completion request and NO new provider dispatch
(`model.requests.length === EXHAUSTION_ROUNDS`, runtime still aborted with
`execution_stagnation_recovery_exhausted`).

**(5) Stale activation provenance when the successor remains non-exhausted.**
Case 13 asserts the successor is NOT exhausted at the moment the stale
A-continuation is queued during B (`lastErrorAtStaleQueueTime === undefined`) and
that both the queued-during-B replay and the post-B resubmission are refused with
zero dispatches and conserved accounting (B's runId, status, stop reason, spent
instructions). Case 10 asserts the converse: after an authorized activation
whose terminal outcome is a non-exhaustion completion, incumbent autonomous
admission is PRESERVED (`dispatchedAfterCompletion === true`, requests +1,
`status === "completed"`, `lastError === undefined`).

**(6) Remaining negative-payload and batch-ordering discriminators.** Asserted
negative classes: wrong `toolName` (`run_commands`), `isError: true`, and a
payload whose `jobId` is the FOREIGN obligation — each returns 0 settled with J
still owed; a valid re-observed commit settles exactly once; a duplicate commit
returns 0. NOT asserted: missing-fact payload (absent `ok`/state record),
wrong-INVOCATION payload on the same tool, `aborted: true` payload, and the
admitted dropped-callback ablation. Batch ordering is unexercised because every
scripted dispatch emits exactly ONE tool call. These are exactly the D03 / D06
(and D05 / Q07) gaps above.
