# ACT-CLINEMM-VTK-03-C1 — terminal report

## Terminal disposition

**D3 — VTK_QUALIFICATION_GATE_CORRECTED_FINAL_REPRODUCIBILITY_PARTIAL**

(equivalently: the demonstrated P0 fail-open paths are corrected and bounded witnesses
pass; the production normalization evaluation domain (W4) was not resolved, so the
authoritative full-closure claim is withheld rather than over-claimed.)

## What was measured (REAL)

The committed mutation population `m01`–`m10` was **structurally malformed**: each
fixture's `RenewalDecisionFacts` interface was split by an inserted function, so the
pinned translator emitted a model missing three facts fields. Real Dafny 4.11.0 returned
`EXIT=2`, `29 resolution/type errors detected` for **all ten**. The incumbent predicate
(`if (r.status !== 0 || p.errors !== 0) return EXPECTED_REJECTION_OBSERVED`) therefore
qualified ten *frontend* failures as semantic counterexamples. Only `clamp_removed.v2`,
`multiplier_removed.v2`, `overallocation.v2` (exit 4) and `overallocation.v1` (exit 0)
were genuine.

Measured Dafny 4.11 facts that define the corrected algebra:
- exit 2 is SHARED by parse and resolution failures — only the diagnostic text discriminates;
- a positive audit finding exits ZERO — only the finding COUNT qualifies cleanliness.

## Corrections delivered

- `gate/outcome.ts` — one explicit outcome algebra (`classifyVerification`, `classifyAudit`,
  `proofFailures`, `declarationAtLine`), measured against the pinned verifier.
- QTB01 — semantic rejection now requires a recognized proof-obligation failure located
  INSIDE the expected proof declaration; parse/resolution/timeout/signal never qualify.
- QTB02 — audit cleanliness requires exit 0 + recognized completion + ZERO findings.
- QTB03 — an empty campaign population no longer settles; exact identity-set equality enforced.
- QTB04 — all 11 declared integrity families execute; executed set == declared set.
- QTB05 — translation/compilation require subprocess success and a FRESH artifact.
- QTB06 — one shared validator; the duplicated `checkContractIntegrityAgainst` and the
  reconstructed zero-verification predicate were removed.
- QTB07 — the declaration closure (types/interfaces) is bound by semantic shape.
- Repaired `m01`–`m10` mechanically from the correct overlay: all ten now yield a genuine
  `postcondition could not be proved` inside the expected declaration.

## Executed evidence

- Base mode PASS (exit 0); adversarial mode PASS (exit 0), twice on the committed subject.
- 504/504 budget, 32/32 classifier, 40/40 decision, 256/256 composition, 9000/9000 conservation.
- 14/14 semantic outcomes, 11/11 integrity families, 3/3 normalization mutants.
- Repository hygiene PASS.

## Honest limitations

- **W4 not resolved**: production callers were not inspected; the accessor evaluation-order
  witness (RED05) was NOT executed. `PRODUCTION_NORMALIZATION_DOMAIN=PARTIAL`.
- Extension typecheck fails on a **pre-existing, unrelated** defect at
  `sdk/packages/shared/src/runtime/prefix-forensics-analyzer.ts(43,8)` (TS5097), present at
  ENTRY_HEAD and untouched by this ACT.
- `VTK03_FINAL_HEAD b97c0a7` is not an ancestor of ENTRY_HEAD (historical receipt-identity
  residue, QTB12), not a protected-state violation.
- Bun is host-resolved (`BUN_HOST_RESOLUTION=DISCLOSED_NONBLOCKING_RESIDUE`).

## Assurance

- `RENEWAL_BUDGET_ASSURANCE_LEVEL=V2` (unchanged).
- Finite-core formal assurance: the two finite decision cores requalify under a NOW-CORRECTED
  trust boundary, but V3 is not asserted without W4 during this ACT.
- NOT established: general translator soundness, unrestricted JS numeric/evaluation
  equivalence, scheduler correctness, end-to-end liveness, V4, V5.
