# ACT-CLINEMM-AA-05-29-C2-C1-CONTINUATION-01 — TERMINAL REPORT

Disposition: **D1 AA05_29_C2_C1_CONTINUATION_01_COMPOSED_FORMAL_AND_EXECUTABLE_SOURCE_QUALIFIED_PUBLICATION_PARKED**
Bounded C2-C1 qualification closure only. **PRODUCTION_DELTA=NONE.** Positive production publication stays **OPEN/PARKED**. C2 historically D2.

## Custody
- ENTRY HEAD `abba475b448d642861395419d992ff0e05cc443b` / tree `b6bf1db47567414b0c8524e9e0131f70c1125ce6` (matches independent-review integration hash). Branch `main`. Clean entry porcelain.
- Public production files (`repository-custody-publication-host.ts`, `repository-custody-publication.ts`) and the parent model/harness (`aa0529c2.*.dfy`) are UNCHANGED (see `w0/production-delta-check.txt`, `w0/protected-source-digests.txt`).
- Dafny 4.11.0 (pinned). Frozen corpus `workload-ledger.json` untouched.

## W0 — model effect mismatch (supersession)
Parent decision-only projection `ArtifactsCreated(Refused) == 0` / `RefusalCreatesNothing` is **unsound** wrt actual storage effects: the fresh R6 row from the real adapter reports a `Refused` decision WITH a created, accounted residual receipt (readback_mismatch after commit, residualArtifacts=1, residualBytes=1323). Superseded by the composed successor relation (named above).

## W2 — additive composed decision/effect + bounded-scan successor
- `tools/formal-verification/verification/aa0529c2c1.composed-decision-effect.dfy` (includes the byte-preserved parent): **verify 41/0, audit 0 findings** (`w2/verify-composed-decision-effect.log`, `w2/audit-composed.log`).
- Parent model verify **25/0** (`w2/verify-parent-model.log`); composed oracle harness verify **17/0** (`w2/verify-composed-harness.log`).
- Models `Residue`/`Phase`/`ResidueOf`/`Compose`, `PreambleOK`/`StorageGatesOK`/`PhaseConsistent`, the bounded-scan transition (`ScanEvent`, `SCAN_BUDGET=33=MAX+1`, `ScanStep`, `RunBoundedScan`), F1–F6 obligation lemmas, and non-vacuity witnesses incl. `R6RefusedWithPositiveResidueReachable`.
- Oracle (`dafny run --target:py`) emits **28** `AA0529C2C1_MODEL` rows (`w3/oracle-rows.txt`). R6 model row: `status=failed|reason=readback_mismatch|published=false|duplicate=false|createdCount=1|createdBytes=1323|phase=created-leaf`.

## W3 — semantic mutants + strict comparator
- `aa0529c2c1.mutants.ts`: **15/15 one-site mutants KILLED**, base restored GREEN, digest `e14391121d33eb00b9fd87cd89177a9e418b8f30c46ccf0a73165b3f3c2557bd` (`w3/mutants.log`).
- Fresh C2-C1 witness: **10/10 pass** (`w1/c2c1-witness-fresh.log`); R6 polarity corrected to explicit `published`; R5 cross-platform inventory fault at the genuine `opendirSync` boundary.
- Strict comparator `aa0529c2c1.comparator.ts` + runner: **baseline GREEN** (28 model / 10 observed / 30-30 direct matched / 20 model-only); **22/22 negative perturbation controls REJECTED**, `BASE_RESTORED_GREEN=true` (`w3/comparator-run.log`). Rejects the published/reason-only projection and residual-zero false agreement.

## W1 — isolated ablation
Pre-fix host blob (git `abba475b4~1`) reproduced the original false admission (32→33 occupancy, eofObservedInBudget=false): `w1/ablation-pre-fix-rows.txt`. Corrected host refuses. Baseline C1 26 / C2 33 / C2-C1 10 (`w1/baseline-*.txt`).

## W4 — gates (on committed subject)
- Named focused tests C1 26 + C2 33 + C2-C1 10: **69/69 pass** (`w4/focused-named-tests.log`).
- Extension typecheck `bunx tsc --noEmit` in apps/vscode: **exit 0** (`w4/extension-typecheck.log`).
- `check-repository-hygiene.ts`: **PASS exit 0** (`w4/repository-hygiene.log`).

## Claim separation
- U01 typed custody observation DELIVERED; positive typed durable publication OPEN/PARKED; U02 write feasibility OPEN.
- MODEL_SELECTION=NOT_EXECUTED, LIVE=NOT_OBSERVED, ARTIFACT=UNBOUND, UX_IMPROVEMENT=UNMEASURED.
- No 90 admissions, no all-objectives-complete, no native enforcement / reduced-approval claims, no claim the parent full feature or native/live enforcement delivered.

## Historical note
The parent C2-C1 evidence seal (and its original W0 run logs) is absent; this successor bundle records only newly executed qualification and does not fabricate prior provenance.
