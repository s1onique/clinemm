# 00 — Custody, predecessors and toolchain (actual observed values)

ACT: `ACT-CLINEMM-SDT-02-C1-C2-ADAPTER-FINAL-SOURCE-CLOSURE-AND-DOGFOOD-HANDOFF-01`

## Actual repository

| Fact | Observed value |
| --- | --- |
| granted working directory | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` (host evidence root) |
| `git rev-parse --show-toplevel` | same |
| origin | `git@github.com:s1onique/clinemm.git` (fetch/push) |
| branch | `main` |
| ENTRY_HEAD | `f13a3aa8c66dcc63a98a368ec58f0a34d1d2da5d` |
| ENTRY_TREE | `a64063f21bfd8e30c0ac739f571b28cd472754d9` |
| ENTRY_HEAD subject | `ACT-CLINEMM-ESPC-02-C1: F02/F08 formal correspondence closure` (foreign follow-on ACT whose parent is the C1-C1 committed-subject commit `f181581e1`) |
| tracked/staged state at ENTRY | clean (`git status --porcelain=v1` empty) |
| protected stashes | `stash@{0}: On main: SEP01-baseline-vscode` — preserved untouched |
| foreign worktrees | four prunable worktrees under `/private/tmp/*` — left untouched, no prune |
| active git operation | none (`MERGE_HEAD`/`rebase-merge`/`CHERRY_PICK_HEAD` absent); a stale `.git/AUTO_MERGE` file exists and was not modified |

## Predecessor custody (hints, not ancestry floors)

* The activation digest named the sibling checkout
  `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` (at `f181581e1`, carrying foreign untracked evidence).
* The reported C1-C1 identity `984aaca0fe7b35c0e6f552ff9fda17de8c08d2b8` / tree
  `00f357e92182b2cfe0b0bf5942cc9d3480ebce72` exists as a git object **only** in that sibling
  checkout (unreachable there); it is absent from this checkout's object store.
* This checkout holds the same C1-C1 subject as `f181581e1` (identical message, tree
  `a2780950a5595313b27f440996d6c896e39f22d4`) plus one foreign follow-on commit. The C1-C1
  source, its 26-test suite, its frozen Dafny model/harness, its 117-row oracle and its evidence
  root are all present **byte-intact** here, so the predecessor subject is not absent.
* No reconstruction of the adapter was needed or performed: every correction is a bounded
  delta on the delivered SDT-02-C1/C1-C1 files.

## Toolchain (actual, approved paths)

| Tool | Identity | How resolved |
| --- | --- | --- |
| Bun | `1.4.4` | `$HOME/.bun/bin/bun` (not on the default PATH) |
| Node | not on PATH (`zsh: command not found: node`) | Bun is the runtime used; `dafny run --target:py` uses the bundled python |
| Dafny | `4.11.0` | `/run/current-system/sw/bin/dafny` |
| python3 | 3.12.14 (nix env) | used only for the row comparison script |

## Installed host premise refresh (source-qualified, NOT native evidence)

* `/Applications/VSCodium.app/Contents/Resources/app/package.json` → `"version": "1.143.17232"`.
* `out/vs/workbench/workbench.desktop.main.js` still contains the receiving-side guard
  `applyEdits(o,e,t){if(this._model.getVersionId()!==o` — the C1/C1-C1 premise carries forward
  at this installed identity.
* `out/vs/workbench/api/node/extensionHostProcess.js` still contains
  `_documentVersionId=t.version` — dispatch-time version capture.
* `out/vs/workbench/workbench.desktop.main.js` contains the EOL normalization
  `insertText.replace(/\r\n|\r|\n/g,t.getEOL())` — the premise the corrected CRLF plan-fact
  computation is grounded in (host line model excludes EOL bytes: `lineAt(i).text`).
* NONE of this is a native executable witness. The native last-guarded-effect witness remains
  **NOT_EXECUTED**; ordinary operator dogfood after SDT-02-C2 is the intended route.
