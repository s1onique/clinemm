# MPS-04-C3 I5 — semantic mutant campaign (M01–M08)

Toolchain: Dafny 4.11.0 at `/run/current-system/sw/bin/dafny`.
Model under test: `tools/formal-verification/verification/mps04.skill-exposure-accounting.dfy`.

Each mutant is an ISOLATED copy under `/tmp/mps04c3-mutants/` (outside the repo, so
the default green gates are untouched), produced by ONE textual substitution on the
clean model, and verified with `dafny verify`. Every mutant resolves and typechecks;
each is rejected by its INTENDED semantic proof obligation (no syntax/type error, no
timeout, no audit-only finding).

## Clean baseline on the qualifying model

| Command | Exit | Output |
| --- | --- | --- |
| `dafny verify <model>` | 0 | `Dafny program verifier finished with 41 verified, 0 errors` |
| `dafny audit <model>` | 0 | `Dafny auditor completed with 0 findings` |

Clean model SHA-256: `898b9d45f669dbfb8e5d2bc14b3720ac5454102b23fe67ea9571f87cbf047c4f`.

## Campaign

| Mutant | Semantic mutation | Intended obligation | Result (exit / errors) |
| --- | --- | --- | --- |
| M01 | `var inc := if outcome == Selected then 1 else 0;` → `var inc := 1;` (a refusal/unresolved attempt becomes an admitted selection) | `F01_NonSelectedAdmitsNoLoad` (`selected == a.selected`) | KILLED — exit 4, 1 error, 38 verified |
| M02 | capped `Load` case rewritten as `Exposure(s, 0, [v])` (constructed/undispatched material becomes exposure) | `C3_CappedLoadIsNotExposure` | KILLED (after the gap was closed) — exit 4, 1 error, 40 verified |
| M03 | attempt dedupe removed (`if scope != s \|\| id in a.seenAttemptIds` → `if scope != s`) (duplicate attempt inflated) | `F02_DuplicateAttemptIsIdentity` + `F04_DuplicateAttemptDeliveryIdempotent` | KILLED — exit 4, 2 errors, 37 verified |
| M03b | request identity collapsed (`rid in a.seenRequestIds` → `rid > 0`) (distinct request collapsed) | `F02_DuplicateRequestIsIdentity`, `F02_DistinctRequestIsNewOccurrence`, `F03_UnionCountsRequestOnce`, `F04_DuplicateRequestDeliveryIdempotent`, `C3_DistinctRequestsAreTwoOccurrences`, `C3_RepeatedVersionOneRequestCountsOnce` | KILLED — exit 4, 6 errors, 33 verified |
| M04 | `+ 2` → `+ 1` in `C3_DistinctRequestsAreTwoOccurrences` (sum replaces global union) | `C3_DistinctRequestsAreTwoOccurrences` | KILLED — exit 4, 1 error, 38 verified |
| M05 | `Retired(a) => Retired(a)` → `Retired(a) => Live(ApplyOne(a, s, e))` (retired scope admitted / post-cut mutation) | `C3_RetiredScopeIgnoresLateEvent` | KILLED — exit 4, 1 error, 38 verified |
| M06 | `C3_OmissionIsNeverExact` postcondition `CovPartial` → `CovComplete` (partial/saturation becomes exact) | `C3_OmissionIsNeverExact` | KILLED — exit 4, 1 error, 38 verified |
| M07 | `TerminalAuthority` returns `Denied` unless `obs == Healthy` (telemetry readiness gates completion) | `F06_ObserverErasedFromAuthority`, `F06_AuthorizedProgressesUnderAnyObserver` | KILLED — exit 4, 3 errors, 37 verified |
| M08 | `AttachReport` postcondition `text == row.text` → `text == row.text + 1` (report changes row text) | `F07_AttachConservesPresentation` | KILLED — exit 4, 1 error, 38 verified |

## Surviving-mutant finding (recorded, then closed by strengthening the model)

M02 SURVIVED on the first run (`39 verified, 0 errors`): the model then contained NO
obligation forbidding a LOAD from becoming an EXPOSURE, so a mutant that turned every
load into an exposure verified. That is a genuine model gap, not a tooling artifact.
It was closed by adding two obligations (`C3_LoadIsNotExposure`,
`C3_CappedLoadIsNotExposure`); the clean model was re-verified (`41 verified, 0
errors`), re-audited (`0 findings`), and M02 re-materialized from the strengthened
model and re-verified — KILLED at `C3_CappedLoadIsNotExposure`.

## Mutant file digests (SHA-256)

```
M01.dfy  0acafb585a36f900ecbd96c208a922f80abc6173596eb9d8803dfefbb62e0eef
M02.dfy  4d2af6cefcdfe3a3bbc6cb2d757d94343e1e53df5f80c669586aba19cef7fc2b
M03.dfy  909c845d95fdf568677a8fa8c501919d1cfe233e7e05adeee649cdfdcdf36c8a
M03b.dfy 2c544efa8274aecae043c58721080d1cab921817da9675e0b66b056d2c5a074a
M04.dfy  3fe6d27254ce738a2fc4a4832af5b8aa1130983762f551e5b9c1760831331bdb
M05.dfy  94bb99f02b9cd8bfe90af1d228171bf0dab528d93ebf5c47afe4f24fc8d7faab
M06.dfy  2619ca039726081632db830eed2f3790d64229c77c889ae35e5c58e0bf6ee580
M07.dfy  e802d774f6f4e9998a8913c1271712392e9c93cbb8aaf932489619b76586f7f3
M08.dfy  78234c60b252810f694f66dd121de20536860ad223196145913fbc95f191cc5f
```

NOTE: M02/M05/M07 digests above were taken from the first materialization; M02 was
RE-materialized from the strengthened model after the gap was closed, so its recorded
digest is the post-strengthening one. The digests were computed with a single
`bun -e` SHA-256 pass over the isolated files.

## What this does NOT establish

- No claim that the proof implies runtime correspondence; the native executable
  correspondence (compiled oracle vs real production capture, with negative controls)
  is a SEPARATE outstanding obligation.
- No claim of F06 production linkage beyond the model: the E10 paired production path
  comparator is outstanding.
