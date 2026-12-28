# ACT-CLINEMM-STQ-01-C9 — W3 GATES, MANIFEST AND SEAL

ACT: `ACT-CLINEMM-STQ-01-C9-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-CLOSURE-01`
`PRODUCTION_DELTA = NONE`, `FORMAL_MODEL_DELTA = NONE`. Edit class: **evidence-only**.

## 1. Exact subject

| Role | Commit | Tree |
| --- | --- | --- |
| ENTRY / QUALIFYING (actual clean integrated `main` = `origin/main`) | `14fbc4322a978728d0e4cc2e497871bbaf327371` | `9461f7a8f42c6729db7e8765687aa8b1cdb62e24` |
| ACT-preparation observation (C8 seal, confirmed ancestor) | `272d80e648ad7bb439db9c396a6397ad17612135` | `0c16aad57ab2c073227c3ea217374643bde8b992` |

Intervening unrelated integrated commits between the C8 seal and ENTRY:
`7ed3a8b7f`, `1bd71f746` (ACT-CLINEMM-MPS-05-C1-C4 W1) and `14fbc4322`
(ACT-CLINEMM-RCT-01-C2-C1-C1). Their 8 changed paths contain no STQ-01 model,
harness, comparator, C7/C8 witness or STQ production seam.

## 2. Gates on the actual integrated subject

| Gate | Command | Observed result |
| --- | --- | --- |
| Repository hygiene | `~/.bun/bin/bun factory/scripts/check-repository-hygiene.ts` | **PASS** — `29645 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs=29644, tree entries=34162)` |
| Canonical extension typecheck | `~/.bun/bin/bun run --cwd apps/vscode check-types` | **exit 0** — `protos` regenerated (25 proto files), `biome format --write` over the generated trees (`Fixed 1 file`, gitignored), `bunx tsc --noEmit`, `tsc tsconfig.vscode-compat.json`, webview `tsconfig.app.json` + `tsconfig.node.json`; no TypeScript diagnostic emitted |
| Tracked-tree effect of the typecheck | `GIT_OPTIONAL_LOCKS=0 git status --short` | only `?? .factory/evidence/ACT-CLINEMM-STQ-01-C9-…/` — **no tracked delta produced by the generated/proto/format steps** |

## 3. Scoped Biome — NOT_APPLICABLE (proved, not a zero-selection PASS)

This ACT is evidence-only. Every path it creates lives under
`.factory/evidence/ACT-CLINEMM-STQ-01-C9-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-CLOSURE-01/`
and is `.md`, `.txt` (captured oracle stdout) or `.json` (comparator receipts).
Biome's scanner in `apps/vscode/biome.jsonc` (`files.includes`) targets the
extension source trees; the incumbent pre-commit route (`lint-staged` →
`biome check --write --staged`) applies it to staged source files. No C9 path is
a Biome-lintable source file, and this ACT changes no source file, so the gate
is **NOT_APPLICABLE by scope**, not "passed with zero selection". No global
config was touched and predecessor lint evidence is preserved.

## 4. Compiled E3.1 vendor identity and production loader

| Fact | Observed value |
| --- | --- |
| Loader | production default `loadCompiledElmKernel()` in `apps/vscode/src/sdk/deferred-completion-barrier-elm.ts`, candidate `apps/vscode/elm/deferred-completion-barrier/vendor/deferred-completion-barrier.js` |
| Tracked? | **No** — `git check-ignore -v` matches `apps/vscode/elm/deferred-completion-barrier/vendor/.gitignore:1:*.js`; `git log -- <path>` is empty |
| Local SHA-256 | `30dbf762b0ce1ba292f28fef186fac977903cc02837c457ed047dbfeb9d48bbb` (sidecar `deferred-completion-barrier.js.sha256` agrees) |
| C5/C6 qualified identity | `7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13` (C5 W2 and C6 W4 evidence) |
| Verdict | **STALE / NOT THE QUALIFIED IDENTITY** |
| Canonical rebuild | **BLOCKED** — `bash apps/vscode/elm/deferred-completion-barrier/scripts/build-elm.sh` fails closed: `HALT_ELM_TOOLCHAIN_VERSION_MISMATCH`, `expected elm 0.19.2, got 0.19.1`. `/run/current-system/sw/bin/elm` → `nix elm-0.19.1`; `/opt/homebrew/bin/elm` → node_modules shim reporting `0.19.1`; `/nix/store` contains no `elm-0.19.2`. `scripts/elm_toolchain.sh` pins `ELM_REQUIRED_VERSION=0.19.2`. |

No hand edit of generated authority was attempted. This is the cause of the
C7/C5-w3.3 functional RED recorded in `W2-CORRESPONDENCE-AND-CONNECTED-WITNESSES.md`.

## 5. Native formal registration — NOT_APPLICABLE (re-observed)

`grep -rl 'stq01' tools/formal-verification/gate tools/formal-verification/status`
→ exit 1, no files. No STQ-01 subject is a registered contract in the native
roster, so no registration/currentness route applies and none was created. The
STQ formal artifacts remain **non-registered supplemental proof receipts**. No
roster entry, waiver or manual receipt marking was produced.

## 6. Frozen qualification-input manifest (SHA-256, committed blobs at QUALIFYING_HEAD)

