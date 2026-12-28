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

## Host-gated repository checks (requested on the committed subject)

| Gate | Item | Status |
| --- | --- | --- |
| `verify:repository-hygiene` | `repository-hygiene` | requested from the host verifier on the committed subject |
| extension typecheck (canonical host gate) | `extension-typecheck` | requested from the host verifier on the committed subject |

A PASS is NOT claimed from telemetry; these are host-verification obligations.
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
