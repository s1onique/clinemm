# ACT-CLINEMM-SDT-03-C1-CONTINUATION-03-EXECUTABLE-CORRESPONDENCE-AND-SETTLEMENT-01

## ACT_ID
ACT-CLINEMM-SDT-03-C1-CONTINUATION-03-EXECUTABLE-CORRESPONDENCE-AND-SETTLEMENT-01 (Epic EPIC-SDT)

## TERMINAL_DISPOSITION
D2 — `SDT03_C1_CONTINUATION_03_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`.
Q2 composed executable correspondence, regenerated oracle, extended 14-field schema,
pre-dedup observed stream, Q3 semantic controls and mandatory Dafny verify/audit/run
are COMPLETE and PASSING. A bounded set of 2.2 field/premise dimensions was NOT
closed (see UNRESOLVED_DIMENSIONS_EXACT_REOPEN). No D1 is claimed.

## ACTUAL_AUTHORIZED_ROOT / ORIGIN / BRANCH / ENTRY / CUSTODY
- root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- origin `git@github.com:s1onique/clinemm.git`; branch `main`
- ENTRY_HEAD `dca66b1d31af7092490d36729da11587bf125b6e` / ENTRY_TREE `31024e8d130f1bc77dbed86544b23571bd9af46d`
- clean tracked/staged state at ENTRY; no active Git operation
- protected stashes conserved (`daf01-wip`, `DURABLE-JOB-OBSERVATION-01`), foreign `/private/tmp` worktrees conserved; no pull/rebase/reset/cherry-pick

## CONTINUATION-02 COMMITTED PARTIAL / BLOB LINEAGE
- Continuation-02 partial `8783a9c043a8dea1f095af51447ef62c608bd876` / tree `4b6b532f848f3496058fda897dce497b5ab362d2`.
- At ENTRY all seven blobs matched: base `6906c230` (frozen), Q1 closure `470fa715` (frozen),
  harness `6bb008f1`, comparator `a8c4e0d3` (accepted core), correspondence test `eb7bbb69`,
  negative-controls test `6af781e6`, oracle `7922ac70`.

## FROZEN PRODUCTION / BASE / Q1 / COMPARATOR-CORE CONSERVATION
- PRODUCTION_DELTA = NONE; no production source changed.
- base model sha256 `8e1b9a73a00ec7ad7ad02e54751dd722ea3252226f498c7c579fa2236ac490d7` unchanged.
- Q1 closure sha256 `f9f564c953782f7b9c31c2266a30b4fc0891fccca8592955f7f1d1a967df3e05` unchanged.
- comparator CORE unchanged; only shared `SDT03C1_ROW_SCHEMA` extended in place (7 -> 14 fields).

## Q2 — COMPOSED CALLER / FINAL PUBLICATION EXECUTABLE MAPPING
The harness now executes the VERIFIED composed functions instead of historical Run vectors:
- `CallerRun` over concrete `CallerObservation` records for every selection case (ordered eligible 0,1;
  ineligible ordinal 5; clipped; extent-short; contradicted match; dispatch-budget refusal of 2nd selection),
  discovery/search prefix via verified `Run` (`TwoCandTwoMatch` / `OneCandOneMatch`).
- `FinalPublish(state, true, admittedRanges)` executed in the emitter; `pubRows = Publication.disclosed`
  (0 on refusal via authorityLoss, else admittedRanges).
- historical `Vec*` vector functions removed.

## Q2 — FROZEN CASE/PHASE ROSTER, FIELD AND PREMISE MAP
Roster: 26 dynamic ids (F1-a..F1-d, F2-b, F2-d, F3-c, F3-d, F4-a, F4-c, F4-e, F5-a..F5-d,
A-healthy, A-red, B-bof-before-only, B-bof-before-and-after, B-interior, B-exact-eof,
B-beyond-eof, B-line-cap, B-line-cap-wide, C-healthy, C-red) + 8 structural ids = 34 unique ids.
Row = 14 ordered fields `<prefix>|<id>|status|cause|dispatches|candidates|matches|ranges|span|caller|ret|start|end|clip|held|pubRows`:
| field | oracle (verified model, executed) | observed (actual production) |
| --- | --- | --- |
| caller | ordered ADMITTED ordinals premise appended by composed CallerRun | `r.ranges[].matchOrdinal` joined; `none` if empty |
| ret | total ACTUAL returned line extent premise (E1) | `sum(r.ranges[].lines.length)` |
| start/end | ACTUAL returned first-range bounds premise (E1) | `r.ranges[0].startLine/endLine` (0 if none) |
| clip | `obs.clipped \|\| obs.extentShort` premise (E1) | `any(r.ranges[].clipped)` |
| held | continuity premise (true/false); `na` when no dependent read | stageNotes `range:match_dependency_mismatch`->`no`; rangeCount>0->`yes`; else `na` |
| pubRows | `FinalPublish(...).disclosed` | `r.rangeCount` (0 on refusal) |
Public-view suppression on both sides (refused/cancelled -> zeros, caller=none, held=na).

