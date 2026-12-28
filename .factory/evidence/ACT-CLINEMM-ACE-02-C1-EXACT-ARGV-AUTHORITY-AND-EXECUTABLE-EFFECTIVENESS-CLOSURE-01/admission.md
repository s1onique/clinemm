# ACE-02-C1 — admission, custody and frozen anchors

ACT: `ACT-CLINEMM-ACE-02-C1-EXACT-ARGV-AUTHORITY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01`
Short ID: ACE-02-C1. Epic: ACE — Authority-Constrained Execution. Date: 2026-12-29.

## Custody observed

| Fact | Observed value |
| --- | --- |
| Checkout | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` (primary worktree) |
| Branch | `main` |
| ENTRY HEAD | `10582510185ee95ca2dc977b80b02719370cd0f4` |
| ENTRY TREE | `731ebb83798a81f2c870179a25acea770d89fab8` |
| Origin | `git@github.com:s1onique/clinemm.git` |
| Tracked/untracked status | `git status --short` empty → clean worktree |
| In-progress Git operations | none (`ORIG_HEAD`/`FETCH_HEAD` present, no merge/rebase/cherry-pick markers) |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` — PRESERVED, untouched |
| Foreign worktrees | `/private/tmp/acos-base-0f9`, `/private/tmp/ci03-absence`, `/private/tmp/ci03-red`, `/private/tmp/wt-bjcc04c1` — all `prunable`, IDENTIFIED and left untouched |

ENTRY_HEAD and ENTRY_TREE are EXACTLY the frozen parent evidence seal
(`10582510185ee95ca2dc977b80b02719370cd0f4` / `731ebb83798a81f2c870179a25acea770d89fab8`),
so the parent evidence directory is present at its admitted subject and the
parent admission, plant and receipt are all conserved. No fabricated
inheritance was required.

## Frozen parent evidence (verified present, NOT modified)

Parent evidence directory:
`.factory/evidence/ACT-CLINEMM-ACE-02-STRUCTURED-COMMAND-ADMISSION-AND-EXECUTION-AUTHORITY-CONSERVATION-01/`.
Its `SHA256SUMS` lists 12 members. The ACT-named anchors resolve as:

| Frozen anchor | SHA-256 | Status |
| --- | --- | --- |
| `sdk/packages/core/src/extensions/tools/schemas.ts` | `ab6b462337bedc0b0863e0278a0dc32243e49ebb6e7f3ea93d64a9db061a938d` | listed in parent SHA256SUMS |
| `sdk/packages/core/src/extensions/tools/definitions.ts` | `78575c45579b18775e7360c7ba8ef0188117bbd03f36a9f0b628bfb382068297` | listed |
| `apps/vscode/src/sdk/vscode-run-commands-tool.ts` | `72878a15dece3d3a6eda4c8409fe0d6bbd7d20a5d37efa85c9d43be45f6a3c6a` | listed |
| `sdk/packages/core/src/extensions/tools/ace02.direct-argv-admission.witness.test.ts` | `c231c525c3024c7afdbe00b7e50112a8aae5845d512999579cb10a8a1f429c91` | listed |
| `…/w2-measurement/manifest.json` | `03970bb4a481c5f95bc9e72d716bba4a88e7b76b1e2b5f5319d41ed9bf3bbb24` | listed |
| `tools/formal-verification/verification/aar01c1.exact-parsed-operand-authority.dfy` | `e8c9098271fb92f13048bfb230544a0c9480f9593ff6bf49ec5b05f461c71046` | listed |
| `tools/formal-verification/verification/aar01c3.correspondence-harness.dfy` | `27cd5bdefd54315ce9654e2903238e5c4fc807fbd2dd2fc46639cb1c5e1f3e18` | listed |

The parent evidence directory, its `SHA256SUMS`, `admission.md`,
`terminal-report.md`, `w1-repair/receipt.md`, `w2-measurement/manifest.json`,
`w3-formal/receipt.md` and `w4-gates/gates.md` were READ and left unchanged.
**No parent evidence file and no parent witness was edited.**

