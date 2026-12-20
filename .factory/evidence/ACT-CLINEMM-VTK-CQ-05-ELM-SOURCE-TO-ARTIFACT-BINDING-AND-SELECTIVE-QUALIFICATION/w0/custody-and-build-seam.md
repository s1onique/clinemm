# W0 — Actual source, build and qualification seam (measured)

ACT_ID=ACT-CLINEMM-VTK-CQ-05-ELM-SOURCE-TO-ARTIFACT-BINDING-AND-SELECTIVE-QUALIFICATION

## 1. Canonical repository custody

- Canonical root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- ENTRY_HEAD: `0ef33cc984f6e1d7b9ec3cf78d9a61d5ec92d58d`
- ENTRY_TREE: `661ecfb1bae74ad68074001a6e9218be2d2507de`
- origin `s1onique/clinemm`, branch `main`, working tree CLEAN at entry.
- protected stash preserved untouched: `stash@{0}: On main: SEP01-baseline-vscode`
- `.git/AUTO_MERGE` present as listed-file residue of the incumbent
  `pull --rebase` that produced ENTRY_HEAD; `git status` reports a clean tree and
  no `MERGE_HEAD`, so no merge is in progress.
- No unauthorized clone, no foreign worktree, no work cleaned or switched.

## 2. Real production closure (measured)

Elm project root: `apps/vscode/elm/task-work-ledger`.

Tracked (`git ls-files`): `src/{Codec,Domain,Main,Transition}.elm` + `.sha256`
sidecars, `elm.json`, `elm.json.sha256`, `kernel-protocol.txt`,
`scripts/{build-elm.sh,kernel-build-inputs.mjs,smoke-test.mjs,test-elm.sh}`,
`tests/*`, `vendor/.gitkeep`, `vendor/elm.version`.

Gitignored generated artefacts (`.gitignore`): `vendor/*.js`,
`vendor/*.sha256`, `vendor/*.build.json`, `.elm-home/`, `elm-stuff/`.

Committed source pins measured (all MATCH the VTK-10 frozen pins):

| file | sha256 |
| --- | --- |
| `src/Codec.elm` | `c2da29dbd910eff51d35d94be300f4f03424bc59c0ce025205ed2ba50e405ed5` |
| `src/Domain.elm` | `d567d748caf8d76dfc8bac9aa8ae8424927a48d7e6e82cbada6d40d13fd69b6c` |
| `src/Main.elm` | `4f1954dc35baf25ebf61c8c851fa88dcb03a65ef29041dae258104d278e1461e` |
| `src/Transition.elm` | `bf7685a6a3310973ef3e0bd2ab5b0a913df7f5ed2bb924bfc98b219ddfabd0e1` |

## 3. Actual build-generation / integrity path

`apps/vscode/elm/task-work-ledger/scripts/build-elm.sh`:

- `set -euo pipefail`; exclusive publication lock `vendor/.build.lock`;
- compiler resolved by `scripts/elm_toolchain.sh` (`ELM_BIN` → `vendor/elm` →
  `command -v elm`), pins exactly `0.19.2`, fails closed on drift;
- captures the material build-input digest BEFORE compiling;
- `elm make src/Main.elm --output=vendor/task-work-ledger.js`;
- emits `.sha256` sidecars for the bundle, sources and `elm.json`;
- publishes `vendor/task-work-ledger.js.build.json` under `--expect-digest`
  conservation (refuses if inputs moved during compilation).

`scripts/kernel-build-inputs.mjs` canonical serialisation: banner
`twl-kernel-build-inputs/v1`, `arguments` line, `compiler` line
(`elm <version> sha256:<binary>`), then sorted
`input\t<relpath>\tsha256:<digest>` over `elm.json`, `kernel-protocol.txt`,
`scripts/build-elm.sh`, `scripts/kernel-build-inputs.mjs` and every `*.elm`
recursively under the `elm.json` `source-directories`.

Production consumer seam (measured):

- `apps/vscode/src/sdk/task-work-ledger/kernel-integrity.ts`
  (`validateTaskWorkLedgerKernelIntegrity`) is the admission gate in front of the
  real loader: provenance schema, `artifactDigest` vs bytes actually read,
  `.sha256` sidecar, `protocolCompatibility` vs
  `clinemm.task-work-ledger.protocol.v2`, and (development) recomputed
  material-input fingerprint vs `buildInputDigest`. Consumer context is explicit;
  `development` is the fail-closed default.
- `kernel-path.ts` resolves the dev bundle path; `elm-bridge.ts`
  (`loadTaskWorkLedgerKernel`) is the single loader seam; the packaged extension
  stages `runtime-assets/task-work-ledger.js`
  (`apps/vscode/src/extension.ts:971`).

Recorded provenance in this checkout (`vendor/task-work-ledger.js.build.json`)
and the measured bytes agree:

- `buildInputDigest` = `sha256:ec98d3524a5ab98f58b8c6fb9cfd911ee62c464f270f225911d1cad3eee26c2e`
- `compilerIdentity` = `elm 0.19.2 sha256:3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b`
- `artifactDigest` = `sha256:3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c`
- on disk: 230399 bytes, sha256 `3df8edf8…` (equal).
