# RP-06 resolution and full-AA guard fail-closed state

## RP-06 — PRE-ADMISSION-REVOCATION (resolved for this bounded cohort)

Disposition in `tools/formal-verification/verification/aa01c3c4c1.required-coverage.ts`
(updated in commit `336b5066adea3af9a8251effcb850a69b3ba54fe`): `KILLED_CONCRETE_MUTANT`,
variants `["PM-M06", "PM-M06-ADMISSION", "PM-M06-ABA"]`.

- Historic R11-P4b `PM-M06` result is CONSERVED (recorded in the map and in the predecessor
  evidence bundle); it is not deleted or rewritten.
- New discriminators from run `c3c4run2` on subject `a79237825a9a636580e60af5d1f601365625f64c` /
  `15c570eae5be93f21717ff9fc9c9adca8f39f93b`:
  - `PM-M06-ADMISSION` (synchronous `admissionRevalidation` consumption bypass,
    `sdk/packages/agents/src/agent-runtime.ts`) killed at R11-P5a
    (`RP06_LATE_REVOKE_STALE_ADMISSION`, expected 1 to be 0).
  - `PM-M06-ABA` (owner/epoch generation equality bypass,
    `apps/vscode/src/sdk/sdk-interaction-coordinator.ts`) killed at R11-P5d
    (`RP06_ABA_STALE_ADMISSION`, expected 1 to be 0).
  - `PM-M06` (same bytes as historic M06 edit) re-designated to the composed-guard witness R11-P5f
    (`RP06_BASE_AUTO_OWNER_INVALIDATED_ADMISSION`, expected 1 to be 0); historic R11-P4b is NOT
    reproduced as a kill under current source-bound composition and that masking is documented.
- Baseline and restore of the R11-P5 suite: 6/6 zero-skip PASS each.
- Scoped canonical replay accepted: `3b8b4614920f9f6694a9d69ba45fb7cbba1f1ecd39009442c5cd5ab21fda4504`.
- W1a scope-probe finding (safe-only/base-authority ALLOW late cancel): GREEN via the committed
  epoch fence (R11-P5f); no production delta was required and none was made.

## Full AA01 guard — fail-closed remaining state (NOT D1 for AA)

The full required-coverage guard on the final committed subject still FAILS CLOSED:
`FULL_AA_REQUIRED_COVERAGE_GUARD=AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY`.

`NOT_ESTABLISHED` protections in the required map (unchanged by this ACT):

- RP-03-BLOCKED-ASK-SEPARATE (M03, M13, M21)
- RP-08-PENDING-CONSERVATION (M08)
- RP-10-PATH-FACTS
- RP-13-PUBLICATION-IDENTITY
- RP-15-SEATBELT-OBLIGATION
- RP-16-CREATE-ONLY-ROOT
- RP-17-HARDENED-PLAN
- RP-18-TEMP-READER-SNAPSHOT
- RP-19-PARSER-FALLBACK

RP-14-FRESH-OCCURRENCE-ADMISSIBLE remains `VERIFIED_ACTUAL_GUARD`; the RP-14 M20b machine-verified
guard integration remains OUTSTANDING (not claimed by this ACT).

## Scope SP evidence (recorded separately)

`SP-AUTO-IDENTITY-ORDER` executed receipt (cases SP-AIO-1..6, receipt sha256
`96f2f74874b410ea34975573e51b6b547b3fd91e156a3886c642ace4885605a4`) is a SCOPE-LOCAL receipt for
this cohort; it is recorded separately under `w2-sp-identity-order/` and does not claim full
six-SP or full-gate machine join. Remaining required subproperties stay outstanding:
SP-X14-3D-REAL-PARSER, SP-S02-BARRIER, SP-MKT-ROOT-DOWNSTREAM, SP-QUEUE-PROJECTION-JOIN,
SP-P06-A2-A7-SCOPE.
