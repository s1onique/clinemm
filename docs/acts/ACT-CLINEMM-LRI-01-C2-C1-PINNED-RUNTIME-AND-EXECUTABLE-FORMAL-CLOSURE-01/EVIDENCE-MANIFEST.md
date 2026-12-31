# ACT-CLINEMM-LRI-01-C2-C1-PINNED-RUNTIME-AND-EXECUTABLE-FORMAL-CLOSURE-01 — EVIDENCE MANIFEST

Disposition: **D2 — LRI01_C2_C1_BOUNDED_EXECUTABLE_OR_NATIVE_CURRENT_RESIDUAL**

This manifest records only observations actually produced by executed commands in
this session. It is ACT-owned evidence (permitted scope). No production source
was modified. `PRODUCTION_DELTA=NONE`. `VSIX=NOT_EXECUTED`,
`INSTALLED_LIVE=NOT_EXECUTED`, `LIVE_GUI=NOT_EXECUTED`, `PUSH=NONE`.

## Admitted subject

| Item | Observed value |
| --- | --- |
| Root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Origin | `git@github.com:s1onique/clinemm.git` |
| Branch | `main` |
| ENTRY HEAD | `1c8167219b84e15282365f373a72273d16212bb9` |
| ENTRY tree | `80a20d477688a40d2df7268d59367cd4252cc1b4` |
| C2 ENTRY `ae01e41d…` ancestor? | NO (merge-base `a35afa77…`) |
| C7 `911f6aab…` ancestor? | NO |
| `REVIEW_HEAD 46bedaeef6…` ancestor? | YES |
| Stash / worktree | none / single |

## Frozen anchors (all MATCH)

| Path | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/lri01.fleet-readonly-assurance.dfy` | `1879288f586d285eddddc616b04a64624058e68f891053a319329a9646a1da94` |
| `tools/formal-verification/verification/lri01.fleet.mutants.mjs` | `88b4327834e4f7b0d93ebf2a5cb03e8ee0124fc6b5d881b7b4d4bf50375d1829` |
| `…/CORRESPONDENCE.md` | `727689301d1506d2bc6b7425e55dde58c4e983178152b16709a75aee8d5cf9b6` |
| `…/MUTANTS.md` | `c4bdebfbd8e948268e0545d524e5adbb9a7a02bc7791b7ccd33cb76c971c63f6` |
| `…/TRACEABILITY.md` | `fd5810334b817e0dcaa190a70f9a44aff05d258f683fb3838ce336aa2f0ed0f7` |

## Frozen control-seam closure

`git ls-tree -r 911f6aab -- apps/vscode/src/sdk/control-seam` vs HEAD: **identical,
54 files** (whole-tree byte comparison).

## Runtime provenance

| Item | Observed |
| --- | --- |
| bun | `/Volumes/UserData/Users/chistyakov/.bun/bin/bun` |
| bun version / revision | `1.4.4` / `1.4.4+38afee6c8` |
| bun SHA-256 | `0a2237cdcfa0d16ef501d9acca9f0026309ef348bea7393a64e8d1e3609565cc` |
| platform / arch | `darwin` / `arm64` |
| child smoke | `Bun.spawnSync` → exit 0, stdout `1.4.4` |
| bunx | `/Volumes/UserData/Users/chistyakov/.bun/bin/bunx` |
| node | `/opt/homebrew/bin/node` → `v26.0.0` |
| dafny | `/run/current-system/sw/bin/dafny` → `4.11.0` |
| z3 | `/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3` → `4.16.0` |
| Electron-as-Node | `/Applications/Visual Studio Code.app/Contents/MacOS/Code` → `v22.22.1`, Electron `39.8.7` |
| `nix develop` devshell | **FAILED** — read-only Nix fetcher cache (online and `--offline`) |

## Executed commands and actual exits

| Command | Exit | Result |
| --- | --- | --- |
| `dafny verify lri01.fleet-readonly-assurance.dfy` | 0 | 91 verified, 0 errors |
| `dafny verify --verify-included-files lri01c2.correspondence-harness.dfy` | 0 | 100 verified, 0 errors |
| `dafny audit lri01c2.correspondence-harness.dfy` | 0 | 0 findings |
| `dafny build --target:js … lri01c2.correspondence-harness.dfy` | 0 | 9 verified, JS artifact produced |
| compiled oracle, node execution | 0 | 49 `LRI01C2_ORACLE` rows |
| roster key set vs oracle key set `diff` | 0 | identical (49) |
| `bun run --cwd apps/vscode check-types` | **2** | RED — 8 errors, all IEBC-owned test files |
| `bun run build:sdk` | 0 | resolved stale `@cline/core` declaration |
| `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` | 0 | OK — 11 switches |
| `bun run verify:repository-hygiene` | 0 | PASS — 31413 tracked paths |
| `bun lri01c2.correspondence-roster.ts --out …` | 0 | 49/49 bijection proven |
| `bun lri01c2.comparator-adverse-controls.ts` | 0 | controls=16 refused=16 |
| `vitest … fleet-lri01-c1-c4 -t 'synthetic SIBLING …'` | 0 | 1 passed, 7 skipped |

## ACT-created artifacts (formal/qualification only, untracked)

| Path | SHA-256 | Bytes |
| --- | --- | --- |
| `tools/formal-verification/verification/lri01c2.correspondence-roster.ts` | `a0081c22b38cf421e5cc1c56862c8e72a7362e5eea6aa541c9d5cbd8f15dba04` | 10417 |
| `tools/formal-verification/verification/lri01c2.correspondence-harness.dfy` | `95d52180eacd123d4e4008b54ed7aac4336125ca543186f5a627334e1704e9b0` | 17948 |
| `tools/formal-verification/verification/lri01c2.correspondence-compare.ts` | `69fc8c2a62883a554e58d79ad158228d9855f9bba094dc2026bd00b3e28f5f37` | 13060 |
| `tools/formal-verification/verification/lri01c2.comparator-adverse-controls.ts` | `4ada2586c46acc0772f75832839760ff2c168afd584589b5ab69e3630439901f` | 9108 |

## Residual (NOT achieved)

- **W2c** real production collector — NOT WRITTEN. **0/49 observed records.**
- **W3** 16/16 compiled semantic mutant divergences — NOT STARTED.
- **W4** LRI composed family, four native phases, accepted receipt, strict CURRENT — NOT STARTED.
- **W5** terminal conservation and exact-head gates — NOT STARTED.
- **check-types** RED on 8 pre-existing IEBC-01-C7/C8-owned errors (out of scope, no waiver).
- **`nix develop`** devshell could not be instantiated.

## Reopen conditions

1. Write W2c: the real test-only production collector for all 49 frozen keys through
   actual production seams including C07 dual-runtime (Bun 1.4.4 + Electron-as-Node).
2. Execute the strict comparator over genuine expected (compiled oracle) and
   observed records to obtain 49/49.
3. W3 → W4 (native family registration, campaign, receipt, strict CURRENT) → W5.
4. Resolve the 8 pre-existing IEBC-owned TS errors (their owner).
5. Expose the formal devshell or admit the canonical store-path route.
