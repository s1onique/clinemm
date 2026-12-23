# ACT-CLINEMM-CCC-01-C4 — ENTRY CUSTODY AND SOURCE BINDING

ENTRY_HEAD: 1441e0415561154188ffd3793babb31ce384cb12
ENTRY_TREE: 2840b1e67301adb974352b1fff05f579e74b4286 (main; clean working tree)
Protected stashes preserved: stash@{0} daf01-wip, stash@{1} durability WIP. No stash was touched.

Ancestry / parent custody verified at entry (no fetch, no checkout switch):
- C3 FINAL 6a54936340591e777b6cb3b43724746d9ba1c695 (tree 6716bd5a102f1cabdbe0353681e7722915109952) is an ancestor of ENTRY_HEAD.
- C3 SUBJECT f027b639c838986833f836b288798c0e6db56a03 (tree e944e73837929645038382b4ab67468d2c1524aa) is an ancestor of C3 FINAL (git diff f027b639c 6a5493634 = evidence successor only: 14 files, all under .factory/evidence/CCC-01-C3).
- C1 evidence manifest: `shasum -a 256 -c SHA256SUMS` 13/13 OK.
- C2 evidence manifest: `shasum -a 256 -c SHA256SUMS` 9/9 OK.
- C3 evidence manifest: `shasum -a 256 -c SHA256SUMS` 13/13 OK.
Frozen predecessor bundles were not edited.

TOOLCHAIN (actual): Bun 1.4.2 ($HOME/.bun/bin/bun; not on PATH), Node v22 runtime through bunx, vitest 4.1.10, TypeScript compiler from the workspace. No dependency install performed.

ACCEPTED INHERITED STATE (unchanged by C4):
- C1 production repair `spanIsValidInOrderPairing` in apps/vscode/src/sdk/initial-message-sanitizer.ts preserved untouched.
- C2 Dafny 4.11.0 receipts (kernel 68 verified / 0 errors, harness 2 verified / 27 executed rows, 13 aligned cases, 6/6 mutants) remain the source-bound formal acceptance. No premise changed; no new Dafny campaign run.
- C3 W0 admitted provider seam and G1-WIRE positive bounded evidence remain accepted.
- C3 PRODUCTION_DELTA = NONE. C4 PRODUCTION_DELTA = NONE (see terminal report).

C4-OWNED DELTA (subject commit):
- apps/vscode/src/sdk/ccc01c4.successor.dispatch.witness.test.ts (NEW)
- apps/vscode/tsconfig.json: added the C4 witness to the incumbent deep-relative witness exclude list
- apps/vscode/tsconfig.ccc01c4.json (NEW): dedicated static-typecheck project for the C4 witness (positive type qualification; not only an exclusion)
No production source was modified by C4.
