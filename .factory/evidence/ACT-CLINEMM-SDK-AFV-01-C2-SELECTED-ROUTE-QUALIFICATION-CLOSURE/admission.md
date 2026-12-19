# ACT-CLINEMM-SDK-AFV-01-C2 — Admission and entry trust

ACT_ID=ACT-CLINEMM-SDK-AFV-01-C2-SELECTED-ROUTE-QUALIFICATION-CLOSURE

## Entry (W0 custody)
- origin: git@github.com:s1onique/clinemm.git
- ENTRY_HEAD: 17b1389a5e0445d86d25677bd68c258e0363a3fa
- ENTRY_TREE: 2ade37ea656afd2099ec9d1df75cfd9f75bd43e1
- branch: main (upstream origin/main)
- tracked/staged cleanliness: `git status --short` empty at entry
- protected stash preserved untouched: stash@{0} ("On main: SEP01-baseline-vscode")
- foreign worktrees preserved untouched: /private/tmp/acos-base-0f9, /private/tmp/wt-bjcc04c1
- no active merge/rebase/cherry-pick at entry (`.git/AUTO_MERGE` was a benign stale pseudo-ref
  equal to HEAD's tree; reflog showed an earlier `pull --rebase`)
- toolchain (actual, not assumed): bun 1.3.14 at /opt/homebrew/bin/bun (not on default PATH),
  node v26.0.0, vitest 4.1.10, vite 8.2.1. NOTE: C1 reported bun 1.4.4; this run observed
  bun 1.3.14 — recorded divergence, not treated as an error.

## Conserved parent (SDK-AFV-01-C1)
- C1 subject b3d985599121836c50f9c5429412b86443276325 and C1 evidence successor
  badd46329d626f5857bc1c660d62f394251e22a2 are both ancestors of ENTRY_HEAD
  (raw/00-identity.txt: C1_SUBJECT_ANCESTOR=YES, C1_EVIDENCE_ANCESTOR=YES).
- C1 disposition SDK_ARTIFACT_FRESHNESS_GUARD_PARTIAL (C1-D2) preserved; not rewritten.
- AFV-01 dossier manifest verified 16/16 OK; C1 dossier manifest verified 21/21 OK
  (bytes untouched, no backfill, no rewrite).
- Historical whitespace diagnostic from C1 recorded as P2; frozen evidence not modified.
- HAA/VTK-AA parent dispositions remain unchanged.

## Scope
Bounded fix-forward of the existing SDK artifact freshness launcher on the single
gate-owned route vscode-vitest-base-sdk-route. Delivery target: source-qualified,
NOT live/deployed. Operator retains VSIX ownership; no VSIX built/installed by this ACT.
No new qualification platform, no central Factory/VTK receipt ingress invented
(Q03 stays EXCLUDED_NO_NEW_PLATFORM).

## Actual seam and imported modules (W0 inventory)
- Route profile: SUPPORTED_ROUTE_PROFILE in factory/scripts/sdk-artifact-freshness.ts
  - config: apps/vscode/vitest.config.ts ; baseDir: apps/vscode
  - requiredSpecifiers (compiled): @cline/shared, @cline/llms, @cline/agents
  - requiredSourceDirectSpecifiers: @cline/core (source stub
    apps/vscode/src/test/cline-core-vitest-stub.ts)
- Launcher: factory/scripts/run-sdk-qualified-witness.ts (package script
  verify:sdk-qualified-witness) — sole qualifying entrypoint; bare `vitest run` is
  ordinary developer execution and NOT qualified.
- W1 findings reproduced before edit: C2-F1 (`isProducedRegularOutput` accepted a
  zero-byte file because it tested sha256 hex-string length); C2-F2 (`@cline/core`
  was classified `foreign` because the base route aliases it to a repo-internal stub).
- W2 loading mode established by a real probe: compiled @cline/{shared,llms,agents}/dist/*
  are LOADED+TRANSFORMED inlined via the Vitest module runner (not externalized);
  @cline/core loads the stub plus sdk/packages/core/src/**. Claims are limited to
  RESOLVED / LOADED / TRANSFORMED — evaluation is NOT claimed.
- Selected witnesses (relative to apps/vscode): the four canonical HAA/VTK witnesses
  with baseline counts 3 / 7 / 11 / 12 (= 33).
