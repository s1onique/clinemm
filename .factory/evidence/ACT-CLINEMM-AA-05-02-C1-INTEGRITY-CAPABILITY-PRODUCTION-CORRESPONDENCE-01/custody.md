# W0 — Entry custody (ACT-CLINEMM-AA-05-02-C1)

- ACT_ID: ACT-CLINEMM-AA-05-02-C1-INTEGRITY-CAPABILITY-PRODUCTION-CORRESPONDENCE-01
- DATE: 2026-12-22
- ENTRY_HEAD: f226e1add9591ac6fb9b39b0979389c3fcc91921
- ENTRY_TREE: b75c67b168bc5bd962cb90df4060fd3989f57ce5
  - This equals the **AA-05-02 reported final**, not the AA-05-02 qualifying subject
    (`96a2bf749258de9ebdf31cf69075c23c0b0a045b`). Reconciled on the assigned checkout, not assumed.
- Branch: `main`
- Remotes: `origin` git@github.com:s1onique/clinemm.git (fetch/push); `upstream` https://github.com/cline/cline.git
- Git-operation state: **none** (no MERGE_HEAD / REBASE / CHERRY_PICK / BISECT in `.git`)
- Tracked/staged cleanliness at entry: **clean** (`git status --porcelain=v1` empty)
- Protected stashes preserved unchanged:
  - `stash@{0}: On main: daf01-wip`
  - `stash@{1}: WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency`

## Predecessor custody

- Parent AA-05-02 evidence root `.factory/evidence/ACT-CLINEMM-AA-05-02-SCOPED-INTEGRITY-VERIFICATION-CAPABILITY-01/`
  preserved byte-for-byte: `shasum -a 256 -c SHA256SUMS` → all entries OK (incl. `oracle/expected.sha256`,
  `oracle/fixture-a.txt`, `oracle/fixture-b.txt`, `terminal-report.md`, `witness-receipts.md`).
- Documented residue (not an ancestry floor): the parent `FINAL_HEAD.txt` records an earlier evidence commit
  `0db2844ab91c12dda57c0e34d97457b90736c606` rather than the true final; this is documentary residue only and
  is preserved verbatim. No parent evidence file was modified.
- Frozen shell roster `.factory/evidence/ACT-CLINEMM-AA-05-01-MACOS-FACTORY-APPROVAL-FRICTION-QUALIFICATION-01/roster/aa05c1.command-roster.json`
  sha256 = `3a0129d5fe9c303259d821c440a1dffeca79ddeb329d1822710a83b0e35401b3` (matches reported).

## SDK dist freshness (approved incumbent route)

`bun run verify:sdk-artifact-freshness` → EXIT=0, `outcome=FRESH_AFTER_REBUILD`, `ok=true`,
subjectHead `f226e1ad…`, subjectTree `b75c67b1…`. The entry dist was **stale**; it was rebuilt through
the approved route; `git status --porcelain` remained empty afterward (no tracked file dirtied).

## Qualifying source subject (this ACT)

- SUBJECT_HEAD: 530d5ce862db44d390a5d1ef78c2a28a3a35b5d9
- SUBJECT_TREE: 0ec881fed0c412073496c81648c17aeab651f3f5
- Source delta: 5 files (2 new modules, 1 new focused test, 2 wiring edits).
