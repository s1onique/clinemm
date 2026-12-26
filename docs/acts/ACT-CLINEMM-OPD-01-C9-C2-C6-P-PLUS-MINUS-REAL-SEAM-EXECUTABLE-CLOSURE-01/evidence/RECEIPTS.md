# RECEIPTS — ACT-CLINEMM-OPD-01-C9-C2-C6-P-PLUS-MINUS-REAL-SEAM-EXECUTABLE-CLOSURE-01

## Tools (actual, observed)

| Tool | Version | Resolved path |
| --- | --- | --- |
| dafny | 4.11.0 | `/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny` |
| z3 | 4.16.0 | `/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3` |
| node | v22.22.3 | `/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node` |
| npm | 10.9.8 | `/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/npm` |
| bun (test/tooling only) | 1.3.14 | `/opt/homebrew/bin/bun` |
| bunx | 1.3.14 | `/opt/homebrew/bin/bunx` |

Pinned invocation: `XDG_CACHE_HOME=/tmp/c9c2c6-xdg nix develop path:./tools/formal-verification -c <cmd>`.
JS oracle needed `NODE_PATH=tools/formal-verification/node_modules` (for `bignumber.js`).

## Source identity

| | HEAD | tree |
| --- | --- | --- |
| SUBJECT (entry base) | `8a1421b43f74748d577a8fece58545a763af9b0a` | `625e055b5bc9ecf0a8f4f511f7b92c3293f01e38` |
| FINAL (after this commit) | `b4632ecb512c6bd33750c51ef764397c52ad967f` | `950dcd4a665330adf5c8d27adecd41376cd0f46c` |

Evidence-only delta proven by `git diff --name-status <subject>..HEAD` → exactly 9 `A`
(add) entries; zero modifications to any production or frozen file.

## Core identity (the resolved executable subject)

The compiled oracle is the Dafny→JS artifact of the C6 harness, executed under the pinned
node v22.22.3:

- first build: `/tmp/c9c2c6-scratch/c6h.js` (outside-repo scratch)
- replay build (distinct scratch): `/tmp/c9c2c6-mutants/replay-c6h.js`
- both emit byte-identical rows on all 10 roster rows (determinism confirmed).

The frozen C4 oracle used as defect evidence: `/tmp/c9c2c6-scratch/c4h.js` (189143 bytes).

> LIMITATION: the `actual resolved executable @cline/core entry` was NOT separately bound to a
> digest in this pass; the executable identity recorded here is the Dafny-compiled harness
> artifact executed under the pinned node.

## Host gates (run on the final clean committed subject)

| Gate | Result |
| --- | --- |
| `bun run verify:repository-hygiene` | **PASS** — 28193 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths |
| `bun run --cwd apps/vscode check-types` | **PASS** — exit 0 through `protos` + `bunx tsc --noEmit` + `check-types:compat` + `check-types:webview` |

The first `check-types` attempt exited 127 (`bunx: command not found`, not on the ambient
PATH); re-run with `PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin` on the clean committed
subject exited 0. `git status --porcelain` was empty immediately before and after the gates.

## Mutation / control receipts

- baseline verify exits: `{successor: 0, c5: 0}` → pass
- 6/6 semantic mutants killed at explicit proof obligations (`all_killed=true`)
- 14/14 comparator controls rejected
- exact restoration `exact=true` (every closure file re-hashed after the sweep)

## Known report discrepancy

`REPORT.md §10` records `extension-typecheck` as NOT EXECUTED. That was true when the report was
written; the gate subsequently **PASSED** on the committed subject (see the table above). The
committed REPORT was not amended (amending would move HEAD and require re-running the gates).

## Disposition

`BOUNDED_P_PLUS_MINUS_DISPOSITION = D2` — the strict fail-closed comparison over the real
observations remains **RED** (24 mismatches, 12 per trace). Root is NOT attested.
