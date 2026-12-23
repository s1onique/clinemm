# ACT-CLINEMM-HAA-04-05 — FORMAL COVERAGE (consolidated references)

This ACT adds **no new proof**, no new model and no new theorem. It consolidates the
bounded HAA-04 formal coverage that already exists and points at the immutable evidence
roots instead of copying their logs.

## HAA-04 formal artefacts (immutable, per-stage)

| Stage | Model / harness / correspondence | Executed receipt (immutable path) | Result |
|---|---|---|---|
| HAA-04-01-C1 | `tools/formal-verification/verification/haa0401.shape-invariant-tool-result-projection.dfy`, `haa0401.projection-harness.dfy`, `haa0401.projection-cross-check.ts` | `.factory/acts/ACT-CLINEMM-HAA-04-01-C1/haa0401c1-dafny-verify.txt`, `...-dafny-audit.txt`, `haa0401-cross-check-rows.txt` | 52 verified / 0 errors; 17-row correspondence |
| HAA-04-02-C2 | composed structured-aggregate model (see `ACT-CLINEMM-HAA-04-02-C2/formal-coverage.md`) | `haa0402c2-dafny-verify-included.txt`, `...-dafny-audit.txt`, `haa0402c2-cross-check-rows.txt`, `haa0402c2-mutants-receipt.json` | include set 176 / 0; mutants rejected |
| HAA-04-03 kernel + C5 | `ACT-CLINEMM-HAA-04-03/` + `ACT-CLINEMM-HAA-04-03-C5/formal-coverage.md` | `haa0403c5-dafny-model.txt`, `...-dafny-audit.txt`, `haa0403c5-model-oracle-rows.txt`, `haa0403c5-mutants-receipt.json` | kernel 49/0; C5 100/0; 13 mutants |
| HAA-04-03 C6-C1..C8 | `haa0403c6c1.scope-comparability.dfy` → `haa0403c7...` → `haa0403c7c2.archive-scope-qualification.dfy` chain | `ACT-CLINEMM-HAA-04-03-C6-C1/haa0403c6c1-dafny-model.txt`, `ACT-CLINEMM-HAA-04-03-C7-C2-C1/raw-c7c2-dafny-verify.log`, `ACT-CLINEMM-HAA-04-03-C8/c8-dafny-verify.log` | C6-C1 100/0; C7 130/0; C7-C1 158/0; C7-C2 200/0; C8 200/0 |
| HAA-04-04 | `tools/formal-verification/verification/haa0404.compaction-economics-composition.dfy` (+ `haa0404.harness.dfy`, `haa0404.mutants.ts`, `haa0404.cross-check.ts`) | `ACT-CLINEMM-HAA-04-04/haa0404-dafny-verify.log`, `haa0404-dafny-audit.log`, `haa0404-mutants-receipt.json`, `haa0404-correspondence-receipt.json` | 239 verified / 0; audit 0 findings; 6/6 mutants rejected; 21 rows / 26 oracle rows / 0 failures |

## Composition / supersession (why a stale hash is not a proof failure)

`haa0404.compaction-economics-composition.dfy` `include`s
`haa0403c7c2.archive-scope-qualification.dfy`, which transitively includes
`haa0403c7c1` → `haa0403c7` → `haa0403c6c1` → `haa0403.context-economics-attribution.dfy`.
The single `dafny verify --verify-included-files` run (239 verified, 0 errors) therefore
re-verifies the incumbent chain in the same closure. That is how the HAA-04-01 projection
theorem is conserved after the C1/C2 composition changed the two bound repo-root source
files: through the accepted composed models, not through a blind current-hash match.

## Audit vs no-bypass scan (kept distinct)

* **Executed audit receipt**: `ACT-CLINEMM-HAA-04-04/haa0404-dafny-audit.log`, sha256
  `c40b7394c6b9c33baae94cdd718de528c1db1ce60d663d1601a016c2aa00d9ed` — the actual
  `dafny audit haa0404.compaction-economics-composition.dfy` run with 0 findings.
* **Static no-bypass scan**: a separate textual scan (comment-stripped) of model + harness
  for `assume` / `{:axiom}` / `{:verify false}` / `expect` / `{:extern}`. It is NOT an
  executed audit and is not reported as one.

## This ACT's own executed gates (fresh, current source)

| Gate | Command | Result | Receipt |
|---|---|---|---|
| Predecessor evidence integrity | `bun /tmp/haa0405-manifest-verify.ts` (read-only sha256 over every listed file) | 179 OK / 2 expected-supersession source mismatches | `haa0405-predecessor-manifest-verify.log` |
| SDK artifact freshness | `bun run verify:sdk-artifact-freshness` | `FRESH_AFTER_REBUILD`, exit 0 | `haa0405-sdk-artifact-freshness.log` |
| `@cline/core` dist rebuild | `bun run build` in `sdk/packages/core` | exit 0 | `haa0405-core-dist-rebuild.log` |
| C1/C2 text + structured witnesses | vitest, 4 files in `@cline/core` | 33/33 | `haa0405-c1c2.log` |
| Dogfood activation / C4 / archive scope | vitest, 3 files in `apps/vscode` | 19/19 | `haa0405-dogfood.log` |
| 04-04 compaction economics witness | vitest, 1 file in `@cline/core` | 7/7 | `haa0405-c04.log` |
| Repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | PASS (25508 tracked paths) | `haa0405-repository-hygiene.log` |
| Extension typecheck | `bunx tsc --noEmit` in `apps/vscode` | exit 0, 0 lines | `haa0405-extension-typecheck.log` |
