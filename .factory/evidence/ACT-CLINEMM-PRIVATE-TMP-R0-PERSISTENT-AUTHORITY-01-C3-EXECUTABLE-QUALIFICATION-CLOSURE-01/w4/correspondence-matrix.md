# W4 — F01–F05 <-> E01–E15 <-> M01–M14 correspondence matrix

ACT: ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C3-EXECUTABLE-QUALIFICATION-CLOSURE-01
Subject (frozen): C3_ENTRY_HEAD 2ced8f1b4f1e7da5a3cfb1337b92ff37e34e0d69, tree
341c3e07877449c4dd1825056121b7f566140c0b; production/model bytes byte-identical
after the whole campaign (see `frozenInputsSha256` in `../c3-roster.json`).

Classes: X = executed correspondence witness (REAL_PRODUCTION_SEAM with
SYNTHETIC_REAL isolated fixtures); T = theorem in the frozen Dafny model;
S = production source observation (NOT proved).

## Per-row evidence (E01–E15)

| Row | Seam | Independent expected result | Actual result | Class | F | M |
| --- | --- | --- | --- | --- | --- | --- |
| E01 | real `ClineFileStorage` (two writers) + real resolver | after B revokes, A's unrelated timed-list write keeps durable flag false and roots omit `/private/tmp` | PASS (C1 suite E01, 5/5 total) | X, S | F03 | M01 |
| E02 | real `ClineFileStorage` + resolver | unrelated update preserves `true` AND every independently committed key | PASS (C1 suite E02) | X, S | F03 | M03 |
| E03 | two real child processes, explicit barrier files, real lock | no lost update, no resurrection, both concurrent keys survive | PASS (C1 suite E03) | X, S | F03 | M02 |
| E04 | real `StateManager.flushPendingState` + real writer B | unrelated queued flush after durable revoke leaves false; later explicit enable regrants | PASS (new C3 module E04) | X, S | F03 | M03, M09 |
| E05 | real publication (`chflags uchg` on the isolated document) | both directions reject; original committed bytes preserved; cache does not claim the failed intent | PASS (C1 suite E05 both arms) | X, S | F04 | M04 |
| E06 | real `StateManager` flush + `chflags uchg` + restart + competing writer | failed enable/disable reject, bytes preserved, no replay on later unrelated flush, competing commit not rolled back, unreadable document reported unknown | PASS (new C3 module E06 x3 arms) | X, S | F04, F03 | M05, M06 |
| E07 | real `updateSettings` ingress -> awaited durable -> fresh consumer at +30d -> `buildPathAuthorityEvidence` | eligible `/private/tmp` R0 read is contained after >24h; absent payload grants nothing | PASS (new C3 module E07 x2 arms) | X | F05, F01 | M12 (NOT EXECUTED) |
| E08 | real `updateSettingsCli` protobuf presence | absent untouched; explicit false revokes; explicit true grants; unrelated key conserved; no arbitrary permanent roots; failed publication rejects | PASS (new C3 module E08 x2 arms) | X | F03, F01, F04 | M13a, M13b, M05 |
| E09 | incumbent validator + resolver + policy | strict decoder / shape / identity arms reject; valid root resolves to contained read; escape rejected | PASS_INCUMBENT (temporaryExternalPathAuthorities 64/64) + E14 strict-decode arm | X | F01 | M07, M08 |
| E10 | incumbent P05 host policy composition | persistent root does not bypass non-R0 / hard-deny | PASS_INCUMBENT (c2-production-seam P05) — containment is not final authorization | X, S | F05 (boundary) | M14 (NOT EXECUTED) |
| E11 | incumbent P06 two isolated consumers + real durable write | disable visible on next evaluation; independent timed grant still honoured | PASS_INCUMBENT (c2-production-seam P06) + E04/E14 independence arms | X | F05 | M09 |
| E12 | incumbent P07 / CORRECTION05 single-snapshot | one durable-file read per occurrence; next occurrence sees disable | PASS_INCUMBENT (c2-production-seam P07/CORRECTION05) | X | F05 | M12 (NOT EXECUTED) |
| E13 | incumbent CORRECTION01 arms + T02 class | expiry equality drops; exact 24h admits; 24h+1ms rejects; invalid/expired/non-root unchanged | PASS_INCUMBENT (c2-production-seam CORRECTION01) | X | F02 | M10, M11 |
| E14 | real `updateSettings` UI payload + independent timed row | default off; non-boolean wire value decoded to false; explicit true committed; timed row conserved and not converted | PASS (new C3 module E14) | X | F01 | M07 |
| E15 | gates | targeted suites + hygiene + typecheck on the frozen subject | repository-hygiene PASS (31988 tracked paths, exit 0); extension typecheck TSC_EXIT=0; targeted corpus 110/110 | X | — | — |

