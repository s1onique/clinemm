# S08 — Actual built-in TS/JS provider qualification (NOT_EXECUTED)

Status: **NOT_EXECUTED** — no isolated Extension Development Host was available
to the agent in this session. No double, canned response or direct provider
command was substituted. This file is the exact operator qualification handoff.

## Why not executed

- The built-in TypeScript/JavaScript language provider requires a real VS Code
  instance (isolated Extension Development Host). The repository's incumbent
  infrastructure is `@vscode/test-electron` (`bun run test:e2e`, Playwright) or
  `apps/vscode/scripts/run-extension-host.sh` (tmux + `code
  --extensionDevelopmentPath=…`). Both launch a real editor and require
  operator-visible interaction.
- Packaging/installing a VSIX, closing operator instances, changing global
  settings and enabling ordinary profiles are NOT authorized for this ACT.
- No operator-authorized isolated host/profile was provisioned for this run.

## Operator handoff (exact steps)

1. Create a disposable trusted TS/JS fixture workspace (outside this
   repository) with cross-file definition/references and denied controls:
   - `source.ts` importing a dependency `dep.ts` that defines a sentinel type;
   - `.clineignore` denying a `denied/` directory (a denied source and a
     denied target), plus a symlink alias `alias.ts` → `denied/target.ts`.
   - Record the fixture tree SHA-256.
2. Launch an isolated Extension Development Host with a dedicated user-data
   dir/profile (no VSIX, no global settings change):
   `code --extensionDevelopmentPath=<repo>/apps/vscode --user-data-dir=<tmp>/profile <fixture-workspace>`
   (after `cd apps/vscode && ~/.bun/bin/bun run build:production`).
3. Enable the feature by explicit opt-in only (deterministic environment
   variable for the isolated host), e.g. `CLINEMM_CODE_INTELLIGENCE=1`; confirm
   stable and dogfood defaults remain OFF.
4. Through the REAL registered `code_intelligence` tool (production session →
   incumbent `ClineIgnoreController` read authority → adapter → built-in TS/JS
   provider), verify:
   - `definition` on `source.ts` returns the expected **workspace-relative**
     definition range in `dep.ts`;
   - `references` returns the known set of workspace-relative references;
   - `hover` is refused (`status:"unavailable"`, `reason:"hover_not_authorized"`)
     with zero provider dispatch and no payload;
   - a denied source and a denied target are refused/filtered; a permitted
     alias to a denied canonical target is refused.
5. Remove the opt-in and the temporary profile/workspace after the run.

Expected result: definition/references PASS with real built-in TS/JS provider
identity/activation recorded; hover refusal verified; denied/alias controls
refuse. Record editor version, fixture hash, provider identity/activation,
isolated profile configuration, exact source/build binding and invocation.

Do not claim S08 (or all three operations) from this ACT; disposition remains
C3-D2 until this handoff is executed.
