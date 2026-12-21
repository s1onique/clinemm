# ACT-CLINEMM-DHP-01 — DSH source inventory and coverage baseline

ACT_ID=ACT-CLINEMM-DHP-01
Epic: EPIC-DHP — DeepSeek Harness Parity
Date: 2026-12-21
Classification: COMPARATIVE_ENGINEERING_INTELLIGENCE
Primary epistemic purpose: RECON_AND_SOURCE_INVENTORY

TERMINAL_DISPOSITION=D1 DHP01_SOURCE_INVENTORY_BASELINE_COMPLETE

## Commit identity

ENTRY_HEAD=272818ad212bce0b87f4530136c2d901f73f9a06
ENTRY_TREE=5a6413cda61e1c6bfe309fee06581843f3167a60
SUBJECT_HEAD=2db0b80a1bf85cb6bf419fe840b7cbd2ff153512
SUBJECT_TREE=528afa909c6197bf917576c4fc9633353b85ec1d
FINAL_HEAD=the evidence-settlement commit that contains this report (a report cannot
carry the hash of the commit that contains it); its parent is SUBJECT_HEAD.

## What this ACT established

A source-bound DeepSeek Harness (DSH) capability inventory compatible with the
accepted CHP OpenCode parity corpus, plus a bidirectional ClineMM ↔ DSH
discovery population. **No parity, superiority, uniqueness, absence or live
qualification is awarded**: every row is `comparison = UNQUALIFIED` and
`intent = UNREVIEWED`.

## Pinned subjects

| Subject | Identity |
|---|---|
| DSH (selected pin) | `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` / tree `50ec9a28326696d59225d524c65c8470f795f14d` |
| DSH pin kind | `PREVIEW_PINNED` — no tag at HEAD; `git describe --tags` = `dsh-v0.3.0-rc.4-258-g9e7a095561` |
| DSH manifest version / licence | `0.3.0-rc.4` / MIT |
| DSH dev head | identical to the selected pin (single local branch `master`), recorded as observation only |
| ClineMM entry subject | `272818ad212bce0b87f4530136c2d901f73f9a06` / tree `5a6413cda61e1c6bfe309fee06581843f3167a60` |
| HAR-01 predecessor | evidence root SHA256SUMS verified OK (15/15); its DSH subject equals the DHP-01 pin (`IDENTITY_MATCH`) |
| CHP accepted epoch | 97 capability ids, catalogue sha256 `b09a0ee032a691357e16f873ea9ad29fe4e1f438c6da5d411f63758283dafa72`; not mutated |

## Canonical DSH data (additive; the accepted CHP epoch is untouched)

| Path | Content |
|---|---|
| `factory/inventories/harness-parity/dsh/pins.dsh.json` | pin custody, PREVIEW_PINNED kind, historical HAR-01 correspondence |
| `factory/inventories/harness-parity/dsh/source-inventory.json` | complete tracked-leaf accounting (26,078 leaves, 0 PENDING) |
| `factory/inventories/harness-parity/dsh/leaves/dsh-9e7a0955611d.*.tsv` | leaf, dir and pending TSVs |
| `factory/inventories/harness-parity/dsh/composition-index.json` | 458 first-party packages, 38 declared bundle patch layers, 200 mounted plugin names |
| `factory/inventories/harness-parity/dsh/capabilities.dsh.json` | 97 inherited CHP ids + 12 DSH-led candidates, 313 resolved anchors |
| `factory/inventories/harness-parity/dsh/coverage.dsh.json` | 13 DSH review-domain coverage rows |

Generated projections (never hand-edited):
`docs/upstream-parity/dhp-dsh-inventory.md`, `docs/upstream-parity/dhp-dsh-inventory.csv`
(109 rows = 97 inherited + 12 DSH-led; hashes in `raw/render-dsh-hashes-run1.txt`,
byte-identical on re-render).

## Accounting summary

- DSH tracked leaves: **26,078 total, 26,078 accounted, 0 PENDING**
  (EXAMINED_CANDIDATE_BEARING 9,758 · DOCUMENTATION 7,127 · TEST_OR_EVIDENCE 7,012 ·
  BUILD_OR_DISTRIBUTION 1,279 · GENERATED_NO_INDEPENDENT_SEMANTIC_AUTHORITY 446 ·
  VENDOR 378 · ASSET 78 · LEGACY 0 · OUT_OF_SCOPE 0).
- DSH composition surfaces: 458 first-party packages, 38 declared bundle patch
  layers, 200 distinct mounted plugin names; 265 packages are named by no shipped
  bundle and are recorded as NOT mounted by a shipped bundle at this pin.
- Capability rows: 97 accepted CHP ids conserved + 12 new DSH-led candidates.
  DSH availability: REACHABLE_GATED 50 (inherited) / 12 (new) · DECLARED_ONLY 17 ·
  UNKNOWN 30. `UNKNOWN` is comparison-pending, never absence.

## Evidence index

- `subjects.json` — pin identities, predecessor custody, limitations.
- `qualification.json` — executed validator/fixture receipts with exit status.
- `raw/harness-parity-tests.log` — `bun test factory/scripts/harness-parity/` (91 pass, 0 fail; 79 pre-existing + 12 new).
- `raw/dsh-validator-receipt.json` — real sidecar validation (`ok: true`, 109 rows vs 97 accepted ids, 26,078 leaf index, 109 rendered rows).
- `raw/render-dsh-*.txt` — determinism receipts (two renders, identical hashes).
- `raw/inventory-hashes.txt` — canonical inventory digests.
- `raw/gate-*.log` — repository governance gates.

## Scope limitations

- Static source inspection only. No DSH code, CLI, tests, plugins or installers
  were executed; no network operation was performed; the upstream checkout was
  not modified.
- `EXAMINED_CANDIDATE_BEARING` is accounting-by-explicit-rule, not content review;
  `contentReviewedCount` is 0 for the DSH snapshot.
- Availability is derived from the pinned composition index; declared gating
  (`disabled` / `disabledExpression`) was recorded, not evaluated.
- Semantic comparison, executable witnesses and adoption decisions belong to
  DHP-02 / DHP-03 / separate adoption ACTs and are NOT authorized here.
