# W1 — Canonical compiled artifact and reproducibility (measured)

## Independent clean builds (both from the immutable committed subject)

Subject materialised with `git archive HEAD` into two ACT-owned disposable
contexts `/tmp/cq05/b1` and `/tmp/cq05/b2` (each: the tracked
`apps/vscode/elm/task-work-ledger` subtree, `scripts/elm_toolchain.sh` and the
tracked compiler `apps/vscode/elm/completion-authority/vendor/{elm,elm.version,elm.sha256}`).
Each context had its own `ELM_HOME` copy (`/tmp/cq05/elm-home-b1|b2`, made
writable) and NO preexisting `elm-stuff/` and NO `vendor/task-work-ledger.js`.
No preexisting built bundle was reused or copied into either context.

Command (identical in both contexts):
`bash scripts/build-elm.sh` with
`ELM_HOME=/tmp/cq05/elm-home-bN`, `NODE_BIN=/opt/homebrew/bin/node`.

The compiler used is the repository-tracked, committed Elm 0.19.2
(`apps/vscode/elm/completion-authority/vendor/elm`,
sha256 `3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b`), which
matches `build.json compilerIdentity`. The host `/run/current-system/sw/bin/elm`
is 0.19.1 and the resolver fails closed on it, so it was not used.

Observed results:

| build | exit | byte size | sha256 |
| --- | --- | --- | --- |
| independent build 1 | 0 | 230399 | `3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c` |
| independent build 2 | 0 | 230399 | `3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c` |

- `cmp -l b1/.../task-work-ledger.js b2/.../task-work-ledger.js` exit 0 → the
  raw JS bytes are identical (not a semantic normalisation).
- `vendor/task-work-ledger.js.build.json` is byte-identical between the two
  builds (no nondeterministic metadata observed in the load-bearing document).
- Both builds recorded `buildInputDigest =
  sha256:ec98d3524a5ab98f58b8c6fb9cfd911ee62c464f270f225911d1cad3eee26c2e`
  before and after compilation (the publication conservation check passed).
- Both built digests equal the recorded `artifactDigest` in the incumbent
  `build.json` and the bytes present at the production consumer path
  `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`
  (`cmp` against build 1 exit 0; same `build.json`).
