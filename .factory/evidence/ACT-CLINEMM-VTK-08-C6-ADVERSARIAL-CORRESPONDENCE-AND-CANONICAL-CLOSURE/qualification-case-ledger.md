# ACT-CLINEMM-VTK-08-C6 — qualification case ledger (CP01-CP12 + B01-B04)

EVIDENCE_CLASS=SYNTHETIC_REAL/REAL_PRODUCTION_SEAM + FORMAL/STRUCTURAL (offline; NOT LIVE)

## C6 real-seam witness (NEW, executed)

apps/vscode/src/sdk/__tests__/vtk08c6.adversarial-correspondence.witness.test.ts
vitest run (apps/vscode): 9 passed / 0 failed, exit 0
  logs/w1-vtk08c6-witness.log (first 5 cases, 5/5 PASS after one bounded harness
  assertion fix: the root obligation is still outstanding after the child verify)
  logs/w2-vtk08c6-witness.log (9 cases, 9/9 PASS)
  logs/w2b-vtk08c6-witness.log (11 cases incl. CP11c/CP11d, 11/11 PASS, exit 0)

| Case | What it establishes | Subcase |
| --- | --- | --- |
| B01 | at the release boundary the ledger is already frozen (status != initialized); post-release registration / qualification / invalidation / re-evaluation are each REFUSED with terminal_ledger_frozen; revision, frozen mandatory domain, verified count and item set are identical | B01 |
| B03 | deferred path: guards hold with ZERO completed-phase writes (incl. a re-evaluation while blocked); after genuine settlement + the production drain trigger exactly ONE completed phase at writer session-event-turn-complete-completed; repeated evaluation does not commit twice | B03, CP01, CP12 |
| B02/CP09 | a foreign owner's terminal obligation does not hold the local owner; a local consume cannot settle the foreign obligation; a foreign consume cannot settle the local obligation; the matched local consume drains it | B02, CP09 |
| CP04 | a REAL missing external artifact cannot qualify the item (verdict not verified, obligation stays mandatory outstanding, gate holds); the accepted-current control releases | CP04 |
| CP08 | two real owned observations: count=2, ids=[a,b] for the same owner; partial settlement leaves exactly [b]; duplicate settlement does not drift; a foreign consume does nothing; final settlement empties the local set and the foreign obligation is untouched | CP08 |
| CP10 | the held candidate survives two legitimate re-evaluations with zero writes and reaches admission once after the rightful settlement | CP10 |
| CP10b | the REAL fence producer (MessageIdMinter.bumpEpoch) supersedes the held candidate: the re-evaluation drops it with zero writes and a later settlement cannot commit it | CP10 (stale candidate) |
| CP11a | owner-running holds; unknown prompt authority holds; positive pending prompts hold — each with ZERO completed-phase writes; with all three cleared the SAME target succeeds once at the production writer | CP11 |
| CP11c | an unresolved containment failure for the ACTIVE owner holds the deferred commit with zero completed-phase writes; once the SAME failure is attributed to a FOREIGN owner the local target commits once | CP11 (containment) |
| CP11d | a REAL pending-prompt fact through the production Elm-authority queue makes the production-selected compiled Elm decision WITHHOLD the deferred commit (zero completed-phase writes); retiring the prompt through the same queue lets the SAME target commit once | CP11 (Elm hold) |
| CP11b | a REAL launched background job (MessageTranslatorState.recordLaunchedBackgroundJob) with a REAL registry marker holds the deferred commit with zero completed-phase writes; the wake-delivered suppression also holds it | CP11 (per-job) |

## Inherited C4/C3/C2 coverage (preserved, re-verified in G03)

CP01 (eligible deferred commit, distinct from the C4 immediate writer HJ02), CP02 (genuine
mandatory outstanding, real TWL policy refusal), CP03 (real current qualification removes
the blocker and the same caller releases), CP05 (required observation outstanding: downstream
denies and upstream holds), CP06 (receipt/delivery != settlement; production-selected compiled
Elm authority decides; audit sink), CP07 (both orders), CP12 (authentic release -> events ->
adapter -> routing -> deferred commit; mismatched session envelope -> 0 commits; F03 identity).

## Honest residual of G06 (NOT_ESTABLISHED in this run)

- CP11: the containment guard (CP11c) and the Elm-hold path (CP11d) ARE executed; exact
  incumbent PRECEDENCE across ALL guards is still observed only pairwise, not as a total
  order. The Elm FAILURE decision (kernel unavailable) is not exercised here.
- CP11 per-job isolation: with a LIVE notify marker the aggregate activeNotifyCount also
  reports 1, so the per-job disjunct is NOT independently isolated by that fixture; the
  case records this honestly rather than claiming independence (a dispatch-requested,
  ack-pending job without a live marker would isolate it and was not executed).
- CP04: only the MISSING-EXTERNAL dimension was varied in C6; wrong-oracle / wrong-subject /
  wrong-contract / dependency invalidation remain covered by the model (T02) and the
  inherited DEV-03 controls, not by a new C6 real-seam case.
- CP09: the optional/unrelated TWL item direction is inherited from C2 A04, not re-run here.

## Combined CP01-CP12 roster (executed on the entry worktree)

Command: bunx vitest run (apps/vscode) over
  vtk08c2.mandatory-work-authority.discriminator.test.ts
  vtk08c3.cross-authority.composition.witness.test.ts
  vtk08c4.authentic-handoff.production-authority.witness.test.ts
  vtk08c6.adversarial-correspondence.witness.test.ts --reporter=verbose
RESULT: Test Files 4 passed (4); Tests 29 passed (29); exit 0 (logs/g03-g06-combined-roster.log)

Roster -> case mapping
  CP01 eligible deferred commit (B03, C4 HJ02 immediate writer distinguished)
  CP02 genuine mandatory outstanding refusal (C2 A01/A02, C4 OP01, C6 CP04)
  CP03 real current qualification releases (C2 A02, C4 OP01/OP02, C6 CP04 control)
  CP04 real missing external artifact cannot qualify (C6 CP04) + inherited DEV-03/C2 A03
  CP05 required observation outstanding: upstream holds / downstream denies (C4 OP01, C6 B03)
  CP06 receipt != settlement, production compiled Elm consume decision (C4 OP04/OP04b)
  CP07 both orders (C4 OP01 work-first, OP02 observation-first)
  CP08 multiple required ids, partial/duplicate/foreign (C6 CP08)
  CP09 optional/foreign locality both directions (C6 B02/CP09, C2 A04)
  CP10 held candidate continuity + stale candidate (C6 CP10, CP10b)
  CP11 owner-running / prompt-unknown / pending-prompts (CP11a), launched-job per-job + wake suppression (CP11b), containment (CP11c), Elm hold (CP11d), C3 A05-Autonomy
  CP12 authentic release -> events -> adapter -> routing -> deferred commit, mismatched envelope negative, identity binding (C4 HJ02/HJ03/F03, C6 B01/B03, CP10b)
