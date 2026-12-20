# ACT-CLINEMM-CHP-02 — Bidirectional semantic capability comparison

| Field | Value |
|---|---|
| ACT_ID | ACT-CLINEMM-CHP-02 |
| CLASSIFICATION | COMPARATIVE_RECON_AND_SOURCE_QUALIFICATION |
| PRIMARY_EPISTEMIC_PURPOSE | Normalize and compare actual behavioral contracts across two pinned harnesses |
| PARENT | ACT-CLINEMM-CHP-01 (accepted D1, source-inventory baseline only) |
| PRIORITY | P1 |
| ENTRY_AUTHORIZATION | GO; bounded promotion-validator correction required before any comparative promotion |
| PRODUCT_DELTA | None intended; catalogue, comparator validation, generated projections and evidence only |
| DEPLOYMENT | No push, release, VSIX build/install, or upstream code execution |
| TERMINAL_DISPOSITION | D2 CHP02_SEMANTIC_COMPARISON_PARTIAL (bounds in §Limitations) |

## What this ACT delivers

W1 (bounded promotion-validator correction) is proven RED→GREEN; W2/W3 deliver a
source-qualified bilateral comparison and a reconciled catalogue; W4 delivers
deterministic generated projections. Full semantic normalization of all 94
candidates and all Priority-A surfaces remains pending → **D2**.

### Artifacts (delta on the CHP-01 substrate)

| Artifact | Role |
|---|---|
| `factory/scripts/harness-parity/validate.ts` | Bounded repair: side identity (PV2), required identity (PV4), comparison transitions (PV1), evidence/anchor binding, side/profile/pin gate provenance (PV3) |
| `factory/scripts/harness-parity/validate.chp02.test.ts` | 12 CHP-02 fixtures: PV1–PV4 rejection, 4 positive controls, 2 JSON-loading-path tests |
| `factory/scripts/harness-parity/render-matrix.ts` | Adds generated `chp-decision-summary.md` and `chp-claim-cards.md` |
| `factory/schemas/harness-parity.capabilities.schema.json` | Backward-compatible optional contract dimensions and gate side/profile/pin fields |
| `factory/inventories/harness-parity/capabilities.json` | `policy.permissions` qualified (PARTIAL_OVERLAP); 94 ids conserved |
| `factory/inventories/harness-parity/coverage.json` | 20 PARTIAL rows annotated with CHP-02 status, anchors and deferred scopes |
| `docs/upstream-parity/chp-capability-matrix.{md,csv}` + `chp-decision-summary.md` + `chp-claim-cards.md` | GENERATED projections |
| `.factory/evidence/ACT-CLINEMM-CHP-02/` | RED/GREEN, validation, determinism, drift correction, terminal report, SHA256SUMS |

## W0 — custody

ClineMM `s1onique/clinemm` main, clean, two protected stashes untouched.
OpenCode stable `v2.6.6` = bd15a6c… / tree 2ecf21… (bare shallow snapshot, never
checked out). OpenCode dev 285ae0a4… observed but absent from local custody (no
dev claim). Comparison pin == inventory pin; no pin advance; CHP-01 evidence
preserved unchanged.

## W1 — promotion-validator correction

See `.factory/evidence/ACT-CLINEMM-CHP-02/w1-red.txt` (RED: PV1/PV3/PV4 returned
`[]`, PV2 returned only `ANCHOR_EXISTS`) and `fixtures.txt` (GREEN: 24 pass,
0 fail across the conserved CHP-01 fixtures and the CHP-02 fixtures).
`validation-pass.txt`: real-data CLI PASS, 94 capabilities, 0 failures, exit 0.

## W2/W3 — catalogue and comparison

All 94 original ids conserved (0 new, 0 split, 0 merged). One capability is
source-qualified: `policy.permissions` → PARTIAL_OVERLAP (OpenCode permission +
policy + config-default anchors vs ClineMM sdk-tool-policies + editor-path
anchors, both STATIC_PRODUCTION_PATH at the pinned trees). 93 remain UNQUALIFIED
with documented reopen conditions. Corrected drift: 222 observations = 217
unchanged + 5 object-id-changed (all ClineMM directory anchors; directory drift
is not semantic change) + 0 path-absent.

## W4 — projections

Rendered twice; identical SHA-256 (see `determinism.txt`). No parity percentage
(no finite denominator). No economic claim from structural comparison (CHP-03).

## Limitations / reopen conditions

Semantic qualification is partial. 93 candidates and all Priority-A surfaces
(durable admission, revision-safe editing, completion authority, formal
correspondence, resource admission, compaction/instruction provenance) require
registration+consumer+policy anchors at both pins, a normalized contract, and a
CHP-03 physical witness. No live qualification; no hosted-service claim; OpenCode
specs/v2 are comparison inputs only.

## Next ACT admission

`CHP-03` — selected comparative executable witnesses in operator-approved
isolated environments; `CHP-04` — incremental refresh/drift.
