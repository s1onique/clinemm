# W3 — Executable correspondence (L1, L2, L3 kept strictly separate)

Frozen census: 70 cases, one shared expectation table
(`tools/formal-verification/verification/vtk10.elm-obligation-eligibility.census.expected.tsv`,
COUNT 70; fields `caseId|refusalConstructor|isEligible|unresolved`).
Families: S 8 (state census) · U 8 (suspended) · B 6 (blockers/precedence) ·
D 16 (dependency state × applicability) · T 7 (two identities/multi-deps) ·
E 7 (duplicate/reorder) · X 7 (precedence overlaps) · M 3 (missing refs) ·
I 4 (duplicate-id/first-match/absent candidate) · C 4 (irrelevant-state).

## L1 — Formal representation correspondence (verified model executed)

- Definition: `vtk10.elm-obligation-eligibility.census.dfy` (frozen census,
  includes spec+model, `dafny verify` → 5 verified, 0 errors; `dafny run --target:js`).
- Driver: `vtk10.elm-obligation-eligibility.census-check.ts`.
- Per-case the harness compares the EXECUTABLE `eligibilityRefusal`/`isEligible`/
  `unresolvedDependencies` with the INDEPENDENT `SpecRefusal`/`SpecEligible`/
  `SpecUnresolvedDeps` — including the exact internal refusal constructor — and
  the observed rows are compared with the frozen expectation table.
- Receipts: `w3/l1-census-observed.log` (CENSUS_TOTAL=70, every row MATCH,
  CENSUS_MISMATCHES=0), `w3/l1-census-check.log`
  (L1_EXPECTED=70 L1_OBSERVED=70 L1_PROBLEMS=0 L1_CENSUS=PASS).
- Honest note: the expectation table was transcribed from the contract-derived
  expectation held in the work record; the recorded comparison is the later
  run. No expectation row was altered after observing the model output.
- Finite execution is NOT equated with the universally quantified proof.

## L2 — Actual Elm pure-decision correspondence (real Elm declarations)

- Runner: `vtk10.elm-eligibility.l2-witness.ts`; witness module
  `vtk10.elm-witness.L2Witness.elm` (development-only port worker).
- Isolated scratch: sources copied from
  `apps/vscode/elm/task-work-ledger/src/` with SHA-256 verified against the
  frozen pins; the ONLY amendment is the `exposing` header of the SCRATCH copy
  of `Transition.elm` (adds `isOpen, eligibilityRefusal, isEligible,
  EligibilityRefusal(..)`). No body changed; no production file changed.
- Compiler identity: repository-pinned Elm 0.19.2
  (`apps/vscode/elm/completion-authority/vendor/elm`), `ELM_HOME=/tmp/elm-home`;
  compiled worker run in node 22.22.3 via the `smoke-test.mjs` sandbox-namespace
  loading convention.
- Identity lines (`w3/l2-runner.log`):
  `L2_SOURCE_PINS` (all three match), `L2_TRANSITION_BODY_SHA256_UNCHANGED=25ea9e609cd4c4182dabdfd1d0cd5869e15044a3b8a06a106bd3ba449df77889`,
  `L2_TRANSITION_PATCHED_SHA256=5541df5104154d5c1383d12184452549c967941c096494b45f05182b386ad319`,
  `L2_WITNESS_SHA256=18aeb98b13bf3d7ed880f3414ccad7e941a08bb1c82c0f6d7f0e79d7782fb57c`,
  `L2_WITNESS_JS_SHA256=a1a1a8c0b3b11a3696a15838104448dc73df2b02c165df1f272f6eef3e83ed42`,
  `L2_ELM_VERSION=0.19.2`, `L2_ELM_MAKE_EXIT=0`, `L2_NODE_EXIT=0`, `L2_TOTAL=70`.
- Receipts: `w3/l2-elm-observed.log` (all 70 rows, internal constructor
  included), `w3/l2-elm-check.log` (L1_OBSERVED=70 L1_PROBLEMS=0 L1_CENSUS=PASS
  with `--status OBSERVED`).
- D-KERNEL missing-reference rows (`M.*`) are exercised at L1 and L2 only;
  they are NOT claimable as production-admitted (see W1 domains).
- Not claimed: semantic correctness of the Elm compiler; a proof that the
  compiled kernel refines the Elm semantics.

## L3 — Compiled production authority and host consumer

- Kernel: checked-in integrity-gated `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`
  (sha256 3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c —
  equal to the frozen pin), driven through the production bridge, coordinator
  and sidecar store.
- Tests run: predecessor incumbent ACT-local witness
  (`act-clinemm-vtk-10-01.obligation-eligibility.production-seam.test.ts`, 2 tests)
  and the NEW ACT-local test
  (`act-clinemm-vtk-10-02.elm-eligibility-correspondence.production-seam.test.ts`, 3 tests):
  `Test Files 2 passed (2) · Tests 5 passed (5)`; log `w3/l3-production-seam.log`.
- Classes: L3-A multiple direct dependencies with one unresolved; L3-B
  terminal-but-inapplicable dependency (CONTROL admits / STALE refuses after
  `invalidateItemQualificationEvidence`); L3-C boundary-observable precedence
  (`unresolved_blockers` ⇄ suspended `item_not_eligible`).
- At L3 only the COARSE host label and committed/refused outcome are observed;
  internal constructor correspondence is NOT observable there and is therefore
  established ONLY at L1/L2. No breakdown-handoff composed consumer claim is made.
- Fixtures are local deterministic fixtures — not live dogfood.

## Source-to-compiled-artifact binding

Source pins (all MATCH, `w0`) + the committed compiled artifact digest
(3df8edf8… equal to the pin) + the kernel's build metadata
(`vendor/task-work-ledger.js.build.json`) + the integrity gate at load time.
No byte-identical rebuild was claimed: the claim is a source/metadata binding
plus a behavioural witness, not reproducible-build equality.
