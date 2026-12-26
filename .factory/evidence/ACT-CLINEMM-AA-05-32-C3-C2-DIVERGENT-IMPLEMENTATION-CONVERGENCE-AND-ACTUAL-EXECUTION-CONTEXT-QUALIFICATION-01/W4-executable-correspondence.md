# W4 — executable correspondence (compiled oracle, strict comparator, negative controls)

ACT: ACT-CLINEMM-AA-05-32-C3-C2-DIVERGENT-IMPLEMENTATION-CONVERGENCE-AND-ACTUAL-EXECUTION-CONTEXT-QUALIFICATION-01
Subject: QUALIFYING_HEAD ce007dcff (CONVERGENCE_BASE 8ec9d953e + W2 bounded correction).
Sealed machine-readable rows: `W4-correspondence-rows.txt` (written by the driver).

## Artifacts (tools/formal-verification/verification/)

- `aa0532c3c2.correspondence-harness.dfy` — compiled model-derived oracle (verified + audited 0 findings).
- `aa0532c3c2.comparator.ts` — strict, independently typed comparator (bun).
- `aa0532c3c2.correspondence-driver.ts` — runs the oracle, the baseline, 18 negative controls, and the restore.

## Receipts observed

ORACLE (`dafny run --target:py aa0532c3c2.correspondence-harness.dfy`, pinned Dafny 4.11.0):
exit 0, 8 model rows emitted (P, N1, N2, N3, C, R04-A, R04-B, R04-cross); 1 verified, 0 errors.

BASELINE comparator against the independently observed direct rows (`W3-rows-raw.txt`):

    AA0532C3C2_CMP|result=PASS|units=6|pairs=14|matchedPairs=14|modelOnlyExcluded=1|directOnlyExcluded=4|modelRows=8|directRows=10|failures=0

Roster partition (frozen):
- MANDATORY MATCHED (6 units / 14 pairs): U-P (readiness, reason), U-N1 (readiness, reason),
  U-N2 (readiness, reason), U-N3 (readiness, reason), U-C (startsDelta↔started,
  intakeDelta↔acceptedDelta, carriesPermissionField↔grantsAuthority), U-R04 (readinessA/reasonA
  ↔ R04-A, readinessB ↔ R04-B).
- MODEL-ONLY (1): R04-cross — model-only isolation control, excluded with reason, not promoted.
- DIRECT-ONLY (4): R02, R03, E1, C4 — outside the abstract model scope, each with a per-key reason.

NEGATIVE CONTROLS: 18/18 intendedFail=YES (exit 1), baseline PASS, unchanged baseline PASS again:

| id | control | first failure |
| --- | --- | --- |
| CTL01 | shared/declared token treated as sufficient (N1 promoted) | mismatch U-N1 N1.readiness UNKNOWN:KNOWN_AVAILABLE |
| CTL02 | unknown promoted (P) | mismatch U-P P.readiness UNKNOWN:KNOWN_AVAILABLE |
| CTL03 | completion re-stamped (direct P reason) | mismatch U-P P.reason |
| CTL04 | equivalent positive suppressed (R04-A) | mismatch U-R04 R04.readinessA |
| CTL05 | wrong cwd/route (N3 reason) | mismatch U-N3 N3.reason |
| CTL06 | counter-only start flip (C started 0→1) | mismatch U-C C.startsDelta 0:1 |
| CTL07 | stale owner/revision (R04-B) | mismatch U-R04 R04.readinessB |
| CTL08 | wrong supersession (direct R04 readinessB) | mismatch U-R04 R04.readinessB |
| CTL09 | merge/admission/write flip (C grantsAuthority true) | mismatch U-C C.carriesPermissionField false:true |
| CTL10 | same invalid enum on BOTH sides (MAYBE) | invalid-enum-readiness:model:MAYBE |
| CTL11 | malformed row appended | malformed-field MALFORMED:garbage |
| CTL12 | duplicate row (model P) | duplicate-key:model:P |
| CTL13 | missing row (model N2) | missing-row:model:N2 |
| CTL14 | extra row (model ZZ) | extra-row:model:ZZ |
| CTL15 | wrong type (grantsAuthority → 0) | invalid-bool:model:grantsAuthority:0 |
| CTL16 | missing model-only row (R04-cross) | missing-row:model:R04-cross |
| CTL17 | inappropriate field appended to model P | inappropriate-field:model:bogus |
| CTL18 | counter-only intake flip (acceptedDelta 0→1) | mismatch U-C C.intakeDelta 0:1 |

RESTORE: `AA0532C3C2_CMP|result=PASS|...|failures=0` (exit 0).
SUMMARY: baselineExit=0 | controls=18 | intendedFailures=18 | restoreExit=0 | verdict=PASS.

## Honesty classification and limits

- The model rows are emitted by the COMPILED verified relation; the direct rows are the frozen,
  independently observed witness rows (W3-rows-raw.txt) — no observed field was substituted from
  the model or the producer context.
- The comparison is over the abstract relation's observable outcomes (eligibility/readiness,
  reason, counters, authority), not native OS/terminal behaviour.
- Direct-only rows (R02, R03, E1, C4) remain unmodelled; they are excluded explicitly, not hidden.
