# W1 — qualification subject census (human map)

Machine-readable authority: `w1/qualification-subjects.census.json` (`cq01-qualification-subject-census-v1`).

**Qualification subjects discovered: 21** (a *subject* is a qualified artifact + scope, never an ACT id).

| # | subjectId | family | registration | historical |
|---|---|---|---|---|
| 1 | vtk-kernel.renewal-budget | VTK-02 | gate KERNELS | QUALIFIED |
| 2 | vtk-kernel.renewal-classification | VTK-03 | gate KERNELS | QUALIFIED |
| 3 | vtk-kernel.renewal-decision | VTK-03 | gate KERNELS | QUALIFIED |
| 4 | vtk-kernel.editor-auto-approval | VTK-04 | gate KERNELS | QUALIFIED |
| 5 | vtk-kernel.multi-target-aggregation | VTK-07 | gate KERNELS | QUALIFIED |
| 6 | vtk-kernel.local-receipt-gate | VTK-06 | gate KERNELS | QUALIFIED |
| 7 | vtk-kernel.local-observed-subject | VTK-06 | gate KERNELS | QUALIFIED |
| 8 | vtk10.elm-obligation-eligibility | VTK-10 | ACT-local (not in gate roster) | QUALIFIED |
| 9 | vtk-target.vtk-rid-recovery-attribution | VTK-RID | gate target | QUALIFIED |
| 10 | vtk-target.vtk-toca-terminal-authority | VTK-TOCA | gate target | QUALIFIED |
| 11 | vtk-target.toca.committed-handoff-settlement | VTK-TOCA-C5 | gate target | QUALIFIED |
| 12 | vtk-target.vtk-08-completion-admission | VTK-08 | gate target | QUALIFIED |
| 13 | vtk-target.vtk-09-publication-fencing | VTK-09 | gate target | QUALIFIED |
| 14 | vtk-target.vtk-aa-01-auto-approval-authority | VTK-AA | gate target | QUALIFIED |
| 15 | vtk05.background-delivery-authority | VTK-05 | none | NOT_QUALIFIED |
| 16 | vtk01.feasibility-closure | VTK-01 | research only | PARTIAL |
| 17 | vtk-family.cfp | VTK-CFP | none (artifacts only) | UNKNOWN |
| 18 | vtk-family.ca-token-accounting | VTK-CA | none | UNKNOWN |
| 19 | vtk-family.bwa-structured-join | VTK-BWA | gate-REFERENCED only | PARTIAL |
| 20 | vtk-family.vcc04a-reclamation-kernel | VCC-04A | none | UNKNOWN |
| 21 | vtk-family.vcc04b-completion-intent-lifecycle | VCC-04B | none | UNKNOWN |

Historical totals: **QUALIFIED 14 / PARTIAL 2 / NOT_QUALIFIED 1 / UNKNOWN 4**.

## Rules applied

- A subject is counted **once**. VTK-04's own ACT closed `D2…PARTIAL`; the *kernel*
  `editor-auto-approval` was qualified later by the canonical unscoped gate run recorded in
  `ACT-CLINEMM-VTK-07-C3` — recorded as one subject, with the supersession noted, never double-counted.
- Presence of `.dfy`/`.ts` files under `verification/` is **not** a qualification. CFP, CA, VCC-04A/B
  and VTK-05 have artifacts but no roster registration and no receipt located → UNKNOWN /
  NOT_QUALIFIED, never promoted here.
- Historical disposition is a historical fact. It is **not** the freshness claim of this ACT.

## Freshness bindings established in THIS ACT (probe-covered = 8 subjects)

| subject | receipt kind | receipt |
|---|---|---|
| 7 gate kernels | `gate-canonical-receipt-json` | `.factory/evidence/ACT-CLINEMM-VTK-07-C3-CANONICAL-EVIDENCE-INTEGRATION-01/raw/canonical-normal-receipt.json` (scopes BASE_PROOF_QUALIFICATION + EXECUTABLE_QUALIFICATION + FINAL_COMPOSED_QUALIFICATION, all PASS) |
| vtk10.elm-obligation-eligibility | `sha256-manifest` | `.factory/evidence/ACT-CLINEMM-VTK-10-02-…/w5/MANIFEST.txt` (16 input files + 4 excluded evidence files) |
| vtk05.background-delivery-authority | `none` (declared) | — |

Remaining 12 subjects: `freshnessBinding: null` → probe reports **UNKNOWN**
(`FRESHNESS_BINDING_NOT_ESTABLISHED_IN_THIS_ACT`), never CURRENT. That is the honest coverage boundary of CQ-01.

## Dependency edges registered (used ONLY to propagate "not CURRENT")

- `vtk-kernel.multi-target-aggregation` → `vtk-kernel.editor-auto-approval`
  Evidence: `kernels.ts#COMPOSITION.members = [vtk04.editor-auto-approval, vtk07.multi-target-authorization]`,
  `requiredDeclarations = [aggregateClassifications, evaluateEditAutoApproval, ComposedDecision]`,
  receipt scope `FINAL_COMPOSED_QUALIFICATION`. No proof composition is inferred from the edge.
