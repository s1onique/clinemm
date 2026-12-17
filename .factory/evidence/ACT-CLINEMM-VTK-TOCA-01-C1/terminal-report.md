# ACT-CLINEMM-VTK-TOCA-01-C1 — Terminal Report

Date: 2026-12-17. Branch: `main`.
Qualification subject (source/gate/test commit, frozen before evidence): HEAD
`83acaa42fc36b92727319555b31b267d1980aaa4`.
Evidence root: `.factory/evidence/ACT-CLINEMM-VTK-TOCA-01-C1/` (evidence committed
after the frozen subject; no runtime source was modified by this ACT).

## Terminal disposition: D2

The **intended formal core is qualified**: corrected TOCA contract proves,
fails-closed gate integrity is exercised, and targeted mutant controls are
tracked. **Correspondence / canonical integration remains partial**, so D1 is
NOT met and D2 is the honest disposition.

- D1 requires every mandatory original and corrected contract to have proof +
  actual correspondence + targeted mutation evidence + canonical gates. The
  full C01–C14 executable production correspondence and canonical VTK gate
  integration were not completed in this increment.
- No executable production counterexample was established, so D3 does not
  apply. The corrected model removes the D4 model-only omissions.

## Delivered evidence

| Work | Result | Evidence |
| --- | --- | --- |
| W0 incumbent reproduction | Incumbent model sha `70f86bca…e5335`, 29 raw rows; R01–R10 reproduced as model omissions (R02 negative result: no-snapshot handoff already refused; "labels alone" did not reproduce). No production counterexample. | `w0/` |
| W1 corrected model + proofs | Model sha `fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f`; `dafny 4.11.0` verify **130 verified, 0 errors**; audit **0 findings**; 91 lemmas; no assume/axiom/verify-false/decreases-star. Harness sha `0619be4c…b12ad`; 35 deterministic rows (34 state rows `safe=true`; `C30-flags` non-state). Old-vs-new R01–R10 discrimination documented. | `w1/` |
| W2 gate integrity | Fresh invocation-owned evidence destination (rejects non-empty/stale/frozen); exact model/harness/gate hashes; pinned `dafny 4.11.0` equality + Node/NODE_PATH probe; audit/build/exec status+signal+spawn checked; artifact bound to build status (not existence); exact intermediate row comparison; semantic pair sensitivity (9 pairs, 30 distinct semantics); 7 negative controls (nonzero audit/build, spawn error, wrong version, stale receipt, unchanged semantic output, wrong intermediate transition). Run 1 failed closed (missing NODE_PATH, preserved); run 2 PASS; run 3 PASS after comparator refactor. | `w2-gate-run1/`, `w2-gate-run2/`, `w2-gate-run3/` |
| W4 adversarial controls | Shared `vtk_toca.comparator.ts`. M01–M10 targeted model mutants: **10/10 KILLED** by semantic proof failure (exit 4 `proof_failed`, diagnostic inside expected lemma) and harness semantic scenario change where observable; mutation diffs/hashes retained. M11 real comparator = DETECTED; M12 non-vacuity = DETECTED; M13 stale/frozen/mismatched receipt admission = REJECTED. | `w4-mutants/` |
| W5 partial fresh checks | `bun run verify:repository-hygiene` exit 0 (18683 tracked paths, 0 ephemeral fixtures); `cd apps/vscode && bun run check-types` exit 0; predecessor actual-seam probes `terminal-recovery-authority-c5c1.{d08,k11,f03}.probe` + `terminal-disposition-pressure-c4.probe` replayed fresh: **4 files / 38 tests passed, exit 0**. | `w5-closure/` |

## Not completed (honest gaps)

1. **W3 executable production correspondence (C01–C14)** — step-by-step
   projection of actual production-seam pre/post states, external outcomes and
   frame fields (including rejected events) into the corrected model was not
   implemented. Fresh replay of the predecessor actual-seam probe suites
   (38/38) is real production-seam evidence but is NOT the required per-step
   model correspondence. R01–R10 are not yet exercised inside the
   correspondence, and C13 necessity ablation / C14 D08 bridge typecheck remain
   open.
2. **W4 canonical VTK registry/dispatch** — the TOCA target was not registered
   in `tools/formal-verification/gate/kernels.ts`; scoped (Q09) and unscoped
   (Q10) canonical gate runs were not executed. The VTK gate suite regression
   was not run.
3. **W5 frozen-subject closure** — full Q01–Q15 closure, evidence SHA-256SUMS,
   zero-runtime-delta audit, and Q15 board update were not completed.

## First unmet authority boundary and reopen condition

- First unmet boundary: **W3 executable correspondence** (actual-seam
  step-by-step projection into the corrected model), followed by canonical VTK
  registry integration.
- Reopen condition: implement the C01–C12 actual-seam correspondence (including
  rejected events, R01–R10 where applicable, and at least one
  multi-obligation/multi-generation/multi-scope trace) projecting real producer
  states into the corrected model; register TOCA in the VTK registry/dispatch
  and run scoped/unscoped gates; then re-freeze the subject and execute Q01–Q15.
