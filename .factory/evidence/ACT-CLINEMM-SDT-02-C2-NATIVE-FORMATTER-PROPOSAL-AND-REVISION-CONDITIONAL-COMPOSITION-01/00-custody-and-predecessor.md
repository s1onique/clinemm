# 00 — W0 custody, predecessor conservation and toolchain

## Actual repository identity

* Root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
* Origin: `git@github.com:s1onique/clinemm.git`, branch `main`
* ENTRY_HEAD `641cbe17ac2f2a1dbecbafb087930d341ed231c3` / ENTRY_TREE `cfd038064d1573b57d9dbceaa5af02785acaf2a6`
* Entry working tree: clean tracked/staged state; no active Git operation
  (no rebase/merge lock, no `MERGE_HEAD`).

## Predecessor conservation

* Accepted prerequisite: `ACT-CLINEMM-SDT-02-C1-C2-ADAPTER-FINAL-SOURCE-CLOSURE-AND-DOGFOOD-HANDOFF-01`,
  D1 `SDT02_C1_C2_ADAPTER_SOURCE_CLOSED_DOGFOOD_HANDOFF_READY`. Reported subject
  `650569fb9576737c1d8a4d3468128f8991663b39`, FINAL `a4faf5dd08425bfb7558ee8153cf0275f30ec248`.
  These SHAs are custody hints, not ancestry floors.
* Predecessor evidence manifest verified byte-intact here:
  `sha256sum -c .factory/evidence/ACT-CLINEMM-SDT-02-C1-C2-.../SHA256SUMS` → exit 0,
  **27/27 OK** (`w0-predecessor-manifest-verify.txt`).
* Delivered adapter source (`revision-conditional-editor-mutation.ts`,
  `revision-conditional-editor-mutation-vscode-host.ts`) was byte-identical to the
  predecessor FINAL at entry; the W1 identity correction below is the only adapter change.
  `merge-base` = `f13a3aa8c` (SDT-02-C1-C1); the predecessor SHAs are not ancestors.
* Protected stash `stash@{0}: SEP01-baseline-vscode` preserved untouched.
* Four prunable foreign worktrees (`/private/tmp/acos-base-0f9`, `ci03-absence`, `ci03-red`,
  `wt-bjcc04c1`) left untouched. No pull/rebase/stash-pop/prune performed.
* C1 (98 rows) and C1-C1 (117 rows) historical proof/oracle lineage conserved — the frozen
  predecessor models were NOT rewritten; the successor model `include`s the C1-C2 model.

## Toolchain context

* `bun` at `/opt/homebrew/bin/bun` (1.3.14); `node` absent on PATH (bun is the runtime).
* `dafny` 4.11.0 at `/run/current-system/sw/bin/dafny`.
* No auto-install, no PATH-absence inference.