## Mutant roster (W3, isolated byte-backup cycle, exact restore verified)

| ID | Outcome | Baseline exit | Mutant exit | Restored exact |
| --- | --- | --- | --- | --- |
| M01 | KILLED | 0 | 1 | true |
| M02 | KILLED | 0 | 1 | true |
| M03 | KILLED | 0 | 1 | true |
| M04 | KILLED (unique `publishDocument` anchor) | 0 | 1 | true |
| M05 | KILLED | 0 | 1 | true |
| M06 | KILLED (full reconcile skip = retain cache + pending) | 0 | 1 | true |
| M07 | KILLED | 0 | 1 | true |
| M08 | KILLED | 0 | 1 | true |
| M09 | KILLED (faithful "ignore durable false") | 0 | 1 | true |
| M10 | KILLED (PM-RP18-EXPIRY predicate) | 0 | 1 | true |
| M11 | KILLED (C3-only ordinary 24h ceiling predicate) | 0 | 1 | true |
| M12 | NOT EXECUTED | — | — | — |
| M13a | KILLED (implicit false for omitted wire field) | 0 | 1 | true |
| M13b | KILLED (drop explicit false) | 0 | 1 | true |
| M14 | NOT EXECUTED | — | — | — |

Raw: `../w3/mutant-campaign.json`, `../w3/mutant-campaign-followup.json`.

### Honest notes on the mutant campaign

- M04's first attempt was REFUSED (target text `publish-failed` occurs twice: in
  `setBatch`'s catch and in `publishDocument`). Re-run with a unique
  `publishDocument` (`Logger.error`) anchor -> KILLED.
- M06's first attempt SURVIVED: the mutation retained the pending key but the
  SAME function also reconciled the cache, so the later unrelated flush published
  the reconciled `false` rather than replaying `true`. Discriminating the "retain
  failed intent for replay" fault requires the whole reconcile to be skipped ->
  KILLED.
- M09's first attempt SURVIVED: mutating only the projection guard is masked
  because the fixed-root identity resolution is separately gated on the flag.
  Faithful "ignore durable false" is a decoder-level mutation -> KILLED.
- M10/M12 are registered as PM-RP18-EXPIRY / PM-RP18-SNAPSHOT in
  `tools/formal-verification/verification/aa01c3c4.production-mutants.roster.ts`.
  M10 was run here by the C3 driver against the real predicate; M12 was NOT
  executed. No PM-RP18-CEILING entry exists in the incumbent roster
  (re-confirmed), so M11 was run as a C3-only isolated predicate mutation.
- Paired formal counterexamples (T) exist for M01 (F03_Incumbent_CachedOverwrite_
  Resurrects), M02/M03 (F03 sequence + `PublishRepaired`), M04 (F04 failure
  lemmas), M05/M06 (F04 replay/confirmed lemmas), M07 (IsWellFormedTrueGrant),
  M08 (MismatchedIdentity_NoFixedRoot), M09 (F05_NextOccurrence_Sees_Disable),
  M10/M11 (F02 ceiling/boundary lemmas). No formal pair is claimed for the
  host-policy-only M14 (monitor-only, non-theorem).

## Limitations / logical joins

- Rows covering composed or conservation outcomes (E07, E11, E12, E13, E15) are
  NOT automatically direct theorems: the formal model covers the PURE projection
  and its lease predicate; the composition, the single durable-file read, the
  canonical identity resolution and the policy layer are SOURCE observations and
  executed witnesses, not proved.
- The auditor does NOT attempt verification (`Dafny program verifier did not
  attempt verification`); the 35 verified / 0 errors come from `dafny verify`.
- No power-loss durability, no immediate revoke of an already-admitted occurrence
  and no mixed-version legacy whole-document writer compatibility are claimed.
- C2's reported post-roster host-verified repository-hygiene PASS is reconciled by
  the C3 re-run (31988 tracked paths, exit 0) — the C3 receipt is the evidence.

