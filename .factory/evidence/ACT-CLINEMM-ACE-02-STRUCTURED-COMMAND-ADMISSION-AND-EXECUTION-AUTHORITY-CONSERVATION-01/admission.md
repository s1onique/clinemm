# ACE-02 — admission, custody, subject and toolchain

ACT: ACT-CLINEMM-ACE-02-STRUCTURED-COMMAND-ADMISSION-AND-EXECUTION-AUTHORITY-CONSERVATION-01
Epic: ACE — Authority-Constrained Execution
Date: 2026-12-28 (session 2026-12-29)

## 1. Custody (W0)

| Fact | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Branch | `main` |
| ENTRY_HEAD | `a55e5842232813b0110d270a990e54f0b36a0583` |
| ENTRY_TREE | `98b59df710f8f493433d09125aae3fa0b1579318` |
| Working tree at entry | clean (`git status --short` empty) |
| Stashes | `stash@{0}: On main: SEP01-baseline-vscode` — preserved, not touched |
| Foreign worktrees | 4 prunable detached worktrees under `/private/tmp/…` — not accessed, not pruned |
| Active git operation markers | none observed |
| ACE-01 provenance object | `7902f7bd0e4be5cf669fccd0ed99667f35f937f4` present as a commit object (`git cat-file -t` → `commit`); provenance only, not used as an ancestry floor |
| Branch/remote push | NONE performed |

Composed shell requests were refused by host policy in this environment
("a composed form cannot establish the workspace resource authority for its
members"). Every command in this session was therefore issued as a single
command string; no composed form was retried.

## 2. Toolchain actually observed

| Tool | Observed | Route |
| --- | --- | --- |
| bun | `1.4.4` | `~/.bun/bin/bun --version` |
| dafny | `4.11.0` | `dafny --version` (on PATH) |
| node | NOT on PATH (`env: node: No such file or directory`) | — |
| vitest | `4.1.10` | `~/.bun/bin/bun node_modules/vitest/vitest.mjs run --root <pkg> <tests>` |

`node_modules/.bin/vitest` is unusable here because its shebang needs `node`;
running the same `vitest.mjs` through the authorized bun route works. The
`--reporter=basic` reporter no longer exists in vitest 4 and fails at startup.

## 3. Production seam under repair (rebound to ENTRY_HEAD)

| Boundary | File | What actually decides |
| --- | --- | --- |
| Model registration | `sdk/packages/core/src/extensions/tools/definitions.ts` (`createShellTool`, ~L1019) | registers `inputSchema` and `normalizeInput`; `execute` calls `coalesceAdjacentStringHeredocs(normalizeRunCommandsInput(input))` then `executeShellCommands` |
| Model-visible input shape | `sdk/packages/core/src/extensions/tools/schemas.ts` | `RunCommandsInputSchema` = `{commands: string[] (min 1), notifyOnCompletion?}` + `.strict()`; `StructuredCommandInputSchema` / `RunCommandsInputUnionSchema` exist but are NOT the registered model contract |
| Normalization | `helpers.ts` `normalizeRunCommandsToolInput`, `canonicalizeObjectCommandEntries` | command-only object entries canonicalize to strings; an `args`-bearing object is LEFT UNCHANGED, so the strict schema rejects it |
| Validation → approval → dispatch | `sdk/packages/shared/src/tools/create.ts` `createTool` | derives `validateInput` from the registered Zod schema (rejects before approval); AgentRuntime normalizes then validates |
| Policy | `sdk/packages/core/src/runtime/command-policy/` (`command-policy.ts`, `command-risk.ts`, `structured-command-risk.ts`, `path-authority-evidence-builder.ts`, `command-execution-plan.ts`) | policy subject is derived through `joinRunCommandsForParse` → `renderNormalizedCommand` (`command-model-hints.ts:109`) which joins `command + args` with a single space and NO quoting |
| Route selection | `apps/vscode/src/sdk/vscode-runtime-builder.ts` (~L452, ~L461) | `executionMode = options.vscodeTerminalExecutionMode ?? "vscodeTerminal"` passed to `createVscodeRunCommandsTool` |
| Registration of the vscode tool | `apps/vscode/src/sdk/vscode-run-commands-tool.ts` `createVscodeRunCommandsTool` | delegates to `createShellTool(createVscodeShellExecutor(...))` |
| Foreground terminal route | same file, `formatCommandForTerminal` (L423) | renders a structured entry to quoted SHELL TEXT (`[command, ...args].map(quoteShellArg).join(" ")`) |
| Background receiving route | `apps/vscode/src/sdk/command-job-manager.ts` `start()` (L2216, structured branch L2235-2240) | `typeof command === "string"` → shell invocation; else `executable = structured.command`, `args = structured.args ?? []`, `input = undefined` — NO shell rendering |
| Executor fan-out + plan binding | `definitions.ts` `executeShellCommands` / `correlateExecutionPlan` (L609) | exact identity correlation of `commands[i]` against `plan.commands[i].hardenedCommand` (string equality; structured object identity); mismatch throws `command_execution_plan_correlation_failed` before any start |

Conclusion of the discovery: the model could already express an invocation
downstream — the background receiver has always consumed `{command, args}` as
executable + argv — but the REGISTERED model-visible contract admitted only
shell strings, so a model submitting the explicit argv shape was refused
before approval.

## 4. Selected gate paths

| Gate | Path |
| --- | --- |
| Repository hygiene | `package.json` script `verify:repository-hygiene` → `bun factory/scripts/check-repository-hygiene.ts` |
| Extension typecheck | host-verified item `extension-typecheck` (canonical host gate) |
| Focused tests | `~/.bun/bin/bun node_modules/vitest/vitest.mjs run --root <pkg> <test files>` |