Formal layer:

| Artifact | SHA-256 |
| --- | --- |
| `stq01c1.stale-terminal-qualification.dfy` | `5b1b8b612aa2e85f7d73886f7ab622f942b1bf30b4356a246502611d87ad978d` |
| `stq01c3.completion-commit-eligibility.dfy` | `fc6cf57bc4c279d2e37b15da954a1b37b608b12855cc5ece22b5d2535485afab` |
| `stq01c5.e31-entitlement-conservation.dfy` | `c386951f9013f04d837156ae2303c03a7b54966ab4d89cf8c383ede36a3bcddb` |
| `stq01c5.c4-epilogue-conservation.dfy` | `493340fa6fc8058eb4d755fc75aaa018b98e0a3ab456f434c5f6a92d363e246e` |
| `stq01c1.semantic-mutants.dfy` | `c1ae2dc2295283b2b22305554ca3a5900a8979b5d4890f11ffcabdbb8636cad4` |
| `stq01c3.semantic-mutants.dfy` | `80f6227543952c6c1e0a294d2a1245b6af9497812b80bab04832fc61428b8133` |
| `stq01c1.correspondence-check.ts` | `c1c74c278b0a23c780457bab537e4bf3e4460ae27b4ab2157f7264cdc96e2f6b` |
| `stq01c3.correspondence-check.ts` | `a0ddf0c288e1313f02b377a9afc1ecd477fb67b94361592b6c0ae23e54b4730b` |
| `stq01c5.oracle-capture.ts` | `16467e2b1402d402ac8a85bcbe999b30efb083806eb57d2b676a3666d07f901d` |

Harness sources: see `W1-FRESH-DAFNY-VERIFY-AUDIT-MUTANTS-AND-ORACLES.md` §5.3 (six SHA-256 values).

Test / config layer:

| Artifact | SHA-256 |
| --- | --- |
| `apps/vscode/vitest.config.stq01c3.ts` | `2a43336f306496d6f20700deed11d33c05b9485b80c51c2f6be2b784144f6bfc` |
| `task-work-ledger.c7.w1.1-two-snapshot-discriminator.test.ts` | `3e2c3d84e00ab21783ffcc6b4c4ba711c3dc8659a8fcd358205d1bc20ca7e886` |
| `task-work-ledger.c7.w1.3-snapshot-accurate-correspondence.test.ts` | `233e0e81ef9b17bf1ff009e27c4c24019d784cbb7a98f81bf987e510bd284479` |
| `task-work-ledger.c5.w3.2-correspondence.test.ts` | `c054801eec4d6d410d2f494b6fd562e16c95aa22bb2eae4dd61d5745d39d6148` |
| `task-work-ledger.c5.w3.3-correspondence.test.ts` | `c1ce15a5a4907434d904c510047a742c1e6e434d1ff14624d5d6b7380dc09da1` |
| `task-work-ledger.c8.w2.denial-publication-conservation.test.ts` | `779ff236a66a6c2045841cdd928729616603d1756f00a46d066ef5e4194e60d9` |
| `task-work-ledger.terminal-epilogue-conservation01.c4.w1.test.ts` | `39e1b7de1056de7051a87628e8562459668c84c01ff196e19dc3e69434a22a16` |

Production / authority layer (unchanged by this ACT):

| Artifact | SHA-256 |
| --- | --- |
| `apps/vscode/src/sdk/deferred-completion-barrier-elm.ts` | `ec7bd9aa037d166907703f1408605ddcf0858ffbd759a2bd732db803e9e88bc5` |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | `0561affd2c69776fe1de6617ccb11f5b18a2e2fa1fa25ede4313f95d95918327` |
| `apps/vscode/src/sdk/task-work-ledger/completion-hold-dead-end.ts` | `303b961af1d72addbd47e577527d802952b99bc876d65f56f454f13c5807e533` |
| `apps/vscode/elm/deferred-completion-barrier/src/Policy.elm` | `ab79f6dd81f6552e5aacb03a66c4ad18620933a3615c109b515c8332b81e77ff` |
| `apps/vscode/elm/deferred-completion-barrier/vendor/deferred-completion-barrier.js` (gitignored build output) | `30dbf762b0ce1ba292f28fef186fac977903cc02837c457ed047dbfeb9d48bbb` |

## 7. C9 evidence inventory (this ACT)

| File | Content |
| --- | --- |
| `W1-FRESH-DAFNY-VERIFY-AUDIT-MUTANTS-AND-ORACLES.md` | W1 proof/audit/mutant results, six oracle streams, hashes, partitions |
| `rows/*.c9.txt` (6 files) | fresh immutable captured oracle stdout |
| `stq01c1.correspondence-receipt.c9.json` | C1 comparator receipt (fresh-row input, `oracleSha256` bound) |
| `stq01c3.correspondence-receipt.c9.json` | C3 comparator receipt (fresh-row input, `oracleSha256` bound) |
| `W2-CORRESPONDENCE-AND-CONNECTED-WITNESSES.md` | byte-equality binding, C7/C8 results, regressions, C7 RED and its established cause |
| `W3-GATES-MANIFEST-AND-SEAL.md` | this document |

No predecessor evidence file was overwritten; every C9 file is a new path.
