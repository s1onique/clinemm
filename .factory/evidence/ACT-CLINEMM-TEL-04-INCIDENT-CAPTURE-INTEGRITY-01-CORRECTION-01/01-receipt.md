# TEL-04-CORRECTION-01 — Receipt

## Source identity

    ENTRY_HEAD        = b1ca88d57dd018a5da68afcf00a3328225a8969a
    SUBJECT_HEAD      = 6534c7100f2acda6e0b1cfaeebc48fabf79fa8fe
    working tree      = clean at SUBJECT_HEAD
    production bundle = apps/vscode/dist/extension.js
                        27,083,648 bytes
                        sha256 a4e8c9dd6fc08b607165d104a412edf9d9648e64d86960d7cc2ae9dbd1637153

## Gates (executed against SUBJECT_HEAD content)

| Gate | Result |
|---|---|
| Full Flight Recorder set | 204 passed / 9 failed |
| tel04-c1-w0-red (new) | 26 passed |
| tel04-w2-evidence | 9 passed |
| tel04-w4-acknowledgement | 6 passed |
| w5-green.correction01 | 13 passed |
| tel04-w5-matrix | 12 passed |
| webview TEL-04 suite | 11 passed |
| `apps/vscode` tsc --noEmit | 5 pre-existing errors, 0 in changed files |
| `webview-ui` tsc --noEmit | exit 0 |
| `bun esbuild.mjs` | exit 0 |
| `bun run build:webview` | exit 0 |

**ACT-owned failures: zero.**

## The 9 Flight Recorder failures (none ACT-owned)

Pre-existing TEL-03 (8):

* tel03-w2-qualification — S1, S2, S4, S6, S8, export-never-reacquires
* tel03-w1-twl-allocation — committed expiry + renewal
* tel03-f2-automatic-incident-witness — original accounting

Independent of this delta (1):

* model-behavior-trace-command-registration CMD01.2 — its only input is `src/registry.ts`,
  which `git status` reports as unmodified by this correction.

## Packaging attempt

    vsce package --out dist/tel04c1.vsix
      -> prepublish -> `bun run package` -> `bun run check-types`
      -> 5 pre-existing TS errors -> npm failed with exit code 2

* `vsce` execs `npm`, absent by design in this bun toolchain; a bun shim restored the mandated
  task runner. No lint, secret-scan or host-security control was weakened or bypassed.
* Node-gyp cache permission was addressed with a writable cache
  (`npm_config_cache=/tmp/tel04c1-npm-cache`, `XDG_CACHE_HOME=/tmp/tel04c1-xdg-cache`).
* **VSIX: NOT PRODUCED.** Blocker: pre-existing typecheck baseline outside this ACT's scope
  (`filesystem-permission-observation.correction02.test.ts` ×4, `hep-compaction-shadow.ts` ×1).

## Live qualification

L1–L4 remain **operator-pending** until an exact artifact can be installed. No live
qualification is inferred from source tests.
