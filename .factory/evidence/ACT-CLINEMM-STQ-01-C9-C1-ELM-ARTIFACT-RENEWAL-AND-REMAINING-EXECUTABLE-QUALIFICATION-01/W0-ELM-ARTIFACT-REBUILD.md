# W0 — PINNED CANONICAL ELM ARTIFACT REBUILD

ACT: `ACT-CLINEMM-STQ-01-C9-C1-ELM-ARTIFACT-RENEWAL-AND-REMAINING-EXECUTABLE-QUALIFICATION-01`
Track: continuation of `ACT-CLINEMM-STQ-01-C9-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-CLOSURE-01`
`PRODUCTION_DELTA = NONE`, `FORMAL_MODEL_DELTA = NONE`, `TEST_SEMANTIC_DELTA = NONE`.

## 0. Custody at entry (observed, not assumed)

| Fact | Observed value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| `origin` | `git@github.com:s1onique/clinemm.git` |
| Branch | `main` |
| `ENTRY_HEAD` | `f0692f58f8f407d795175e303b2b6994efed7065` |
| `ENTRY_HEAD^{tree}` | `5ce8728168c846d7bebb9e58b52ee260e7a2cc4c` |
| `git status --short` | empty (clean tracked tree) |
| Active Git operation | none (no MERGE_HEAD / REBASE / CHERRY_PICK / BISECT / REVERT marker) |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` — preserved, untouched, never popped |
| Worktrees | primary only; four pre-existing `prunable` detached worktrees under `/private/tmp/` left untouched |

`ENTRY_HEAD` is **not** the preparation-time observed `e9517df9fa117c647913afe3cd2ab74ed0c225d6`
(integration advanced). Identity was bound **by content**, never by checkout: no pull, no rebase,
no reset, no stash-pop, no revert of integrated work.

## 1. Environment re-observation in the actual execution environment

| Fact | Observed value |
| --- | --- |
| Compiler path | `/opt/homebrew/bin/elm` |
| Compiler version | `0.19.2` |
| Compiler SHA-256 | `3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b` |
| `$HOME/.elm/0.19.2/packages` | **absent** |
| `/tmp/elm-home/0.19.2/packages` | present, readable |
| `ELM_HOME` used | `/tmp/elm-home` (the script's own documented fallback) |
| Stale asset (before) | `30dbf762b0ce1ba292f28fef186fac977903cc02837c457ed047dbfeb9d48bbb` |

The stale asset hash matched the ACT's declared STALE identity exactly before the rebuild.

## 2. Canonical rebuild (exact command, exit 0)

```
ELM_BIN=/opt/homebrew/bin/elm bash apps/vscode/elm/deferred-completion-barrier/scripts/build-elm.sh
```

Resolver trace printed by the script:

```
[build-elm] compiling Main.elm -> vendor/deferred-completion-barrier.js (elm 0.19.2 via /opt/homebrew/bin/elm)
Compiling ... Compiling (1) Compiling (2) Compiling (3) Compiling (4) Success! Compiled 4 modules.
[build-elm] done:
   elm version                            -> 0.19.2
   elm compiler path                      -> /opt/homebrew/bin/elm
   elm compiler sha256                    -> 3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b
   deferred-completion-barrier.js         -> 7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13
   Main.elm                               -> 00322b80c5a4f850c13fcfd934c9bde5daa1e5e718ec7da2aacb65fc35561918
   Policy.elm                             -> ab79f6dd81f6552e5aacb03a66c4ad18620933a3615c109b515c8332b81e77ff
   Domain.elm                             -> d9b1099d991f11225f88f3c9418b729a0f4996e6a554b3f7200cc3371ec0f68d
   Codec.elm                              -> db0d01f805dd1c2a69677386a8099b25d278bdd77d1e0df0d8153d87cb6a20aa
   elm.json                               -> 95275f90f2dd78613089ec15ccdd430ee1b124256adaaa279e13cf476695f15e
```

Exit code **0**. No hand edit, no copy, no bypass of the version guard. The Elm 0.19.1 Nix/system
compiler was never used.

## 3. W0 gate — result

| Gate condition | Result |
| --- | --- |
| Canonical rebuild success | **PASS** (exit 0, 4 modules compiled) |
| Exact qualified asset hash `7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13` | **PASS** — reproduced byte-for-byte |
| `shasum -a 256 vendor/deferred-completion-barrier.js` | `7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13` |
| Sidecar matches real bytes | **PASS** — `vendor/deferred-completion-barrier.js.sha256` = `7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13` |
| Tracked source-hash sidecars unchanged | **PASS** — `git status --short` empty after the build, so every tracked `*.sha256` is byte-identical to committed content |
| Clean tracked tree | **PASS** — `git status --short` empty (the generated `.js` and its sidecar are gitignored by `vendor/.gitignore`) |
| Fresh receiving runtime loads the artifact | **PASS** — every E3.1 suite below executed the real kernel (Elm emits its `Compiled in DEV mode` banner at module init on each load), and the C5/C7/c8/C4 correspondence witnesses compared fresh Dafny oracle rows against real kernel directives |

Because the produced hash equals the qualified identity, no compiler/source-input comparison stop
was required and no D2/D3 condition arose in W0.