## Inherited receipts (re-executed, not merely assumed)

- Sealed parent witness re-run on this subject: **23/23 passed**
  (`~/.bun/bin/bun x vitest run --root sdk/packages/core --config vitest.config.ts
  src/extensions/tools/ace02.direct-argv-admission.witness.test.ts`).

## Toolchain actually observed (no PATH mutation)

`bun` and `node` are NOT on this shell's PATH (`zsh: command not found`,
child exit 127 — reported, not assumed). Operator-directed known Bun route
observed once, absolute paths only, no PATH change:

| Tool | Path | Version |
| --- | --- | --- |
| bun | `/opt/homebrew/bin/bun` | 1.3.14 |
| bun | `~/.bun/bin/bun` | **1.4.4** — matches the ACT baseline; used for every run below |
| dafny | on PATH | **4.11.0** — matches the ACT baseline; NOT exercised in this session (see w3) |
| node | — | no `node` binary found; bun is the runtime |

All evidence commands were issued as SEPARATE single commands (composed shell
requests are refused by the host policy under task scope ALL and were not
retried in new syntax).

## Route / registration facts verified on the admitted commit

- `apps/vscode/src/sdk/vscode-run-commands-tool.ts:1241-1250` —
  `executionMode = options.vscodeTerminalExecutionMode ?? "vscodeTerminal"` and
  `directArgvAdmission: executionMode === "backgroundExec"`. The direct-argv
  contract is bound to the HOST-SELECTED background route only.
- `apps/vscode/src/sdk/command-job-manager.ts:2226-2240` — the structured
  receiving path selects `executable = structured.command`,
  `args = structured.args ?? []`, `input = undefined`: direct argv, NO shell
  rendering.
- `sdk/packages/core/src/runtime/command-policy/command-model-hints.ts:109-118`
  — `renderNormalizedCommand` returns `command + " " + args.join(" ")` for a
  structured command. This is the reproduced representation defect.

## Corpus / predecessor conservation

- Frozen 108-row corpus and its 103-row prefix: NOT imported, NOT
  reconstructed, NOT appended. `CORPUS_DELTA=NONE`.
- `EXISTING_FORMAL_MODEL_DELTA=NONE` — no AAR or AA model, harness or
  comparator was touched.
- AAR-01-C3, AA-05-34 C8 source qualification and their evidence conserved.
- AA-05-32 native W02 A05 and AA-05-29 publication remain OPEN/PARKED; this
  ACT does not close either.

## Scope of the production delta in this ACT

Three production files, all inside the reproduced authority seam, all
strictly permission-REDUCING (subset gates):

| File | Delta |
| --- | --- |
| `sdk/packages/core/src/runtime/command-policy/command-model-hints.ts` | NEW exported `isArgvFaithfulProjection(cmd)` — the token-faithfulness predicate for the flattened display projection |
| `sdk/packages/core/src/runtime/command-policy/command-safe-rules.ts` | `findSafeRuleMatch` withholds positive promotion when the projection is not token-faithful |
| `sdk/packages/core/src/runtime/command-policy/path-authority.ts` | NEW exported `commandArgvTokens(cmd)`; `extractPathOperands` and `extractR0PathOperands` consume the EXACT typed argv tokens |

Two new witness files were ADDED (no sealed witness was edited):

- `sdk/packages/core/src/extensions/tools/ace02c1.exact-argv-authority.witness.test.ts` (4 tests)
- `apps/vscode/src/sdk/__tests__/ace02c1.exact-argv-authority-receiving.witness.test.ts` (3 tests)

No new architecture, tool, DSL, metadata, classifier, model, parser, catalogue
or allowlist. No new model-visible authority, cwd, env, shell or route
selector. No recovery switch. No broadening of auto-approval, policy
authority, sandbox, credentials, network permissions or execution route.
No dedicated testbed: incumbent Vitest fixtures and the real
`CommandJobManager` with an inert launch boundary were used.
