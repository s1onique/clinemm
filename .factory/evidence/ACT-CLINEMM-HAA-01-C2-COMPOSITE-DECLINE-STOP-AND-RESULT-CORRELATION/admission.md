# ACT-CLINEMM-HAA-01-C2 — Admission and custody

## Entry (admission)
- Checkout origin: git@github.com:s1onique/clinemm.git
- ENTRY_HEAD: 86882704e7b9e89a4b2c98dcf99390b655d31598
- ENTRY_TREE: 27cb463092347be5cb1ac9301becfb95a8983346
- branch: main, upstream: origin/main
- tracked working tree: clean; stashes: none; worktrees: single

## Predecessor custody
- Parent HAA-01 manifest verified at entry: 12/12 OK.
- C1 manifest verified at entry: 17/17 OK.
- Actual C1 subject ancestry reconciled: test commit 5b93cf753 + evidence 86882704e; the
  C1-reported subject 3975e4b/d81e602 are historical hashes not present as ancestors.
  (Ancestry note preserved; historical hashes are not an admission floor.)

## Qualification subject (test-only commit)
- HEAD: 0fcf622bb769fbcfd77609223c49d55b84a4a6e3
- TREE: 65b0594151a6fe1fe9d73ba4af8d0b3d5964ad0b
- Delta: ONE new test file only —
  apps/vscode/src/sdk/__tests__/act-clinemm-haa-01-c2.composite-decline-stop-result-correlation.host.test.ts
- production_delta: NONE_REQUIRED (no src/public-interface/env-default/authority change)

## Build prerequisite (gitignored, no tracked delta)
- sdk/packages/shared dist and sdk/packages/agents dist were stale (built 2026-12-17,
  pre-dating the RP-06 admission guard committed 599faab6a on 2026-12-19). Rebuilt from
  committed src so the runtime admission guard is present. See raw/00-prereq-stale-dist.txt.
