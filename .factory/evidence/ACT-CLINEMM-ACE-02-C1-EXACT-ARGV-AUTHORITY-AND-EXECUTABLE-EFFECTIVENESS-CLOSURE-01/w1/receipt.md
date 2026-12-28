# ACE-02-C1 — W1 receipt (RED → minimal repair → receiving GREEN → ablation)

Runner: `~/.bun/bin/bun` 1.4.4. Every command below is a separate single
command; child exit recorded.

## 1. Inherited baseline re-executed

```
~/.bun/bin/bun x vitest run --root sdk/packages/core --config vitest.config.ts \
  src/extensions/tools/ace02.direct-argv-admission.witness.test.ts
=> 1 file passed, 23 tests passed, exit 0
```

The sealed parent witness is UNCHANGED and still 23/23.

## 2. W1a — production-policy RED discriminator

New witness:
`sdk/packages/core/src/extensions/tools/ace02c1.exact-argv-authority.witness.test.ts`

It drives the REAL `evaluateCommandPolicy` + REAL
`DEFAULT_COMMAND_HOST_ALLOW_RULES` + real R0 `pathAuthorityEvidence` shape on
the fixture-owned root `/ws/root` (the policy is pure; no filesystem access).

**RED (unmodified production source, HEAD 105825101):**

```
~/.bun/bin/bun x vitest run --root sdk/packages/core --config vitest.config.ts \
  src/extensions/tools/ace02c1.exact-argv-authority.witness.test.ts
=> 1 file FAILED, 4 tests FAILED, exit 1
```

| Case | Expected (sound) | Observed |
| --- | --- | --- |
| operand inventory | `extractR0PathOperands({command:"cat",args:["a b"]},"host_safe_cat")` = `["a b"]` | `["a","b"]` |
| permission increase | typed `{command:"cat",args:["a b"]}` decision `ask` (same as shell `cat 'a b'`) | typed `allow` (shell `ask`) |
| empty token collapse | `{command:"pwd",args:[""]}` `matchedRuleSource` undefined | `"host_safe_pwd"` |
| boundary borrowing | `findSafeRuleMatch({command:"git",args:["status --short"]})` ≠ `host_safe_git_status` | `"host_safe_git_status"` |

### Reproduced cause (exact)

