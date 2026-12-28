# ACE-02 — W1 repair receipt

## 1. Baseline RED (unmodified ENTRY_HEAD a55e5842232813b0110d270a990e54f0b36a0583)

Command (single command string; child exit recorded):

```
~/.bun/bin/bun node_modules/vitest/vitest.mjs run --root sdk/packages/core \
  src/extensions/tools/roundc-toolcall-runtime.test.ts
```

Result: `Test Files 1 passed (1)`, `Tests 13 passed (13)`, exit 0.

The incumbent witness asserts the defect at the real runtime seam
(`roundc-toolcall-runtime.test.ts:308-319`): the payload
`{commands:[{command:"git",args:["status"]}]}` produces **0 executed**, **0
approvals** and the feedback `Invalid input for tool run_commands`.

Defect REPRODUCED on the baseline: the registered model-visible schema accepts
legacy shell strings but NOT the explicit argv shape, and the refusal happens
in validation, before approval and receiving.

## 2. Implementation delta (smallest GREEN)

Commit `28c037a69d26ce4d4b4870a0433cdea9f6eff29f` on `main`.

| File | Delta |
| --- | --- |
| `sdk/packages/core/src/extensions/tools/schemas.ts` | ADDITIVE: `DirectArgvCommandEntrySchema` (strict object; `command` string min 1; `args` REQUIRED `string[]`, empty allowed) and `RunCommandsDirectArgvInputSchema` (strict top-level; `commands: array<union(CommandInputSchema, DirectArgvCommandEntrySchema)>` min 1; `notifyOnCompletion?`), plus exported type `RunCommandsDirectArgvInput`. `RunCommandsInputSchema`, `StructuredCommandInputSchema`, `RunCommandsInputUnionSchema` untouched. |
| `sdk/packages/core/src/extensions/tools/definitions.ts` | `createShellTool` config gains host-internal selector `directArgvAdmission?: boolean` (default false). The registered `inputSchema` is the versioned direct-argv schema ONLY when that selector is true. Return type broadened to `AgentTool<RunCommandsInput \| RunCommandsDirectArgvInput, ToolOperationResult[]>`. `execute`, normalization, plan correlation and capability guards unchanged. |
| `apps/vscode/src/sdk/vscode-run-commands-tool.ts` | `createVscodeRunCommandsTool` passes `directArgvAdmission: executionMode === "backgroundExec"` where `executionMode = options.vscodeTerminalExecutionMode ?? "vscodeTerminal"`. Foreground terminal route keeps the unchanged shell-string contract. |

Why this is the smallest seam: the receiving path already consumes the shape.
`CommandJobManager.start` (`command-job-manager.ts:2226-2240`) selects
`executable = structured.command`, `args = structured.args ?? []`,
`input = undefined` — no shell rendering — and `executeShellCommands`
(`definitions.ts`) already correlates per-command plan entries by exact
identity (`correlateExecutionPlan`, L609). Nothing downstream was rewritten.

`args` is REQUIRED on the new entry so a command-only object
(`{command:"git status"}`) is NOT newly designated direct argv: it keeps its
incumbent canonicalization to a shell string (`canonicalizeObjectCommandEntries`).
Unknown entry/top-level keys are rejected (`.strict()`), so a request cannot
smuggle cwd/env/grant/shell. The selector is host-internal — never a model
field and never a route-selection control for the model.

## 3. Evidence: added witness

New file (committed in the same commit):
`sdk/packages/core/src/extensions/tools/ace02.direct-argv-admission.witness.test.ts`

Drives the REAL seams only: `createShellTool` registration → its registered
model-visible JSON schema and validator → `AgentRuntime`
(`normalizeInput` → `validateInput` → `requestToolApproval` → `execute`) →
`normalizeRunCommandsInput` + `coalesceAdjacentStringHeredocs` →
`executeShellCommands` plan correlation → a RECORDING executor that starts no
process.

Command and result (exit 0):

```
~/.bun/bin/bun node_modules/vitest/vitest.mjs run --root sdk/packages/core \
  src/extensions/tools/ace02.direct-argv-admission.witness.test.ts
=> Test Files 1 passed (1); Tests 23 passed (23)
```

Row map:

