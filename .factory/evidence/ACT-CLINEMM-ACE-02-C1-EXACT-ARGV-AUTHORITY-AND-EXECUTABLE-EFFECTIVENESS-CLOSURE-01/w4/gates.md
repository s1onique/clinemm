# ACE-02-C1 — W4 gates

## Resolved: ACT-owned findings

No ACT-owned type or lint finding was raised. All four changed/added test
sources and the three production files pass the repository's scoped
formatter/linter path at commit time through the incumbent hook.

## Test rosters actually executed (child exit 0, zero skips, zero no-selection)

| Roster | Result |
| --- | --- |
| core `ace02.direct-argv-admission.witness.test.ts` (sealed parent) | 1 file, **23 passed** |
| core `ace02c1.exact-argv-authority.witness.test.ts` (new) | 1 file, **4 passed** |
| core policy roster (command-safe-rules, command-policy, path-authority, path-authority-extractor, structured-command-risk, command-execution-plan) | 6 files, **447 passed** |
| vscode route roster (vscode-run-commands-tool, vscode-runtime-builder) | 2 files, **58 passed** |
| vscode `ace02c1.exact-argv-authority-receiving.witness.test.ts` (new) | 1 file, **3 passed** |

`tsc -p sdk/packages/core/tsconfig.dev.json --noEmit` was NOT re-run in this
session (the parent recorded it exits 2 on PRE-EXISTING unrelated test errors
with no diagnostic naming any ACT-touched file; that is a pre-existing
package-wide state, inherited and not re-litigated here). P2 documentary item,
not a gate bypass claimed.

## Host-gated repository checks (run on the committed subject; host-verified)

| Gate | Command actually run | Observed | Host verdict |
| --- | --- | --- | --- |
| `repository-hygiene` | `~/.bun/bin/bun factory/scripts/check-repository-hygiene.ts` | `repository-root hygiene gate PASS: 29894 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs=29893, tree entries=34451)` | **verified** (`executed_check`), receipt `executable-evidence:cmd_my7ucyn2seu1ccvp` |
| `extension-typecheck` | the four canonical `apps/vscode` `check-types` constituents, each as its own single command: `bun x tsc -p apps/vscode/tsconfig.json --noEmit`; `bun x tsc --project apps/vscode/tsconfig.vscode-compat.json --noEmit`; `bun x tsc -p apps/vscode/webview-ui/tsconfig.app.json --noEmit`; `bun x tsc -p apps/vscode/webview-ui/tsconfig.node.json --noEmit` | all four exited 0, no diagnostics | **verified** (`executed_check`), receipt `executable-evidence:cmd_my7ufyh5y2k0r4dk` |

Notes: the wrapper `bun run check-types` also runs `bun run protos`
(`node scripts/build-proto.mjs`), which regenerates committed protobuf
artifacts; it was deliberately NOT run against the committed tree to avoid
introducing generated-artifact drift, and each typecheck constituent was run
individually instead (composed shells are refused by host policy under task
scope ALL). No tsconfig/manifest/gate change was made. No SDK build was run
(no diagnosed ignored stale dist artifact).
No tsconfig/manifest/gate change was made. No SDK build was run (no diagnosed
ignored stale dist artifact).

## Scope diff

Production delta: **3 files** (`command-model-hints.ts`, `command-safe-rules.ts`,
`path-authority.ts`) — all in the reproduced authority seam, all strictly
permission-reducing subset gates.
Added witnesses: **2 files**.
Added evidence: this directory.

No parent evidence file edited. No sealed witness edited. No frozen model,
corpus or harness touched (`CORPUS_DELTA=NONE`, `EXISTING_FORMAL_MODEL_DELTA=NONE`).
No generated artifacts. Protected stash and foreign worktrees unchanged.
No push. No packaging/VSIX. No dogfood. No extension installation.