`renderNormalizedCommand` (`command-model-hints.ts:109-118`) returns
`command + " " + args.join(" ")` for a structured command. The joined display
is a LOSSY projection: `{command:"cat",args:["a b"]}` and
`{command:"cat",args:["a","b"]}` both render to `cat a b`; `{command:"pwd",
args:[""]}` renders (after `findSafeRuleMatch`'s `.trim()`) to the reviewed
`pwd` no-args shape. Every authority-sensitive consumer of that display —
`findSafeRuleMatch` (positive classification) and
`extractPathOperands`/`extractR0PathOperands` (whitespace split) — therefore
evaluated a subject that is NOT the argv that will run. This is an
authority-relevant loss of subject discrimination, not a display collision:
the typed vector obtained an ALLOW that the equivalent shell invocation
cannot obtain, for an operand the path-authority gate never established.

## 3. W1b — smallest causal GREEN (3 sites, all permission-REDUCING)

1. `command-model-hints.ts` — NEW exported `isArgvFaithfulProjection(cmd)`.
   True for a plain string (the string IS the shell subject). For a structured
   command: true iff `command` is non-empty and whitespace-free AND every
   `args` token is non-empty and whitespace-free (absent `args` → true).
   This is exactly the condition under which
   `render(cmd).split(/\s+/) === [command, ...args]`.
2. `command-safe-rules.ts` `findSafeRuleMatch` — withholds positive promotion
   when the projection is not token-faithful (returns `undefined` → ordinary
   lattice fallthrough, ASK in safe-only). Hard-deny/hard-floor precedence and
   every applicable restriction untouched. NO new safe rules, NO typed
   mode-ALL allowance.
3. `path-authority.ts` — NEW exported `commandArgvTokens(cmd)`; a structured
   command yields its EXACT typed argv tokens (no whitespace split); a shell
   string keeps the whitespace split (the shell performs it).
   `extractPathOperands` and `extractR0PathOperands` both consume it, so the
   evidence producer (`path-authority-evidence-builder.ts:424`, which calls
   `extractR0PathOperands`) and the independent policy consumer stay on the
   SAME positions/order/scope. For token-faithful structured commands the
   token sequence is byte-identical to the previous split.

**GREEN:**

```
=> 1 file passed, 4 tests passed, exit 0
```

### Deliberately narrowed typed subset (reported, not implied away)

A direct-argv vector is positively classified only when its flattened
projection is token-faithful. `{command:"cat",args:["a b"]}` and
`{command:"pwd",args:[""]}` are now ASK, not ALLOW. This is a narrowing, not a
generic interpreter/project-support claim. `cat 'a b'` in shell form was
already ASK.

## 4. W1c — real receiving witness (the mandatory independently authorized positive)

New witness:
`apps/vscode/src/sdk/__tests__/ace02c1.exact-argv-authority-receiving.witness.test.ts`

Reuses the incumbent inert-launch fixture pattern
(`structured-command-join01.bwa02c1.c02.test.ts`: `CLINEMM_EXPERIMENTAL_SANDBOX=off`
in `beforeEach` + a `spawnFactory` returning a fake `SupervisableShellProcess`).
No replacement authorization callback returning hardcoded allow; no alternate
executor.

Seam chain (REAL policy → REAL registered schema → REAL AgentRuntime →
REAL manager):

```
evaluateCommandPolicy + DEFAULT_COMMAND_HOST_ALLOW_RULES   (real host policy)
  -> createVscodeRunCommandsTool, vscodeTerminalExecutionMode "backgroundExec"
  -> AgentRuntime + registered model-visible schema + approval callback
  -> CommandJobManager.start / prepare / spawnFactory (inert)
```

```
~/.bun/bin/bun x vitest run --root apps/vscode \
  src/sdk/__tests__/ace02c1.exact-argv-authority-receiving.witness.test.ts
=> 1 file passed, 3 tests passed, exit 0
```

| Row | Observed |
| --- | --- |
| P01 | real policy on `{commands:[{command:"git",args:["status","--short"]}]}` under safe-only, root `/ws/root` → `commands[0].matchedRuleSource === "host_safe_git_status"`, decision `allow`. Real manager delivered `executable="git"`, `args=["status","--short"]` to the inert launch boundary. 1 approval carrying the exact typed input. |
| N02/N04 | `{command:"git",args:["status --short"]}` (ONE space-bearing argument) → `matchedRuleSource` undefined, decision `ask` (positive promotion withheld; ordinary ASK, not a synthesized DENY). With operator decline: 1 approval, **0 starts**. |
| N02 | With operator approval the collision vector is still delivered as the EXACT one-argument argv `["status --short"]` — no shell re-interpretation, no route fallback. |

Counters (separate, never conflated): reception admission = 1 (approval
observed); prepare executed by the real manager; FIXTURE_STARTS = the inert
`spawnFactory` invocation count. `OS_STARTS=NOT_OBSERVED` (no OS process).
`CONTAINMENT=NOT_OBSERVED`.

## 5. Regression conservation (repaired source, working tree)

| Roster | Command | Result |
| --- | --- | --- |
| Core policy roster | `--root sdk/packages/core` + command-safe-rules(278) + command-policy(47) + path-authority(37) + path-authority-extractor(16) + structured-command-risk(45) + command-execution-plan(24) | **6 files, 447 tests passed, exit 0** |
| Extension route roster | `--root apps/vscode src/sdk/vscode-run-commands-tool.test.ts src/sdk/vscode-runtime-builder.test.ts` | **2 files, 58 tests passed, exit 0** |
| Sealed parent witness | core `ace02.direct-argv-admission.witness.test.ts` | **23 tests passed, exit 0** |
| New discriminator | core `ace02c1.exact-argv-authority.witness.test.ts` | **4 tests passed, exit 0** |
| New receiving witness | vscode `ace02c1.exact-argv-authority-receiving.witness.test.ts` | **3 tests passed, exit 0** |

Zero skips, zero no-selection runs.

## 6. Mandatory ablations

### A2 — exact policy-subject repair disabled at ONE causal site (EXECUTED)

Baseline digests (as-edited, pre-ablation):

```
1396dd43c9e499eff4b747320c6f666049c66ed15bec66489c18a4327325ecc1  command-model-hints.ts
86c007a0bd1a07b52d7b1ef81d3f08f867116dd1bc4d25745b8c3b3177820a8e  command-safe-rules.ts
5d5f5569adde2bd9a0e9a4e3281d9587b88ccd9b0c3c87b1d78f7de5125e1fe3  path-authority.ts
```

Edit (one site, test-only, in the working tree):
`command-safe-rules.ts findSafeRuleMatch` gate became
`if (!isArgvFaithfulProjection(command) && false) { return undefined; }`.

```
~/.bun/bin/bun x vitest run --root sdk/packages/core --config vitest.config.ts \
  src/extensions/tools/ace02c1.exact-argv-authority.witness.test.ts
=> 1 file FAILED, 2 failed | 2 passed, exit 1
```

Intended failures, exactly the classification defects returning:
`{command:"pwd",args:[""]}` → `matchedRuleSource "host_safe_pwd"`;
`{command:"git",args:["status --short"]}` → `findSafeRuleMatch` source
`host_safe_git_status`. The two receiving/operand-inventory cases stayed
green because they depend on the INDEPENDENT `commandArgvTokens` site — the
ablation discriminated exactly the one site it disabled.

RESTORE (byte-identical):

```
86c007a0bd1a07b52d7b1ef81d3f08f867116dd1bc4d25745b8c3b3177820a8e  command-safe-rules.ts
=> 4 tests passed, exit 0   (discriminator GREEN again)
```

### A1 — parent admission selector absent (NOT_RUN as a file ablation)

Residual. The same fact is observed in the sealed parent witness P01
BASELINE DISCRIMINATOR (default registration → no argv branch advertised,
0 approvals, 0 executions, `Invalid input for tool run_commands`), inherited
from ACE-02 and re-executed here in the 23/23 run. No file-level
remove-and-restore was performed for A1 in this session.

