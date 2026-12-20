# ACT-CLINEMM-CHP-04-B — W0 recon receipt

## Existing files inspected (actual)
- `factory/scripts/harness-parity/advance-comparison-snapshot.ts` (291 lines): CHP-04-A repeat-advance
  helper. Preflights identity/key/output-collision BEFORE any byte is written; snapshot keys are
  immutable; `inventory.snapshots` is append-only; per-key `superseded_comparison_pins`;
  `--act-id`, `--root`, `--content-reviewed`. Writes leaves + pins/source-inventory/capabilities
  repositories.clinemm. ClineMM-only (`--clinemm-repo`/`--commit`/`--tree`).
- `classify.ts` — `classifyLeaf`, closed `LEAF_CLASSES`, `PRODUCT_ROOTS`, `isProductBearingLeaf`.
- `collect-source-inventory.ts` — `parseLsTreeLong`, `serialiseLeaves` (committed tree only;
  symlink blob not dereferenced; gitlink leaf typed commit, contents not attributed).
- `validate.ts` — pure `validate(input)` + `loadRepositoryDocuments(root)`; identity, leaf
  accounting, anchors, promotion guards, gate provenance, coverage.
- `render-matrix.ts` — four deterministic renderers (`renderMarkdown`, `renderCsv`,
  `renderDecisionSummary`, `renderClaimCards`) + `PROJECTION_*` paths.
- `reconcile-seed.ts` — seed reconciliation (not used by this ACT).
- `advance-comparison-snapshot.test.ts`, `validate.test.ts`, `validate.chp02.test.ts`,
  `validate.chp02c1.test.ts` — 41 existing tests (preserved; 0 divergence).
- `factory/inventories/harness-parity/{pins,source-inventory,capabilities,coverage}.json` +
  `leaves/*` — canonical paths discovered, not duplicated.
- CHP-04-A handoff (`maintenance-handoff.md`, `epoch-receipt.json`, `operator-decision-brief.md`,
  `priority-review.md`, `negative-searches.txt`, `leaf-drift.txt`, `custody-and-pins.txt`);
  CHP-03 (`decision-brief-and-handoff.md`, `readiness-and-admission-map.md`,
  `custody-and-pins.txt`, `report.md`).

## Callable seams reused
- `advance-comparison-snapshot.ts` invoked as a subprocess against a fresh private `--root`
  (never against the accepted root). Its preflight is the only mutation guard needed.
- `validate()` + `loadRepositoryDocuments(stageRoot)` validate the staged candidate.
- `render*` functions render the four candidate projections inside the stage.
- `classifyLeaf` / `isProductBearingLeaf` classify candidate leaves.
- `parseLsTreeLong` / `serialiseLeaves` classify candidate leaves in fixtures.

## Minimum orchestration added (single CLI)
`factory/scripts/harness-parity/maintain-comparison.ts` — one Bun/TypeScript CLI:
- `--mode detect` — read-only drift detection, deterministic JSON + concise human summary.
- `--mode stage` — fresh private stage root, mechanical advance via the existing helper,
  mechanical rebind of ONLY unchanged anchors, optional review receipt application,
  validator + four renders (twice), `candidate-manifest.json` with document/projection digests.
- `--mode publish` — publication gate; re-verifies receipt binding, stage digests, validator,
  render determinism, immutability, non-product delta, clean worktree; publishes ONE local Git
  commit via plumbing only when `--authorize-publish` is given.

## Existing workflow conventions / CI-retirement recon
- `.github/workflows/` contains `vtk-qualification-freshness.yml` (contents: read, trusted-context
  gates, no secrets in artifacts), `quality-floor.yml` (contents: read), publish/test workflows.
- No concurrent CI-retirement decision was found in `docs/`, `.factory/`, `factory/` or the
  workflow files. No retired job was revived and no unrelated workflow was modified.
- Workflow added: `.github/workflows/harness-parity-drift.yml` — weekly Monday 07:37 UTC schedule
  + `workflow_dispatch`, `permissions: contents: read`, timeout 15 min, existing repo-standard
  actions only (`actions/checkout@v4`, `oven-sh/setup-bun@v2`, `actions/upload-artifact@v4`),
  no secrets, no write, no publication capability. Committed locally only; NOT pushed and NOT
  hosted-activated.

## Safe inputs / unavailable observations
- Approved local object custody: canonical repository objects (CHP-04-A entry 2767b0f3, ENTRY
  88f059d8) and preserved bare `/private/tmp/chp-opencode-stable` (tag v2.6.6).
- No release-metadata network call was made: release observation is offline -> METADATA_UNAVAILABLE.
- Newer OpenCode stable release not verifiable without upstream fetch (prohibited). New-stable
  handling is therefore exercised by inert fixtures only.
- OpenCode stable-side staging/advancement is NOT implemented: the existing advance helper is
  ClineMM-only and no concrete tested local candidate requires it. Exact missing admission:
  "a concrete, locally custody-verified OpenCode stable candidate plus an OpenCode-side advance
  path (the incumbent helper accepts only --clinemm-repo)".

## Frozen input/output contract
See `drift-contract.md` (drift/disposition vocabulary, affected-row dependency representation,
review receipt schema and acceptance gate).
