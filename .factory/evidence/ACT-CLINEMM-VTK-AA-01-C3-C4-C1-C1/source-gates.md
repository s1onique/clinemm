# Full source gates and baselines (on the committed subject)

Subject: HEAD ecae558c71049092d9125cc934ee7b3c26bcc0e5, TREE 2fe04e0471611ae76f5b8aa1c73c06610f671a31
(tracked worktree clean).

## repository-hygiene

`bun run verify:repository-hygiene` (factory/scripts/check-repository-hygiene.ts)
→ PASS: 20039 tracked paths, 0 ephemeral root fixtures. exit 0.
Raw: repo-hygiene.log

## extension-typecheck (apps/vscode check-types)

`bun run check-types` = protos + `bunx tsc --noEmit` +
`bunx tsc -p tsconfig.vscode-compat.json --noEmit` + webview tsc (app + node).
→ EXIT=0 (all four stages green). No ACT-owned type errors.
Note: bun/bunx are not on the default PATH in this shell; invoked with
PATH=/opt/homebrew/bin:$PATH. An earlier attempt failed only with bunx-not-found
(exit 127) before any typecheck ran; the corrected run is the one recorded here.
Raw: vscode-checktypes.log

## Note on the AA gate test suite

- tools/formal-verification/gate/vtk-qualify.test.ts: 106 pass / 0 fail
  (gate-full-tests.log).
- Targeted AA subset: 4 incumbent AA01 tests pass (gate-aa-tests.log) and the
  5 W0 required-coverage tests pass (separate filter).
