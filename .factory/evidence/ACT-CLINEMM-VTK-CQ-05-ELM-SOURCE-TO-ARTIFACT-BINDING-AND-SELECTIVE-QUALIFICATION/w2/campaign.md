# W2 — Existing VTK-10 proof and executable correspondence campaign, re-executed

Subject: committed `0ef33cc98…` / tree `661ecfb1…` (unchanged source pins).
Compiled artifact: the W1 build product (230399 bytes, sha256 `3df8edf8…`),
byte-identical to the artifact at the production consumer path.

## Source binding / bounded adapter (existing artefacts, no edits)

- `bun tools/formal-verification/verification/vtk10.elm-eligibility.adapter.ts --check`
  → exit 0, "model regenerates byte-identically (7172 bytes, sha256
  ca213b9d21f80963caab1f8baf4f6577bd4b6c5d700fa307aa028b5adab8a693)".
- Whole-file pins MATCH (see W0 table).

## Formal verification (existing three targets, no repin)

- `dafny verify vtk10.elm-obligation-eligibility.{model,spec,census}.dfy`
  → "Dafny program verifier finished with 61 verified, 0 errors", exit 0.
- Dafny observed `4.11.0` (`/run/current-system/sw/bin/dafny`) = pinned gate
  version. z3 is not on this host's PATH; the solver identity is carried by the
  accepted evidence only.
- THEOREMS T1–T10 over the stated D-KERNEL domain: verified (0 failed,
  0 not executed) — 61 total verified declarations across the three targets.

## L1 — formal executable correspondence

- `dafny run --target:js …census.dfy` (run from `tools/formal-verification/` so
  the pinned `bignumber.js` dependency resolves): exit 0,
  `CENSUS_TOTAL=70`, `CENSUS_MISMATCHES=0`. Log `w2/l1-census-observed.log`.
- `bun …census-check.ts --expected …census.expected.tsv --observed <log>`:
  `L1_EXPECTED=70 L1_OBSERVED=70 L1_PROBLEMS=0 L1_CENSUS=PASS`, exit 0.
  Log `w2/l1-census-check.log`.

## L2 — actual source-bound Elm pure-decision correspondence

- `bun vtk10.elm-eligibility.l2-witness.ts` (repo-pinned Elm 0.19.2; isolated
  scratch with only the `Transition.elm` `exposing` header amended; no
  production file changed): `L2_ELM_VERSION=0.19.2`,
  `L2_ELM_MAKE_EXIT=0`, `L2_NODE_EXIT=0`, `L2_TOTAL=70`.
  `L2_TRANSITION_BODY_SHA256_UNCHANGED=25ea9e60…`,
  `L2_TRANSITION_PATCHED_SHA256=5541df51…`. Log `w2/l2-runner.log`.
- `bun …census-check.ts --status OBSERVED`: `L1_PROBLEMS=0 L1_CENSUS=PASS`
  (70/70). Logs `w2/l2-elm-observed.log`, `w2/l2-elm-check.log`.

## L3 — production-consumer correspondence on the EXACT W1 build product

- `vitest run --config vitest.config.ts` over
  `act-clinemm-vtk-10-01.obligation-eligibility.production-seam.test.ts` and
  `act-clinemm-vtk-10-02.elm-eligibility-correspondence.production-seam.test.ts`
  → `Test Files 2 passed (2) · Tests 5 passed (5)`, exit 0. Log
  `w2/l3-production-seam.log`.
- The consumer path artifact was verified byte-identical to the W1 build product
  immediately before the run (`cmp` exit 0, identical `build.json`), so the
  correspondence is bound to that artifact, not to a proxy or alternate copy.

## Adverse and source-binding controls (frozen campaign, disposable copies)

`bun vtk10.elm-eligibility.adverse.ts` → exit 0. Log `w2/adverse.log`.

- `W4_ADVERSE_EXECUTED=12 W4_ADVERSE_SEMANTIC_KILLED=12 W4_ADVERSE_SURVIVED=0
  W4_ADVERSE_INVALID=0` → `W4_ADVERSE=PASS`.
- `W4_SOURCE_CONTROLS_EXPECTED=5 W4_SOURCE_CONTROLS_EXECUTED=5
  W4_SOURCE_CONTROLS_REJECTED=5 W4_SOURCE_CONTROLS_NOT_REJECTED=0
  W4_SOURCE_CONTROLS_INVALID=0` → `W4_SOURCE_BINDING=PASS`.

All mutations occurred in `mkdtemp` scratch copies; the authoritative checkout,
protected history and production files were not modified.

## Honest evidence-class notes

- The historical V3 disposition is conserved evidence, not proof about newly
  changed inputs. This campaign was re-executed on the current committed subject.
- The finite L1/L2 census (70 cases) is not a universal proof; the universal
  claim rests on the verified Dafny specification.
- At L3 only the coarse host label and outcome are observed; internal refusal
  constructors are established at L1/L2 only.
- Not claimed: Elm-compiler semantic correctness, a refinement from Elm to the
  compiled JS, breakdown-handoff composed authority, scheduling liveness,
  terminal completion or execution admission.
