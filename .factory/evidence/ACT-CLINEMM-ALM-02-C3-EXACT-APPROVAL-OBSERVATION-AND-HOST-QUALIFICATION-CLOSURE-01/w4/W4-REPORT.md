# W4 — mandatory Dafny verify/audit, renewed C2 mutants, C3 mutants, compiled correspondence

ACT: ACT-CLINEMM-ALM-02-C3-EXACT-APPROVAL-OBSERVATION-AND-HOST-QUALIFICATION-CLOSURE-01
Item: c3-formal-executable
Subject: ea25b6f910b600340c798f7cb49fa9cb8453733b (tree bcef4d16c297774c64d61de3cf3f78cb0bdbbbd8)
Tool: Dafny 4.11.0 (/run/current-system/sw/bin/dafny)

## Fresh verification at the admitted subject

| unit | verify | audit |
| --- | --- | --- |
| alm02c2.cwd-noop-composition.dfy (FROZEN C2 model) | 37 verified, 0 errors | 0 findings |
| alm02c2.cwd-noop-composition.harness.dfy (FROZEN C2 harness) | 23 verified, 0 errors | 0 findings |
| alm02c3.approval-relation.dfy (ADDITIVE C3 model) | 16 verified, 0 errors | 0 findings |
| alm02c3.correspondence-harness.dfy (ADDITIVE C3 harness) | 3 verified, 0 errors | 0 findings |

Frozen C2 model/harness sha256 UNCHANGED from the C2 record:
- model   21f46d71170318b8d3f83f395865f590f14649482a283ee7925c2c73820a657c
- harness 0e2f2e615b055dfa937d6c8255b57ff3fe68172c42ae123ed7233dc90c048d03
C3 additive files:
- alm02c3.approval-relation.dfy f685b992019258489d0324ae1065e33f188ed07a49441d56cdbd624dbd318b94
- alm02c3.correspondence-harness.dfy 8558ab04062d02d55601f0d7dd8660378288d755b2ba81412b2d018b960710e3

## Renewed C2 semantic mutants (11/11 intended kills)

`.factory/evidence/ACT-...-C2-.../w4/run-mutants-c2.sh` re-run fresh; isolated copies under
/tmp/alm02c2-mut only. ALL 11 mutants: model_exit=4 with real proof failures at the intended
obligations; harness_exit=0 (23 verified, 0 errors) on every copy; no parse errors, no timeouts,
no vacuity (32-36 other obligations still verify). Output: E3/w4/c2-mutants-renewed.txt

## C3 semantic mutants (7/7 intended kills)

`E3/w4/run-mutants-c3.sh` — isolated copies under /tmp/alm02c3-mut only.

| mutant | mutation | model exit | errors |
| --- | --- | --- | --- |
| MC01 decline mistaken as consent | approved test weakened to `outcome != ForeignIdentity` | 4 | 4 |
| MC02 interaction count read as approval | ExplicitApprovals counts every carded occurrence | 4 | 2 |
| MC03 absent receiving/prepare ignored | `prepares >= 1` dropped | 4 | 2 |
| MC04 OFF/revoked ignored | `learnOn` dropped | 4 | 2 |
| MC05 approval reuse | approved branch returns 2 starts | 4 | 4 |
| MC06 autonomous-vs-human conflation | ordinary ALLOW required an approval | 4 | 2 |
| MC07 weakened relation | every carded occurrence starts | 4 | 6 |

Output: E3/w4/c3-mutants.txt. Repository bytes never mutated.

## Compiled correspondence

- fresh C2 oracle `dafny run --target:py alm02c2.correspondence-harness.dfy`: exit 0, 9 rows
  (frozen predictions, unchanged).
- fresh C3 relation harness `dafny run --target:py alm02c3.correspondence-harness.dfy`: exit 0:
  ALM02C3_ROW|C3-AP1.approve|1|1|1|1
  ALM02C3_ROW|C3-AP2.decline|1|0|0|1
  ALM02C3_ROW|C3-AP3.foreign|1|0|0|1
  These equal the observed C3 rows (interactions|explicitApprovals|starts|cards):
  approve 1/1/1/1, decline 1/0/0/1, foreign 1/0/0/1.

## Source-to-predicate map (C3 relation)

| C3 predicate | production / observation source |
| --- | --- |
| `card` | published `ask:command` card (rows-c3-w2 cards == 1) |
| `outcome` | tagged resolution: handled_yes -> Approved; handled_no -> Declined; foreign/unmatched -> ForeignIdentity |
| `prepares` | receiving-boundary prepare count (CommandJobManager / SandboxBackend) |
| `ordinaryAllow` | ordinary ALLOW / eligible Learn (decisionKind allow) |
| `learnOn` | global Learn preference in the seam |
| `reserved` | record-before-suppression reservation |
| `PermittedStarts` | licensed start decision (the relation) |
| `Interactions` / `ExplicitApprovals` | O = carded occurrences; explicitApprovals = approved===true (kept separate) |

## Post-campaign re-verify (bytes untouched)

dafny verify alm02c2.cwd-noop-composition.dfy -> 37 verified, 0 errors
dafny verify alm02c3.approval-relation.dfy -> 16 verified, 0 errors

## Axis

PRODUCTION_DELTA = NONE. Compiled predictions only; no OS start; fixture receiver inert.
