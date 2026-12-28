# ACE-01 — Execution Contracts and Capability Architectural Recon

ACT: `ACT-CLINEMM-ACE-01-EXECUTION-CONTRACTS-AND-CAPABILITY-ARCHITECTURAL-RECON-01`
Epic: ACE — Authority-Constrained Execution · Date: 2026-12-28
Disposition: **D1 — ACE01_INCUMBENT_CAPABILITY_RECON_COMPLETE**
Delta: `PRODUCTION_DELTA=NONE`, `FORMAL_MODEL_DELTA=NONE`, `CORPUS_DELTA=NONE`
Evidence classes: **SOURCE_ESTABLISHED** / **STRUCTURAL** only. No LIVE, no executed receipt
(see §7 — the incumbent runner could not be invoked in this shell; recorded as a real residual).

---

## 0. Answer in one paragraph

**The incumbent contracts are sufficient; the gap is admission, not architecture.**
`StructuredCommandInput` → `CommandExecutionPlan` → `CommandInvocation`/`CommandCapability` →
`SandboxBackend.prepare()` → direct-argv spawn already exists end to end in the host-owned background
route, including fail-closed behaviour on a missing backend and on a `prepare()` throw. The single
blocking defect is at the **model-facing admission seam**: the production `run_commands` tool registers
`inputSchema: RunCommandsInputSchema`, whose advertised JSON schema is `commands: string[]` (strict), and
`createTool` derives `validateInput` from that same schema. A structured entry
`{"commands":[{"command":"…","args":[…]}]}` is therefore **rejected before approval**, and the union arm
that admits it (`RunCommandsInputUnionSchema`) is reachable only *after* validation. This is a
discoverability/admission omission at an existing seam — **not** evidence for a new abstraction, DSL,
manifest, capability system or command tool.

**Verdict: REUSE_WITH_BOUNDED_SEAM_REPAIR** — one bounded change, at one existing seam.

---

## 1. W0 — Custody

