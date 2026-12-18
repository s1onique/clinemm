# ACT-CLINEMM-VTK-08-C7 — source delta (qualifier tooling only)

Subject at authoring: b9506f5a350ad69f9d6e6d9ae7f47f4dc814ecd2 / tree 3f771fd6cbd0872a853a77019fedccafdb9f77ea

## Changed (QUALIFIER_TOOLING_DELTA=AUTHORIZED_BOUNDED)
- tools/formal-verification/gate/kernels.ts — VTK_08_COMPLETION_ADMISSION_TARGET registration (frozen C5 model sha d620d6ab..., 67 verified, Dafny 4.11.0, witness roster 31 required case ids, model-layer M01-M08 (9) and production-mapping M01-M08 (8) rosters, three REQUIRED external layers).
- tools/formal-verification/gate/vtk-qualify.ts — vtk08Main() dispatch on `--target vtk-08-completion-admission`, strict receipt validator (allowed keys, exact markers, forbidden keys, failure values, dynamic model/gate/roster digests, per-case PASS lines, mutant id rosters), fail-closed external gate execution (absent producer => VTK08_REQUIRED_GATE_MISSING; signalled/nonzero => refused; zero exit without receipt => refused), identity snapshot/drift check.
- tools/formal-verification/gate/vtk-qualify.test.ts — 12 focused tests (registration, receipt K-controls, absent producer, nonzero child, missing receipt, real dispatch recognition, unknown-target MANIFEST conservation).
- tools/formal-verification/verification/vtk08c7.witness-correspondence.ts — NEW producer: runs the real witness suites through the incumbent vitest JSON reporter and binds per-CASE outcomes, suite roster counts, roster digest over CURRENT suite bytes, model/gate digests.
- tools/formal-verification/verification/vtk08c7.model-mutants.ts — NEW hardened model-layer mutation producer (designated-obligation classification, baseline/restored acceptance, isolated copies).
- tools/formal-verification/verification/vtk08c7.model-mutants.classifier.test.ts — 13 classifier controls including a REAL malformed mutant rejection.
- apps/vscode/src/sdk/__tests__/vtk08c6.adversarial-correspondence.witness.test.ts — CP10c (promoted held-candidate row identity/provenance) and CP04b (real qualification authority wrong-oracle / wrong-subject / stale-binding).

## Unchanged
- PRODUCTION_RUNTIME_SOURCE_DELTA=0; PRODUCTION_SEMANTIC_DELTA=0 (no SDK/extension runtime source or semantics changed).
- C5 model tools/formal-verification/verification/vtk08c5.completion-admission-qualification.dfy sha256=d620d6ab5bfc2f29e916d746e0976a895352b13dc740ae8102721c94e243e0c6 (immutable; 67 verified / 0 errors, Dafny 4.11.0).
- Existing RID/TOCA targets and the default (unscoped) dispatch unchanged: gate suite 71/71 pass; unknown target => MANIFEST.
- No dependency/framework/catalog change; no VSIX; no protected stash mutation (stash@{0} 2419b000f533af247bce3457bbfa29118e96eb35 conserved).
