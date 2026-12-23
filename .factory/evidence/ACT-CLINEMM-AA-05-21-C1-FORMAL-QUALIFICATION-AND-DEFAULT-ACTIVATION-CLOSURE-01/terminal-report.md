# ACT-CLINEMM-AA-05-21-C1-FORMAL-QUALIFICATION-AND-DEFAULT-ACTIVATION-CLOSURE-01

Date: 2026-12-23
Result: **D2 — PARTIAL** (one bounded qualification-closure cycle; safe activation
state retained; named unfinished keys below).

## Custody

- ENTRY HEAD `f7058291a9aedfa2251381c13af15d6c0e7e1b02`, tree
  `83bb34e8013e218d956d3f29cff4b92ae655c631` (working tree clean at entry).
- Parent-reported `9c2316d485f146bd1e6e379d265b7101205cff51` exists as a git
  object; it was rebased onto ENTRY (reflog). For the four subject files the
  diff `9c2316d4..ENTRY` is EMPTY — the implementation is content-identical.
- FINAL HEAD `ca3814cce5b07ff506e67bb8afe1ca9e24b81897`, tree
  `8f988f0978ada1675ccd4178dbf77e8c3c42aa38`.
- Predecessor ACT-CLINEMM-AA-05-19 evidence verified: `shasum -a 256 -c
  SHA256SUMS` EXIT 0 (all OK), directory unmodified in git. The 60-row frozen
  denominator and predecessor manifests are conserved.

## W0 — RED: premature default activation (reproduced, then corrected)

RED reproduced at the real seam (probe before the fix):

- registry entry `repository-inspection`: classification
  `DOGFOOD_DEFAULT_ON_QUALIFIED`, behaviour `CHANGES`, authorityImpact
  `SECURITY_OR_AUTHORITY`, `dogfoodDefault: true`, overrideEnvVar
  `CLINEMM_REPOSITORY_INSPECTION`.
- `isDogfoodFeatureEnabled("repository-inspection", {CLINEMM_RUNTIME_PROFILE:"dogfood"}, "dogfood") === true`.
- `applyDogfoodFeatureActivationProfile({CLINEMM_RUNTIME_PROFILE:"dogfood"})`
  → `repositoryInspection: true`; `resolveRepositoryInspectionEnabled() === true`.
- The mandatory qualification the `_QUALIFIED` label promises did NOT exist:
  no AA-05-21 Dafny model in `tools/formal-verification/verification/*.dfy`
  (only the AA-05-19 model) and no
  `.factory/evidence/ACT-CLINEMM-AA-05-21*` receipt directory.

Bounded correction (necessity → GREEN), using the incumbent governance only:

- `apps/vscode/src/sdk/dogfood-feature-profile.ts`: `repository-inspection`
  reclassified `EXPLICIT_OPT_IN`, `dogfoodDefault: false`, with an explicit
  justification (authority-bearing capability may not be a dogfood default
  before mandatory formal and source-admission qualification).
- Post-fix probe: dogfood profile alone → `repositoryInspection: false`,
  `resolveRepositoryInspectionEnabled() === false`; stable → false.
  `CLINEMM_REPOSITORY_INSPECTION` remains the single separate operator consent
  (explicit opt-in; explicit `=0` wins in dogfood too). Consent and resource
  authority for both tools are preserved under every activation state —
  enabling the flag is REACHABILITY only.
- `apps/vscode/src/sdk/aa0521c1.repository-inspection.witness.test.ts`: witness
  now activates with explicit consent and adds the ACTIVATION QUALIFICATION
  INVARIANT test (dogfood alone confers nothing; explicit consent reaches the
  tools; explicit disable wins).

## W2 — additive formal successor (fresh, pinned Dafny 4.11.0)

- New model: `tools/formal-verification/verification/aa0521c1.repository-inspection-qualification.dfy`
  (F1–F8 + AQ activation-qualification invariant + non-vacuity witnesses across
  allowed / refused / missing / truncated / error outcomes). No predecessor
  model modified.
- `dafny verify` → "46 verified, 0 errors" (EXIT 0); re-verified on the exact
  base after the mutant campaign.
- `dafny audit` → "0 findings" (EXIT 0); inspected content, not exit status.
- 9 semantic mutants (one per load-bearing property: F1..F8 + AQ) under
  `tools/formal-verification/verification/mutants/aa0521c1_m*.dfy`; every one
  REJECTED at its intended lemma (EXIT 4, 1 error each).

## W3 — source admission (on the exact final source)

- `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` → EXIT 0
  (10 runtime capability switches; every one enabled in dogfood or justified).
- `bun run verify:repository-hygiene` → PASS (25720 tracked paths, 0 ephemeral
  root fixtures, 0 non-portable tracked paths).
- Extension `bun run check-types` (protos + tsc + compat + webview) → EXIT 0.
- Real-seam witness `aa0521c1.repository-inspection.witness.test.ts`
  (SYNTHETIC_REAL, inert fixture) → 13 passed / 13 (12 original + activation
  invariant); objectives O01 (6 checks), O02 (3), O03 (3), O04 (1), O05 (2) =
  5/5 objectives / 15/15 material checks observed on the inert real seam.

## Unfinished keys (why D2, not D1)

- Five-row scoreboard with governing original-shell counterfactual, raw
  awaiting writes, distinct waits, elapsed: NOT_EXECUTED as a standalone
  artifact (the witness observes the five objectives/15 checks, not the full
  scoreboard row set).
- Oracle harness (compiled, executed, keyed required-result comparison with
  zero missing/extra/duplicate/mismatch) and comparator sensitivity controls:
  NOT_EXECUTED.
- `tools/formal-verification/qualify.sh --adversarial` terminal composed
  verdict: NOT_EXECUTED (not run through the pinned `nix develop`
  environment; `node` is not on the default PATH for the gate entry point).
- MODEL_SELECTION / LIVE / NATIVE: NOT_EXECUTED (source-only claim; no model
  selection, no live provider call, no OS-level read-only enforcement claim).
- Packaging/VSIX and live activation: NOT performed (operator-owned).

Default activation is therefore left OFF (EXPLICIT_OPT_IN); the safe state is
retained until the remaining mandatory receipts exist on the exact final source.