| Row | Observed result |
| --- | --- |
| P01 positive | Direct-argv registration advertises a schema carrying the argv branch; 1 approval with the EXACT argv input; executor receives `{command:"git",args:["status","--short"]}`; no "Invalid input" feedback |
| P01 baseline discriminator | Default registration advertises no argv branch; 0 approvals; 0 executions; `Invalid input for tool run_commands` |
| P02 | `args: []` arrives as an own empty argv (keys exactly `args`,`command`); `args:[""]` preserved; command-only object still canonicalizes to the shell string `"git status"` (not promoted) |
| P03 | Legacy string command identical on both registrations; `notifyOnCompletion: true` reaches the executor context |
| P04 | Mixed batch `["ls -la", {git status --short}, {git log -1}]` preserved in order; typed entry not shell-converted |
| N01 (9 subcases) | unknown entry field, forged env / grant / shell, non-array args, non-string args, empty command, unknown top-level field, ambiguous bare typed object → 0 approvals, 0 executions, validation feedback |
| N02 | `["status --short"]` ≠ `["status","--short"]` at the receiving boundary; literals `"a b; rm -rf /"`, `""`, `"x'y"` preserved verbatim |
| N06/N07 | a plan entry that binds the lossy display text (`"git status --short"`) for a distinct argv vector throws `command_execution_plan_correlation_failed` with 0 executor calls; cardinality mismatch likewise |
| N08 | declined approval → 1 approval observation, 0 executions |

Evidence class: `SYNTHETIC_REAL`. `FIXTURE_STARTS` = recorded executor
invocations. `OS_STARTS=NOT_OBSERVED` (no process was ever spawned).
`CONTAINMENT=NOT_OBSERVED`. No adversarial subject was launched.

## 4. Regression rosters (repaired source, committed bytes)

```
~/.bun/bin/bun node_modules/vitest/vitest.mjs run --root sdk/packages/core \
  src/extensions/tools/ace02.direct-argv-admission.witness.test.ts \
  src/extensions/tools/roundc-toolcall-runtime.test.ts
=> 2 files passed, 36 tests passed, exit 0
```

```
~/.bun/bin/bun node_modules/vitest/vitest.mjs run --root sdk/packages/core \
  src/extensions/tools/roundc-toolcall-runtime.test.ts \
  src/extensions/tools/helpers.run-commands.test.ts \
  src/extensions/tools/roundc-toolcall-normalization.test.ts \
  src/extensions/tools/roundc-toolcall-json-object-array.test.ts \
  src/extensions/tools/shell-contract.test.ts \
  src/extensions/tools/definitions.test.ts
=> 6 files passed, 164 tests passed, exit 0
```

```
~/.bun/bin/bun node_modules/vitest/vitest.mjs run --root apps/vscode \
  src/sdk/vscode-run-commands-tool.test.ts src/sdk/vscode-runtime-builder.test.ts
=> 2 files passed, 58 tests passed, exit 0
```

## 5. Ablations — NOT EXERCISED (recorded residual)

The two required one-site causal ablations (A1 remove the new admission →
P01 RED; A2 remove the new route guard / exact-shape discriminator → the
associated negative must fail) were NOT executed in this session. The
discriminating evidence that exists instead is the in-test baseline
discriminator (P01 second case): the same payload on the default registration
(the pre-repair contract) is refused with 0 approvals / 0 executions — an
observation of the two arms at the real seam, not a per-file restoration with
recorded hashes. **Residual: A1/A2 ablations with restoration hashes are
NOT_RUN.**

## 6. Known residual on identity-based authority

`renderNormalizedCommand`
(`sdk/packages/core/src/runtime/command-policy/command-model-hints.ts:109-118`)
joins `command + args` with a single space and no quoting; the policy join
(`structured-command-risk.ts:2277 joinRunCommandsForParse`) and the parser
evidence digest (`path-authority-evidence-builder.ts:581`) both use it. Two
distinct argv vectors can therefore present the SAME rendered policy subject.

The receiving boundary and the execution-plan correlation preserve exact argv
(proved by N02 + N06/N07), and `correlateExecutionPlan` refuses a plan entry
whose identity does not match. But the POLICY CLASSIFICATION path still
renders. No bounded policy change was made in this ACT. **Residual: lossy
policy rendering is UNCHANGED and NOT qualified as sound for argv-distinct
vectors; the typed path inherits the incumbent policy subject text.**

