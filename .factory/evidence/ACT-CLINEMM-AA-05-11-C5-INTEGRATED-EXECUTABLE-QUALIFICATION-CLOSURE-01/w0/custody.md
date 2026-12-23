# W0 — custody and candidate readiness

## Designated qualification checkout (clean)
- Path: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` (clinemm-fourth)
- Branch: `main`
- ENTRY HEAD = `63276e6f5157f1b6cc2fa44c3143e73fd13a9f90` (== ACT authoring anchor, C4 evidence successor)
- ENTRY TREE = `79e9a2de93f07ab3db02aadd2c8413458633f9ee` (== ACT authoring anchor)
- `git status --short`: EMPTY at entry (clean). No unexpected tracked dirt → no P0 custody stop.
- Protected stash preserved: `stash@{0}` "SEP01-baseline-vscode" (untouched).
- Foreign/prunable worktrees observed under `/private/tmp` (acos-base-0f9, ci03-absence, ci03-red, wt-bjcc04c1) — left untouched.
- No autonomous fetch/pull/merge/cherry-pick/reset/push/stash manipulation was performed.

## Predecessor custody verified
- C4 source/test/model subject: `73cc08612123c4ba6b91482dacbf26cc382b77bd` / tree `47458bdd60b51eeba3f2aacc6d39404807ef5111`.
- C4 evidence successor: `63276e6f5157f1b6cc2fa44c3143e73fd13a9f90` / tree `79e9a2de93f07ab3db02aadd2c8413458633f9ee` (verified present, clean).
- C4 evidence manifest `.factory/evidence/ACT-CLINEMM-AA-05-11-C4-.../SHA256SUMS`: independently re-checked **30/30 OK** on this host.
- C4/C3/C2/C1 evidence directories all present. Prior evidence preserved byte-for-byte.

## Toolchain (discovered)
- bun `1.4.4` (`~/.bun/bin/bun`), Node runtime via bunx (no standalone `node` binary on PATH).
- Dafny `4.11.0` (`/run/current-system/sw/bin/dafny`).
- Galois Dafny runtime dependency `bignumber.js` resolved under `tools/formal-verification/node_modules`.

## Separate source-closure vs canonical-integration status
- Source closure: executed on this C4 custody checkout (W1–W4 all executable dimensions).
- Canonical packaging checkout `clinemm` (authoring anchor `2f23cc22a31b7e014150f1603a24b5c268eb9622`): C4 correction NOT integrated there; operator-owned. No autonomous integration performed. Canonical source-admission = NOT_EXECUTED.