## Q2 — ACTUAL ORACLE RAW ROWS HASH
`expected-rows.raw.txt` (= executed `sdt03c1.oracle-rows.txt`) sha256
`98332d0dadd2980edf9c175f39ca039f4f68483dd0efa3826d3a943438b5a22e`,
from `dafny run --target:py .../sdt03c1.correspondence-harness.dfy` (exit 0).

## Q2 — INDEPENDENT ACTUAL OBSERVED RAW STREAM HASH (BEFORE DEDUP)
`observed-rows.raw.txt` sha256 `0dd1f43eceb4f1ef36da212647b550a442a2bf9aaf8d7051aa83ca9dfebbb840`,
captured from an actual production run (opt-in `SDT03C1_DUMP_OBSERVED` dump) as an APPEND-ONLY
ordered sequence. The former Map keyed by DYNAMIC_IDS (masking duplicates/order) was REMOVED
from the authoritative comparison path. Observed is byte-identical to the oracle except one
trailing newline (blank framing line); all 26 parsed rows equal.

## Q2 — ACTUAL RECEIVING / AUTHORITY / EXTENT / CLIPPING / MATCH / TERMINAL PREMISES
- caller (receiving/order) and pubRows (FinalPublish disclosure) as above.
- A-red: refused; file-level authority loss suppresses payload (pubRows=0, ranges=0).
- B: actual start/end/ret/clip distinguish BOF-clamp (span=4, ret=1, clip=false) from
  beyond-EOF (span=5, ret=1, clip=true) and char-clip (clip=true).
- C: C-healthy held=yes; C-red held=no with ranges=0.
- terminal: F3/F5 refused/cancelled suppressed to the zeroed public projection.

## Q2 — COMPARATOR EXACT ROSTER / RAW / UNIQUE COUNTS / DISCREPANCIES / EXIT
`compareRawStreams` over the two committed streams: rosterCount=26, oracleRawCount=26,
observedRawCount=26, oracleUniqueCount=26, observedUniqueCount=26, all discrepancies 0
(duplicateId/duplicateRoster/malformed/unknownLine/missing/extra/mismatch), ok=true.
Correspondence suite 34 passed; negative-controls suite 7 passed (both exit 0).

## Q2 — FINAL TOOLCHAIN / SOLVER / LOCK / INPUT HASHES
- dafny 4.11.0 (bundled/default solver; separate solver name/version not observable in this session)
- bun 1.4.4; node NOT on PATH in this environment (unused)
- harness sha256 `3f296290669d387a783c226a5f1a32adb50a6ae65a303d1c11ef8c13a39c479b`
- comparator sha256 `f017764a771b87aacfcd55a77580affe557715f04a9918263c8f46d3be911675`
- oracle sha256 `98332d0dadd2980edf9c175f39ca039f4f68483dd0efa3826d3a943438b5a22e`
- observed sha256 `0dd1f43eceb4f1ef36da212647b550a442a2bf9aaf8d7051aa83ca9dfebbb840`
- correspondence test (committed, post-hook) sha256 `1a51cd6fe24c2d16a47487df6698cbbca0ed1d34c55327c8c028d89d648745ce`
- negative-controls test sha256 `d77040ad6d7e49fc37da2ccd5ffcc60a01330c8ccb956d84b135f43dc41dce82`

## Q2 — ACTUAL DAFNY VERIFY / AUDIT / RUN
- `dafny verify .../sdt03c1.correspondence-harness.dfy` -> 6 verified, 0 errors, exit 0
- `dafny audit .../sdt03c1.correspondence-harness.dfy` -> 0 findings, exit 0
- `dafny run --target:py .../sdt03c1.correspondence-harness.dfy` -> 6 verified, 0 errors, exit 0, 26 composed rows