| Fact | Observed value | How observed |
| --- | --- | --- |
| Authorized root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` | `pwd`, `git rev-parse` |
| Branch | `main` | `git symbolic-ref --short HEAD` |
| HEAD | `f8321dddba61608ad3ed26865e765e40d30df4e5` | `git rev-parse HEAD` |
| Tree | `3a38c16e3227e80d8a79dbc53bdf43f003ee1b1e` | `git rev-parse HEAD^{tree}` |
| Working tree | **clean** — `git status --porcelain=v1` empty | `run_commands` job `cmd_my7oalnhpchqv2gn` |
| Stashes | 1 preserved: `stash@{0}: On main: SEP01-baseline-vscode` — untouched | `git stash list` |
| Worktrees | primary + 4 `prunable` detached worktrees under `/private/tmp` — untouched | `git worktree list` |
| In-progress Git ops | none (`MERGE_HEAD`, `CHERRY_PICK_HEAD`, `rebase-merge`, `rebase-apply`, `index.lock` absent) | `ls .git` |

Notes:
- `inspect_git` was **refused** (`{"status":"refused","reason":"authority_unbound"}`) — the bounded tool's
  host authority was not bound in this session. Custody was therefore established with ordinary `git`
  invocations, each as a **separate single command**. No authority was widened and no denial was routed
  around.
- Composed shell requests (`cd X && git …`, `cmd1 | cmd2`) are **refused by host policy** ("a composed
  form cannot establish the workspace resource authority for its members"). Five such refusals occurred
  and were complied with; every fact above came from separate single commands.
- The preparation note's HEAD `6d56b1f54f8c19da29d8a221659c33d44532266b` is **not** the observed HEAD.
  It was explicitly not a required identity; the actual checkout is `f8321dddb…`.
- No prior ACE-01 evidence existed. The AA frozen corpus and the AA-05-34-C8 sealed artifacts are preserved
  and were **not** re-opened or re-verified. Frozen statements stand unchanged: AA-05-34-C8 closed D1-S at
  sealed subject `f89fd54118c5f7d361567171eb0d58b96e944a73`; corpus SHA-256
  `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad`; 47/47 keys and 161/161 fields
  qualified; paired F01/F02 outgoing-request values 1/1 and 3/3; no strict reduction demonstrated;
  pending approvals NOT_OBSERVABLE in those paired fixtures; WAIT_REDUCTION=NOT_MEASURED and
  LIVE=NOT_OBSERVED for that qualification.

---

## 2. W1 — Source map of the actual control path

Evidence class in this section: **SOURCE_ESTABLISHED** (read from the named source at the observed HEAD)
unless a receipt is named.

### 2.1 Model-visible registration (the seam that decides everything)

| Path : symbol : span | Role | Observed guarantee |
| --- | --- | --- |
| `sdk/packages/core/src/extensions/tools/schemas.ts:127-131` `CommandInputSchema` | shell-string arm | `z.string()` |
| `…/schemas.ts:133-142` `StructuredCommandInputSchema` | the typed entry | `{ command: string (min 1), args?: string[] }`. **No** per-entry `cwd`, env, or capability field. |
| `…/schemas.ts:144-147` `StructuredCommandEntrySchema` | union | `CommandInputSchema \| StructuredCommandInputSchema` |
| `…/schemas.ts:161-183` `RunCommandsInputSchema` | the **registered** schema | `commands: array(CommandInputSchema).min(1)` + optional `notifyOnCompletion`; **`.strict()`** |
| `…/schemas.ts:184-187` `StructuredCommandsInputSchema` | structured container | `commands: array(StructuredCommandEntrySchema)` — not strict, **not registered** |
| `…/schemas.ts:199-218` `RunCommandsInputUnionSchema` | permissive union | admits structured entries / arrays / bare objects — exists, but see below |
| `sdk/packages/core/src/extensions/tools/definitions.ts:1050` `createShellTool` → `inputSchema: RunCommandsInputSchema` | **model-visible schema** | the advertised JSON schema derives from `RunCommandsInputSchema` only |
| `sdk/packages/shared/src/tools/create.ts:131-145` `createTool` | schema → JSON + validator | `zodToJsonSchema(config.inputSchema)` produces the model-visible schema; when the input is a Zod type, `validateInput` is auto-generated from that **same** schema |
| `sdk/packages/agents/src/agent-runtime.ts:13637` then `:13675` | ordering | `normalizeInput` runs **first**, then `validateInput`; a validation failure reports `Invalid input for tool <name>` **before** `requestToolApproval` |

**Consequence — the decisive finding.** The structured entry is neither advertised nor admitted:
1. The model-visible schema advertises `commands: string[]` + `notifyOnCompletion` only. A model that
   wants direct argv has no advertised way to ask for it.
2. `validateInput` is generated from `RunCommandsInputSchema` (strict, `commands: string[]`), so
   `{"commands":[{"command":"bun","args":["--version"]}]}` fails validation **pre-approval**.
3. `RunCommandsInputUnionSchema` — the only schema admitting structured entries — is reached only inside
   `normalizeRunCommandsInput` (`helpers.ts:302-318`), i.e. inside `execute()` and the policy/plan
   builders, which run **after** `validateInput`.
4. The compatibility canonicalizer cannot rescue it: `normalizeRunCommandsToolInput`
   (`helpers.ts:420-582`) has a `{commands:[{command}]}` branch (`canonicalizeObjectCommandEntries`,
   `helpers.ts:124-183`) that **deliberately refuses** any member carrying `args`
   (`helpers.ts:167-171` — "EXACTLY one key: `command`"), because accepting `args` "would silently change
   how the command is rendered (argv form versus shell form)". Everything not rewritten is left for the
   strict schema to reject.

Incumbent witness for exactly this behaviour: `sdk/packages/core/src/extensions/tools/roundc-toolcall-runtime.test.ts:308-319`
asserts `{commands: [{command: "git", args: ["status"]}]}` yields **0 executions**, **0 approvals** and a
tool result containing `Invalid input for tool run_commands`.

### 2.2 Policy / host authority

| Path : symbol : span | Role | Observed guarantee |
| --- | --- | --- |
| `…/command-policy/command-policy-types.ts:11-30` | authority lattice | `effectiveDecision >= hostDecision`; model may only escalate (ALLOW < ASK < DENY) |
| `…/command-policy-types.ts:49` `CommandHostMode` | authority source | `manual` \| `safe-only` \| `all` — typed operator intent, not a boolean |
| `…/command-policy-types.ts:83-195` `CommandDecisionSource` | verdict provenance | incl. `host_hard_deny`, `host_mode_all_opaque_authority_indeterminate`, `risk_hard_floor`, `risk_v2_structured_promotion`, `host_workspace_realpath_authority`, `host_mktemp_*_unbound` |
| `…/command-policy-types.ts:256-409` `CommandHostAuthorization` | the real authority input | host-supplied roots/cwd, realpath evidence, temp-authority evidence, temporary external roots. Model metadata is never an input. |
| `…/command-policy-types.ts:523-565` `buildFilesystemCreateOnlyCapabilityForCommand` | the only capability-minting helper | 4 gates (exact rule family, host evidence integrity, resolved executable identity, exact command family); `undefined` otherwise — **narrowing only** |
| `…/command-policy.ts:163-189` | normalization | accepts `string` and structured elements; a structured element needs a non-empty string `command` |
| `…/command-policy.ts:273`, `:518`, `:631` | classification subject | the decision is taken on `renderNormalizedCommand(command)` — a **rendered** string that also feeds the opaque-authority gate |
| `…/command-model-hints.ts:109-118` `renderNormalizedCommand` | renderer | `${command} ${args.join(" ")}` — **unquoted** join, used for classification/diagnostics |
| `…/command-safe-rules.ts` `findSafeRuleMatch`, `isOpaqueShellRendered`, `DEFAULT_COMMAND_HOST_ALLOW_RULES` | lexical safe rules | only a positive bounded rule match may ALLOW in `safe-only`; absence of a danger match never implies ALLOW |
| `…/structured-command-risk.ts:1-120` | V2 AST classifier | promotes a V1 ASK→ALLOW only under 8 gates incl. SHA-256 source binding, protocol version, `complete` parse, supported dialect, no opaque constructs, every reachable simple command matching the V1 safe matcher; never weakens DENY or never-auto-approve |

**Shared-constraint observation.** A structured entry is classified through the **same** renderer, the
same safe-rule matcher, the same R5 hard floor and the same realpath evidence as an opaque shell string.
Nothing is granted because the request was structured.

### 2.3 `CommandExecutionPlan`

| Path : symbol : span | Role | Observed guarantee |
| --- | --- | --- |
| `…/command-execution-plan.ts:63-166` `buildCommandExecutionPlan` | canonical plan | cardinality invariant `normalized.length === perCommand.length`, else `undefined` (fail closed) |
| `…/command-execution-plan.ts:141-160` | per-entry hardening | `applySafeExecutionProfileToCommand` rewrites the **typed `args` array in place** — the renderer/string-splitter is never consulted, so argv boundaries survive spaces/quotes |
| `…/command-execution-plan.ts:127-139` | per-entry capability | `executionCapability` is derived **only** when `matchedRuleSource === "host_safe_mktemp_default_temp"` and `hostAuthorization` is present. Every other entry carries **no** per-entry capability. |
| `…/command-execution-plan.ts:194-201` `toPlanCommand` | plan record | `{ command, args: command.args ?? [] }` — typed args conserved |
| `…/safe-execution-profile.ts:86-117` | profiles | `GIT_GLOBAL_HARDENING` (`--no-pager`, `-c core.pager=cat`, `-c core.fsmonitor=false`, `-c core.hooksPath=/dev/null`) + `DIFF_FAMILY_SUFFIX` (`--no-ext-diff`, `--no-textconv`) |

Confirms the preparation note: the plan's per-entry `executionCapability` is a **narrow create-only
grant**, not a general `CommandCapability`. The broader capability is built by the host at the receiving
seam (§2.5). The two are distinct channels; no transfer exists, so none was assumed.

### 2.4 `CommandCapability` / `CommandInvocation` — existing contract substrate

| Path : symbol : span | Field/role | Observed guarantee |
| --- | --- | --- |
| `sdk/packages/core/src/runtime/sandbox/types.ts:188-203` `CommandCapability` | resource contract | `readonlyRoots`, `writableRoots`, `denyReadSubpaths?`, `network`, `environment`, `cwd?`, `tempRoot?`, `createOnlyRoots?`, `sshAuthenticationAuthority?` — **host-bound effective facts, not model grants** |
| `…/sandbox/types.ts:212-218` `CommandInvocation` | invocation contract | `executable`, `args: readonly string[]`, `cwd`, `env`, `input?` — **argv is a typed array; no shell string anywhere** |
| `…/sandbox/types.ts:256` `EnvironmentSemantics` | env contract | `"overlay"` (legacy merge) vs `"complete"` (sandbox env IS the whole env) |
| `…/sandbox/types.ts:277-305` `SandboxPreparedInvocation` | prepared output | executable/args/cwd/env/input + `envSemantics` + optional `cleanup` + `backendId` |
| `…/sandbox/types.ts:359-368` `SandboxBackend` | backend contract | `id`, `isAvailable()`, `prepare({capability, command})`; a throw is **fail-closed** |
| `…/sandbox/types.ts:317-341` `SandboxError` | failure taxonomy | `backend-unavailable` \| `canonicalization-failed` \| `profile-generation-failed` \| `profile-write-failed` \| `launch-prepare-failed` |
| `…/sandbox/sandbox-backend.ts:31` `DEFAULT_SANDBOX_MODE` | default | hardcoded `"disabled"` |
| `…/sandbox/sandbox-backend.ts:74-127` `getSandboxBackend` | dispatcher | opt-in gate; unavailable substrate ⇒ `undefined` (executor must treat as "do not run"), **never** uncontained execution |

**Sufficiency answer.** `CommandCapability`/`CommandInvocation` already express a bounded invocation,
including `cwd` and the effective environment, with **no new field required**. The open question is not
expressiveness but *who supplies the values* — see §4 (broad reads) and §6 (candidate scope).

### 2.5 Receiving route — where the plan becomes a real launch

**Host-owned background route (`CommandJobManager`)**

| Path : symbol : span | Role | Observed guarantee |
| --- | --- | --- |
| `apps/vscode/src/sdk/vscode-run-commands-tool.ts:1229-1248` `createVscodeRunCommandsTool` | registration | delegates to `createShellTool(createVscodeShellExecutor(...))` — inherits the schema of §2.1 |
| `apps/vscode/src/sdk/command-job-manager.ts:2226-2240` | **argv binding** | string ⇒ `getShellInvocation(shell, cmd)`; **structured ⇒ `executable = structured.command; args = structured.args ?? []; input = undefined`** — no shell, no parsing |
| `…/command-job-manager.ts:2294-2307` | seatbelt-required gate | `context.mandatorySeatbeltExecution` + no sandbox mode ⇒ `buildSandboxUnavailableResult`, no spawn |
| `…/command-job-manager.ts:2330-2343` | fail-closed | opt-in recognized but `backend === undefined` ⇒ sandbox-unavailable result, **no spawn** |
| `…/command-job-manager.ts:2357-2372` | capability supply | `buildExperimentalReconCapability({cwd, workspaceRoots, networkOverride, sshAgentOverride})` from the host's `safeYoloCapabilitySource` — **host-selected**, never model-supplied |
| `…/command-job-manager.ts:2393-2397` | per-command typed channel | `createOnlyRootsForThisJob` from the closed typed slot `context.perCommandExecutionCapability` / `executionCapability` |
| `…/command-job-manager.ts:2399-2418` | `prepare()` call | `backend.prepare({capability, command: {executable, args, cwd, env, input}})` |
| `…/command-job-manager.ts:2419-2438` | fail-closed | a `prepare()` throw ⇒ `spawn_failed` with `sandbox-prepare-failed: …`, **no spawn** |
| `…/command-job-manager.ts:2446-2462` | **structural spawn binding** | `executable/args/input/spawnCwd/spawnEnv/envSemantics/cleanup` all replaced by what the backend produced; the canonicalized `cwd` is what reaches `spawn()` |
| `…/command-job-manager.ts:2474-2494` | launch | `spawnFactory({executable, args, cwd: spawnCwd, env: spawnEnv, input, envSemantics}, …)` |

**Native terminal route (default `vscodeTerminal` mode)**

| Path : symbol : span | Role | Observed guarantee |
| --- | --- | --- |
| `…/vscode-run-commands-tool.ts:413-431` `formatCommandForTerminal` + `quoteShellArg` | **rendering** | a structured entry becomes **shell text**: `[command, ...args].map(quoteShellArg).join(" ")` |
| `…/vscode-run-commands-tool.ts:781` | call site | `const terminalCommand = formatCommandForTerminal(command)` — the terminal route consumes the rendered string |

**Conclusion:** the native terminal route does **not** preserve argv boundaries as a launch contract — it
preserves them as a *quoting* which a shell then re-parses. Structured JSON on that route is **not** a
direct-argv launch and **not** containment evidence.

**Incumbent non-shell bounded tools**

| Tool | Registration / class | Authority |
| --- | --- | --- |
| `read_files`, `search_codebase`, … | `definitions.ts:707`, `:839` (`zodToJsonSchema(...)` explicit) | host-established root + per-path disclosure boundary |
| `inspect_json`, `scoped_integrity_verify`, `list_repository_files`, `inspect_git`, `glob_workspace_files`, `search_workspace_text`, `inspect_git_history`, `read_workspace_matches` | `apps/vscode/src/sdk/sdk-tool-policies.ts:68-114` | read-class **for auto-approval governance only**; the class label confers no resource authority (stated in-source at `:82-113`) |
| `run_commands`, `execute_command`, `cancel_command` | `sdk-tool-policies.ts:123` | the command policy of §2.2 |

**Second host (bounded portability check — CLI).** `apps/cli/src/runtime/command-policy-host.ts:137-194`
`cliResolveHostAuthorization` maps `autoApproveTools` → `"all"` / `"manual"`; `:397-433`
`cliEvaluateCommandToolApprovalWith` calls `evaluateCommandPolicy` then `evaluateCommandRiskWithParser`.
The CLI has **no** user-visible safe-only flag (documented `:240-268`), so V2 promotion is dormant there.
The CLI consumes the **same** canonical policy, plan builder and normalizers — shared types, but the
receiving launch path was not independently traced to a spawn in this recon (**UNKNOWN**, not assumed
at parity with VS Code).

### 2.6 The six-stage distinction

1. **Proposed objective / parsed input** — `normalizeRunCommandsInput` (`helpers.ts:302-318`); at the
   production seam this is unreachable for a structured entry (§2.1).
2. **Declared resources / risk estimate** — untrusted; `CommandHostAuthorization` fields are host-built.
   No model metadata is an authority input.
3. **Host/operator authorization** — `evaluateCommandPolicy` + R5 hard floor + V2 promotion gates; the
   verdict source is always recorded.
4. **Effective bound capability and chosen route** — capability built by
   `buildExperimentalReconCapability` (host); route chosen by `vscodeTerminalExecutionMode`. The *plan's*
   per-entry capability is a separate, much narrower channel.
5. **Backend availability / preparation / enforced launch** — `getSandboxBackend` → `prepare()` →
   structural spawn binding; fail-closed at both `undefined` and throw.
6. **Observed completion / outputs / side effects** — job terminal state; not inferred from a
   successful `prepare()`.

No earlier stage proves a later one. A `CommandCapability` serialization test is not an enforcement test.

---

## 3. W1a — structured-to-capability reuse discriminator

Request shape examined (representation only — not task authorization to run Bun):
`{"commands":[{"command":"bun","args":["--version"]}]}`

| Layer | Evidence question | Answer | Class |
| --- | --- | --- | --- |
| **Model-visible registration** | Is the structured entry genuinely advertised? | **No.** The registered `inputSchema` is `RunCommandsInputSchema`; its JSON schema advertises `commands: string[]` + `notifyOnCompletion`. Structured entries are **runtime-only** — present in the union and in normalize/policy code, absent from the advertised surface. | SOURCE_ESTABLISHED |
| **Parsing and normalization** | Does the runtime accept the advertised typed shape? | **Only after validation, and validation rejects it.** `validateInput` derives from `RunCommandsInputSchema` (strict). `normalizeRunCommandsToolInput` refuses a member carrying `args`. Argv order / empty-arg / space / quote / cardinality conservation therefore **cannot be exercised at the production seam** today. | SOURCE_ESTABLISHED |
| **Policy / host authority** | Is the decision bound to the exact normalized subject and current context? | Yes, when reached: `renderNormalizedCommand` → same safe-rule matcher, same R5 hard floor, same realpath evidence, same opaque-authority gate as an opaque string. No grant from model metadata. | SOURCE_ESTABLISHED |
| **CommandExecutionPlan** | Are typed executable/args conserved or hardened? | Conserved **and** hardened in place: `applySafeExecutionProfileToCommand` rewrites the typed `args` array — the renderer is never consulted. The only per-entry `executionCapability` is the narrow mktemp create-only grant; a general `CommandCapability` is **not** attached by the plan. | SOURCE_ESTABLISHED |
| **CommandCapability / CommandInvocation** | Can existing fields express the bounded execution, incl. `cwd`? | **Yes, with no new field.** `CommandInvocation{executable,args[],cwd,env,input?}` + `CommandCapability{readonlyRoots,writableRoots,denyReadSubpaths?,network,environment,cwd?,tempRoot?,createOnlyRoots?,sshAuthenticationAuthority?}`. Effective identity/authority is checked at the receiving seam (§2.5), not in the plan. | SOURCE_ESTABLISHED |
| **Receiving route / backend / launch** | Does the route consume bound argv directly, or render shell text? | **Background: direct argv** — `CommandJobManager.start` takes `structured.command`/`structured.args` verbatim through `prepare()` into the structural spawn binding. **Native terminal: shell text** via `formatCommandForTerminal`. Only the background path is a direct-argv launch. | SOURCE_ESTABLISHED |

### Verdict

**REUSE_WITH_BOUNDED_SEAM_REPAIR.**

The exact gap is a single **admission seam**, not a missing contract:

> `createShellTool` advertises and validates `RunCommandsInputSchema`, which does not admit the
> `StructuredCommandInput` entry that `RunCommandsInputUnionSchema`, `normalizeRunCommandsInput`,
> `buildCommandExecutionPlan` and `CommandJobManager.start` already consume. The typed value cannot reach
> the layers that already support it.

Proposed bounded change (for a **later** ACT, not implemented here): make the *existing* structured entry
admissible at that same seam (advertise + validate it) while preserving strict rejection of ambiguous
shapes. It reuses `StructuredCommandInputSchema` / `StructuredCommandEntrySchema` as they are; it adds no
new operation contract, field, tool, DSL, policy kernel, capability system, or sandbox backend.

**Not proposed:** a new model-visible field (per-entry `cwd`, env, or a capability grant). The recon found
no need: `cwd` and environment are host premises (`buildExperimentalReconCapability({cwd, workspaceRoots})`),
and the lawful context-selection route is the existing host-provided tool `cwd`. If a future objective
genuinely needs a model-selected working directory, that is an **operator design decision** on a new
model-visible field — reported, not assumed.

Discriminating negatives that must survive the repair: a structured entry must not bypass
DENY/unknown/ASK; it must not cause a second dispatch; a missing backend or a `prepare()` throw must stay
fail-closed; and capability must not be broadened by format conversion.

---

## 4. W2 — capability sufficiency, per route

Outcome vocabulary: ENFORCED_OBSERVED · SOURCE_CONSTRAINED_NOT_EXECUTED · UNSUPPORTED · UNKNOWN ·
NOT_APPLICABLE. Every cell is **SOURCE_CONSTRAINED_NOT_EXECUTED** unless stated — **no** cell is
ENFORCED_OBSERVED, because no launch receipt was obtainable in this session (§7).

| Dimension | Host-owned background (Seatbelt, darwin) | Native terminal | Bounded non-shell tools | CLI |
| --- | --- | --- | --- | --- |
| **Filesystem** | Broad reads: profile emits `(allow file-read*)` then `(deny file-read* (subpath X))` per `denyReadSubpaths`. `readonlyRoots` ⇒ `(deny file-write* (subpath))`; `writableRoots` = workspace roots (`sandbox-policy.ts:1036-1092`). **Broad reads are not least-privilege reads.** | Not contained by this contract; the terminal is user-controlled. | Host-established authorized root + per-path disclosure boundary; typed results with honest statuses. | UNKNOWN |
| **Process / tool identity** | `executable`/`args` bound directly for structured input; canonicalized `cwd` from `prepare()`; `environment.mode:"sanitized"` + `SAFE_ENVIRONMENT_BASELINE`; `envSemantics:"complete"` must be honoured. PGID helper registration exists (`command-job-manager.ts:2505-2518`); child-tree containment was **not** measured here. | Shell re-parses the rendered string; binary identity resolved by the shell. | NOT_APPLICABLE (no child process). | UNKNOWN |
| **Network / credentials** | `(deny network*)` when `capability.network === "deny"` (default); `(allow network*)` under the Safe-YOLO opt-in. `sshAuthenticationAuthority` defaults to deny; `"agent"` reintroduces `SSH_AUTH_SOCK` scoped to the canonical socket path. Credential-shaped env is not inherited unless allowlisted. No per-port/hostname granularity (Wave-1). | Inherits ambient user env/network. | No network (pure/bounded). | UNKNOWN |
| **Approval / dispatch** | Authority minted by host (`CommandHostMode`, `CommandHostAuthorization`); fail-closed on `backend === undefined`, `prepare()` throw, and `mandatorySeatbeltExecution` without a mode. | Command policy applies at approval; the terminal then runs the text. | Read-class for auto-approval governance only; the label confers no authority. | Same canonical policy; no safe-only flag. |
| **Output** | Bounded retained output; terminal state is completion authority; exit observed, not inferred. | Terminal snapshot; completion by marker/fallback. | Bounded typed results with explicit status semantics. | UNKNOWN |

**Documented limitations (no workaround proposed).**
- Broad `(allow file-read*)` reads outside the workspace remain the posture; the deny list is a curated
  credential set, not least privilege. Recorded as a limit — **not** claimed as isolation.
- A `prepare()` failure or an absent backend is a **hard stop**, never a silent degradation.
- Structured JSON acceptance is not containment: restrictions must hold for the whole process tree, and
  children may still interpret their own languages.

---

## 5. Architectural alternatives — ranked decision

| Alt | Description | Reuse | New trusted boundaries | Correctness/authority effect | Cross-project reach | Backend feasibility | Discoverability | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **B** | `StructuredCommandInput` + incumbent plan/capability (one typed executable/argv request through the host-approved plan and effective resource grant) | **Highest** — schema, plan, capability, backend, launch all reused | **0 new** (one seam repair) | Neutral-positive: same lattice, same hard floor, same fail-closed | High — argv shapes shared across projects | Already implemented in `CommandJobManager.start` | **Today: none (not advertised)**; the repair fixes exactly this | **Lowest** |
| **A** | Incumbent classifier + better model routing/readiness discovery | High | 0 | Neutral | Medium | Already exists | Medium (prompt/routing only) | Low |
| **D** | No capability layer; keep classifier for residual; improve observation/measurement | High | 0 | Neutral | n/a | n/a | n/a | Lowest |
| **C** | Project descriptor / manifest format | **Lowest** | ≥1 new trusted boundary | **Risky**: a declaration can never grant authority | High in theory | Unknown | New | Highest |

**Decision: B, as a single bounded seam repair, ranked first.**
- C is **rejected**: no source evidence shows a *data* gap that A/B cannot solve. A descriptor would add a
  trusted boundary that cannot grant authority or certify effects, while existing capability fields
  already express the resource envelope (§2.4).
- A and D are valid **complements**, not substitutes: neither opens the typed route.
- Rejecting new architecture is justified because the receiving route *already* consumes direct argv and
  already fails closed; a second contract would duplicate a working path and create divergence risk that
  the incumbent design explicitly guards against (`command-execution-plan.ts:6-18` — the plan shape "must
  not diverge across hosts").

---

## 6. W3 — scaling across projects

Representation scaling ≠ script-semantics prediction. The shared contract is the **resource envelope**
(`CommandCapability`) plus **argv/context binding** (`CommandInvocation`, host `cwd`, sanitized env). The
per-project part is the executable/argv/context — never a registered command family.

| Environment | Survives argv/executor/cwd/language change | Remains project-specific | Not safely inferable/enforceable | Already covered by bounded read routes | Classifier/approval fallback |
| --- | --- | --- | --- | --- | --- |
| **Bun/TypeScript** | read/write roots, deny-read subpaths, network, sanitized env, create-only temp, argv binding | resolved `bun`/`tsc`/script path, workspace root, `cwd`, lockfile/toolchain presence | what a `*.ts` script *does* at runtime; network calls inside a build | custody/inventory, reading sources | opaque shell, non-allowlisted flags, registry traffic |
| **Dafny/Nix** | same envelope; create-only temp; deny-read credential paths | `dafny`/`z3`/`nix` resolution, project `cwd`, `.dfy` inputs, derivation paths | verification side effects; substituter network fetches | reading `.dfy`/receipt files, inventory | Nix substitution (network), opaque invocations |
| **Java/Nim or infra** | same envelope; workspace write scope | `javac`/`java`/`nim` resolution, classpath/output dirs, `cwd` | dependency resolution over the network; arbitrary plugin execution | file inventory/read | remote registry, deployment/publish commands |

**Answer to the scaling question.** A capability-only authorization strategy is **not** sufficient on its
own: the classifier/approval fallback must remain for opaque shell, network-reaching build tooling and
remote mutation. What scales is the *representation* — the same typed entry + plan + capability contract
covers all three environments without registering each command/script family. The remaining cost is
project-specific **binding** (executable/args/cwd), not project-specific authorization rules.
Local test/build versus remote mutation/publication remain distinct trust classes; **remote writes and
secrets stay out of the candidate scope.**

### Recorded objectives (bounded sample — none expanded here)

No AA-corpus row was re-opened or added; these are recurring shapes the source evidence makes reachable,
recorded as *hypotheses*, not measured savings.

| Objective | Current route & authority | Avoidable friction hypothesis | Correct incumbent alternative | Truly unobservable |
| --- | --- | --- | --- | --- |
| Custody / inventory | `inspect_git`, `inspect_git_history` (bounded read) or shell string via safe rule + git hardening profile | **Low** — bounded tools already cover it | incumbent bounded tools | pending-approval episodes not recorded |
| Toolchain discovery (`bun --version`, `node --version`) | shell string → policy; readiness via host provider | **Medium** — typed argv is the natural shape; today it is a shell string needing classification | structured entry through the same plan/capability | whether the model *would* choose it |
| File inventory / glob | `list_repository_files`, `glob_workspace_files` | **None** — covered | incumbent bounded tools | n/a |
| Bounded JSON inspection | `inspect_json` | **None** — covered | incumbent bounded tools | n/a |
| Local build / test invocation | shell string → classifier → often ASK | **Medium-High** — argv form removes quoting/parse ambiguity | structured entry + host plan/capability | whether approval friction actually drops |

### Future effectiveness validation (specification only — nothing implemented)

- **PRIMARY:** actual pending-approval episodes per correctly completed comparable task; separately,
  human waiting duration from real pending/settlement monotonic boundaries. Count **episodes**, not UI
  screenshots or duplicate notifications; explicitly *unavailable* if unobservable.
- **Secondary:** outgoing requests, command/tool calls, repeated discovery, verification attempts/starts,
  operator confirmations, elapsed/active time, model-visible tool discovery/selection. MPS-04 telemetry is
  a candidate source only after its availability and authority-neutral coverage are verified.
- **Safety/quality constraints:** unchanged required fact/artifact completeness; no unauthorized
  effects/dispatch; legitimate refusals preserved; no regression in correct completion; all operator/setup
  costs accounted for. Report absolute counters, denominators/exclusions, distributions, uncertainty.
- **Positive outcome** requires a measured strict improvement in at least one declared primary metric
  without shifting cost to hidden confirmations or relaxing safety. No effect or inconclusive is valid.
- **Incumbent event sources** (no new observer): `CommandJobManager` job records / terminal snapshots,
  `CommandDecision.source` per verdict, and the tool-call/result stream. The exact missing field for
  waiting duration is a host-owned pending/settlement monotonic pair — recorded as a gap, not implemented.
- Stratify by project/model/context; distinguish fixture measurements from live observations; do **not**
  re-open F01/F02 or change its metric.

---

## 7. Probe receipts and evidence limits

| Item | Result |
| --- | --- |
| `git rev-parse HEAD` | `f8321dddba61608ad3ed26865e765e40d30df4e5` |
| `git rev-parse HEAD^{tree}` | `3a38c16e3227e80d8a79dbc53bdf43f003ee1b1e` |
| `git status --porcelain=v1` | empty (clean) |
| `git stash list` | 1 entry, preserved |
| `git worktree list` | primary + 4 `prunable`, untouched |
| `git symbolic-ref --short HEAD` | `main` |
| `inspect_git` (bounded tool) | **refused** — `authority_unbound` |
| composed shell request | **refused by host policy** (twice) — complied with |
| `bun` invocation | **command not found** (exit 127) — runner unavailable in this shell |

**Probe that could NOT be run.** No structured-argv launch receipt was produced. The candidate
discriminator (a harmless structured invocation with hard-but-benign literal argv boundaries through a
real receiving/launch observer) was **not executed**: the incumbent runner (`bun`/`vitest`) is unavailable
in this shell, and no alternative execution was improvised — an absence may not be bypassed. Consequence:
every enforcement claim here is **SOURCE_CONSTRAINED_NOT_EXECUTED** or **UNKNOWN**, never
ENFORCED_OBSERVED. The incumbent test `roundc-toolcall-runtime.test.ts:308-319` is cited as an **existing
source assertion**, not a receipt re-observed in this session.

**Minimal next evidence (successor ACT):**
1. Run the incumbent witness (`roundc-toolcall-runtime.test.ts`) and record RED for the typed entry.
2. After the seam repair, a GREEN that admits the typed entry **and** a conserved-negative set (DENY
   preserved; ASK preserved; zero extra starts; fail-closed on missing backend / `prepare()` throw).
3. Paired parsing evidence that argv order / empty arg / space / quote / cardinality are conserved.
4. A comparable effectiveness panel (§6) before any claim of friction reduction.

---

## 8. W4 — candidate card (one bounded next ACT)

**1. Gap and objective.** *Source-established* (not reproduced as a runtime receipt): the production
`run_commands` tool neither advertises nor validates the `StructuredCommandInput` entry, so the typed
direct-argv route that already exists downstream is unreachable. **The successor's first action is a
required RED**, not implementation. Seam: `sdk/packages/core/src/extensions/tools/definitions.ts:1039-1059`
(schema registration) with `schemas.ts:161-218` and `helpers.ts:420-582`.

**2. Interfaces reused.** `StructuredCommandInputSchema` / `StructuredCommandEntrySchema` /
`RunCommandsInputSchema` / `RunCommandsInputUnionSchema`; `normalizeRunCommandsInput` +
`normalizeRunCommandsToolInput`; `evaluateCommandPolicy`; `buildCommandExecutionPlan`;
`CommandInvocation` / `CommandCapability` / `SandboxBackend.prepare()`; `CommandJobManager.start`.
**Smallest plausible changed production seam:** the registration/validation of the existing schema at
`createShellTool` (admit the existing structured entry; keep strict rejection of ambiguous shapes). No new
layer. **If the repair would require a new model-visible field or an expanded capability contract, stop and
ask the operator** — do not include it silently.

**3. Scope / premises.** A local, bounded, repeated operation at a host-owned already-enforceable route.
Effect scope: argv fidelity for a typed executable/args request; unchanged policy lattice, unchanged
`CommandHostAuthorization`, unchanged capability builder. Unknown: whether an admitted structured entry
actually reduces approval episodes (must be measured). Fallback on unsupported context/backend: the
existing fail-closed paths preserved. Operator approval and refusals preserved verbatim.

**4. Discriminating tests.** RED/GREEN/necessity in the incumbent runner; conserved safety negatives
(DENY, unknown, ASK, zero extra starts, fail-closed on missing backend and on a `prepare()` throw);
independent observed counters; a comparable effectiveness panel (§6). Any changed safety/formal contract
in that ACT would require applicable Dafny verify + audit + semantic mutants + executable correspondence
**in the implementation ACT** — no fresh formal proofs are demanded for this recon.

**5. Outcome / stop criterion.** STOP-if: the repair cannot admit the entry without widening a
model-visible field or the capability contract, OR the conserved negatives are not preserved. Otherwise
measure adoption and friction strictly; **no expansion to all project types**.

---

## 9. Explicit delta and unknowns

**Delta.** One artifact: this `RECON.md`. `PRODUCTION_DELTA=NONE`, `FORMAL_MODEL_DELTA=NONE`,
`CORPUS_DELTA=NONE`. No new tool, protocol, schema, policy, config, UI, telemetry, testbed, Dafny file or
corpus row. No protected state touched (stash, worktrees, frozen evidence untouched).

**Unknowns (honest).**
- No executed launch receipt for a structured argv invocation (runner unavailable) — **UNKNOWN**, not
  asserted.
- Whether an admitted typed route materially reduces pending approvals — **NOT_MEASURED**; this recon
  supplies only the measurement specification.
- CLI receiving path to an actual spawn — not independently traced.
- Child-process-tree containment on the Seatbelt background route — source-constrained, not measured.
- Whether `inspect_git`'s `authority_unbound` refusal is a session-only authority gap or a broader
  configuration condition — unknown, reported as observed.

**Recommendation: bounded prototype (one seam repair), preceded by a required RED.** The gap is a single
admission omission at an existing seam and the receiving enforcement path already exists. **Next action:**
an operator-authorized implementation ACT that first reproduces the RED, then makes the existing
structured entry admissible without adding a new field, layer or capability.
