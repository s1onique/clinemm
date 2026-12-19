# ACT-CLINEMM-SDK-AFV-01-C2 — Admission and entry trust

ACT_ID=ACT-CLINEMM-SDK-AFV-01-C2-SELECTED-ROUTE-QUALIFICATION-CLOSURE

## Entry (W0 custody)
- origin: git@github.com:s1onique/clinemm.git
- ENTRY_HEAD: eee2aaa0c33688e09ce40703d1d46c2716b2c853
- ENTRY_TREE: c968cbc9dc8d72e699542c62608c135dad17027e
- branch: main (upstream origin/main); tracked/staged cleanliness: `git status --short` empty at entry
- protected stashes preserved untouched: stash@{0} "On main: daf01-wip", stash@{1} "WIP on main: b2bf0c6c1 ..."
- foreign worktrees preserved untouched (prunable /private/tmp/* entries left as-is)
- no active merge/rebase/cherry-pick at entry
- toolchain (actual, not assumed): bun 1.3.14 at /opt/homebrew/bin/bun, node v26.0.0,
  vitest 4.1.10, vite 8.2.1. NOTE: C1 reported bun 1.4.4; this run observed bun 1.3.14
  — recorded divergence, not treated as an error.

## Conserved parent (SDK-AFV-01-C1)
- C1 subject b3d985599 (tree d629c06aa2cc33fb051056e56ff0c20d576be1c8) and C1 evidence
  successor badd46329 (tree 1501b37016c8157f2f3feaed1f57b5a720714a1e) MATCH the reported
  identities and are ancestors of ENTRY_HEAD.
- C1 disposition C1-D2 PARTIAL preserved; not rewritten.
- AFV-01 dossier manifest verified 16/16 OK; C1 dossier manifest verified 21/21 OK
  (bytes untouched, no backfill, no rewrite).
- Historical whitespace diagnostic recorded as P2; frozen evidence not modified.
- HAA/VTK-AA parent dispositions unchanged.

## Scope
Bounded fix-forward of the existing SDK artifact freshness launcher on the single
gate-owned route vscode-vitest-base-sdk-route. Delivery target: source-qualified,
NOT live/deployed. Operator retains VSIX ownership; no VSIX built/installed by this ACT.
No new qualification platform; central Factory/VTK receipt ingress is EXCLUDED_NO_NEW_PLATFORM (Q03).

## Actual seam and imported modules (W0 inventory)
- Route profile: SUPPORTED_ROUTE_PROFILE in factory/scripts/sdk-artifact-freshness.ts
  - config: apps/vscode/vitest.config.ts; baseDir: apps/vscode
  - requiredSpecifiers (compiled): @cline/shared, @cline/llms, @cline/agents
  - requiredSourceDirectSpecifiers: @cline/core (source stub
    apps/vscode/src/test/cline-core-vitest-stub.ts)
- Launcher: factory/scripts/run-sdk-qualified-witness.ts (package script
  verify:sdk-qualified-witness) — sole qualifying entrypoint; bare `vitest run` is
  ordinary developer execution and NOT qualified.
- Cross-clone provenance reconciliation (raw/01-cross-clone-reconciliation.txt): the C2
  source delta was authored in sibling clone clinemm-fourth at subject 6ca30b0 and rebased
  into this canonical checkout as 77ea52f87 (source) / 8fdd2be9a (Q01 control) / b7086a590
  (dossier). Object 6ca30b0/tree b7b4417 is absent from this repo. The qualification was
  RE-EXECUTED in this canonical checkout against frozen subject eee2aaa0c to bind real
  canonical identities (raw/20).
- Selected witnesses (relative to apps/vscode): the four canonical HAA/VTK witnesses with
  baseline counts 3 / 7 / 11 / 12 (= 33).
