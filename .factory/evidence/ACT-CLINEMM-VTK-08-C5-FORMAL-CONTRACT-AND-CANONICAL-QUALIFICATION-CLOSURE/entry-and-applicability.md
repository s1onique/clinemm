# ACT vtk-08-c5 — entry, custody and applicability

ACT_ID=ACT-CLINEMM-VTK-08-C5-FORMAL-CONTRACT-AND-CANONICAL-QUALIFICATION-CLOSURE
ENTRY_HEAD=77819d7c8fa848eed60d861ade07703300e6cada
ENTRY_TREE=6c45f789462b30bfc2d0ac5ad67ca5f9ca04ecbd
BRANCH=main (upstream origin/main)
WORKTREE_AT_ENTRY=clean (0 tracked, 0 untracked entries)
STASHES=stash@{0} 2419b000f533af247bce3457bbfa29118e96eb35 "SEP01-baseline-vscode" — present, untouched
IN_PROGRESS_GIT=no merge/rebase/index entries (git ls-files -u empty); AUTO_MERGE/ORIG_HEAD files are leftovers, ORIG_HEAD=ea11b72753306f4a12a180b79b035b0384947e1b (the C4 evidence commit)
TOOLCHAIN=dafny 4.11.0 (/run/current-system/sw/bin/dafny); bun 1.4.4 ($HOME/.bun/bin/bun); node v22.23.2 (/nix/store/plv99x81wj3jyknnfdl7vyb0g74c27qy-nodejs-22.23.2/bin)

## C4 manifest verification (was denied after ledger settlement in C4)

Command (from the declared base directory = repository root):
  shasum -a 256 -c .factory/evidence/ACT-CLINEMM-VTK-08-C4-.../manifest.sha256
Result: 8/8 OK — witness test file, c4-correspondence-and-case-ledger.md, terminal-report.md and 5 raw logs all byte-exact.

## Predecessor applicability (exact bytes, not report text)

C4 witness test sha256 = 8cc3af88fdd4d97a79d5c3623339de7bba505f4e8e1d9622c329c4eaf4df81f1 — unchanged at ENTRY_HEAD.
C3 model sha256 = 59295677f1a910229b75149303d3bf21e2dc044a4b98f805c098b14417fb60b0 — unchanged; C3 model NOT modified by C5.
C4 subject commit 8a62d79b3 is NOT an ancestor of ENTRY_HEAD (branch was rebuilt/merged); applicability is established by BLOB identity of every C4 input:
  - the C4 witness test is byte-identical (digest above) and was re-executed on ENTRY_HEAD: 11/11 PASS (logs/g03-predecessor-witness-regression.log);
  - the C3 component witness re-executed: 3/3 PASS (same log, 14/14 combined);
  - no production source file was modified by C4 or by C5 (PRODUCTION_SOURCE_DELTA=0 verified by the two commits' diffs).
Therefore the C4 accepted result and the C3 accepted result apply to this subject without a needless ancestry floor.

## Permitted delta of this ACT

Tracked additions (2 commits):
  f5e175575bf568e1b5078b6eb9bcbffe4fe47301  tools/formal-verification/verification/vtk08c5.completion-admission-qualification.dfy (new model)
  <evidence closure commit>                     this evidence directory only
No production file, no gate engine file, no dependency, no catalog entry was modified.