## Q3 — ACTUAL RAW STREAM NEGATIVE CONTROLS NC-A..NC-E
- On the ACTUAL captured observed stream: NC-A (F2-b ineligible range admitted), NC-B (A-red denied
  publication -> permitted with payload), NC-C (B-beyond-eof clip=false + end=7), NC-D (F5-a post-terminal
  counters) rejected with mismatchIds=[id]; NC-E structural (duplicate observed, extra observed, duplicate
  oracle) rejected; positive restored GREEN (34/34).
- On the frozen oracle streams (14-field schema, 7/7): NC-A, NC-B, NC-C, NC-C2 (aggregate budget reset),
  NC-D, NC-E (13 structural sub-controls incl. duplicate-before-dedup, extra both sides, missing both sides,
  malformed both sides, unknown line, valid field mismatch, duplicate roster).

## Q3 — RESTORED POSITIVES / DIRECT CONSERVATION RECEIPTS
Positive comparison restored and re-run GREEN (34/34). Predecessor receipts (original SDT-03 23, C1 10,
SDT-01 16, SDT-05c2 7) NOT re-run in this continuation — reused by exact input/receipt identity only for
unaffected claims; not re-asserted here.

## Q4 — HISTORICAL D1 SUPERSESSION / PREDECESSOR EVIDENCE PRESERVED
Continuation-01 committed report claimed D1 erroneously; terminal disclosure was D2 and its root
attestation was withheld. This continuation explicitly supersedes that D1: the composer is now genuinely
exercised (CallerRun/FinalPublish) and the evidence root exists. Continuation-02 committed D2 with root
withheld (no evidence root). No predecessor REPORT/SHA256SUMS altered; no nonexistent historical receipt
synthesized. Prior C1 manifest 4/6 and Continuation-01 6/6 remain historical facts distinct from this integrity.

## Q4 — CQ APPLICABILITY
Predecessor reported `PENDING_OUT_OF_COHORT`; not re-verified against current CQ policy/cohort in this
continuation. Conserved as reported; no CURRENT/aggregate GREEN for an unenrolled family claimed.

## SUBJECT_HEAD / TREE / INPUT CLOSURE
- subject commit `dcd66d2312767ec4943f7412e6d77ed948a885a6` / tree `ab1d20fc38befe42c4724013a8bbc652a3f2931d`
  (composed harness, extended comparator schema, regenerated oracle, 14-field tests, two raw evidence streams).
  Post-commit biome hook reformatted the correspondence test; affected gate re-run on committed bytes (34/34).

## FINAL CLEAN STATE
working tree clean after gates; ACT-generated Dafny python residue (`sdt03c1.correspondence-harness-py/`)
removed; no push.

## PRODUCTION_DELTA=NONE
## SDT03_SOURCE_QUALIFICATION = PARTIAL (D2); composed correspondence + controls + proof gates PASS
## DOGFOOD_HANDOFF = NOT READY (D2)
## NATIVE_LIVE_QUALIFICATION=NOT_EXECUTED
## ECONOMIC_EFFECT=UNMEASURED
## NO_PUSH_NO_RELEASE_NO_VSIX_NO_INSTALL

## CLAIM_LIMITS
New fields come from REAL_PRODUCTION_SEAM / SYNTHETIC_REAL inert temp fixtures; NOT LIVE. `ret/start/end/clip`
on the oracle side are explicit E1 premises composed with the executed model, not an independent second
production measurement. `held` is derived from stageNotes (coarse continuity, not column/preview equality).
`pubRows` maps FinalPublish.disclosed to rangeCount. `dispatches` stays the LOGICAL counter, not an OS I/O count.

## UNRESOLVED_DIMENSIONS_EXACT_REOPEN (why D2, not D1)
1. Terminal/fresh (F5-c): fresh-operation isolation has no own witness (F5-c is a single normal complete op);
   must exercise fresh isolation rather than one fresh call.
2. Caller receiving: actual RECEIVING INVOCATIONS were not recorded as a compared field/premise distinct from
   logical `dispatches`; only ordered admitted ordinals (`caller`) were mapped.
3. F1–F6 remainder: serialized UTF-8 bytes / bound predicate and explicit native per-stage subordinate-limit
   premise mapping not added in this delta.
4. Continuity (C): column/preview comparability not separately exposed; only the coarse stageNotes signal mapped.
5. CQ applicability conserved from predecessor, not re-verified this continuation.

## NEXT_ACT_ADMISSION=NONE_CREATED
