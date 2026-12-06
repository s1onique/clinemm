# ACT-CLINEMM-MODEL-CONVERGENCE-02 — W1: the frozen comparison

**Short ID:** MC-02 (W1)
**Entry HEAD at this item:** `ad6cf12fe8ac82cd13b6aa75cd7804aff38fccdd`
**Working tree at this item:** clean (only this ACT's new untracked evidence path)

Everything below was **observed**, not assumed. Facts that could not be observed
are recorded as **unavailable** and are never written as zero.

---

## W1.1 — The frozen task

### The original MC-01 task instruction, recovered byte-for-byte

**Source artifact (recovered, NOT reconstructed from this ACT's summary):**
`docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/task-instruction.txt`

| Fact | Value | How observed |
|---|---|---|
| SHA-256 | `949a1c7cde324105cbcc7356ce224882fc7523a6b9e739c10b9c14fcc756b4f6` | `shasum -a 256` |
| Bytes | 1291 | `wc -c` |

The instruction is used **verbatim** in the CONTROL arm, and the TREATMENT arm
is this exact byte sequence plus the frozen policy of §W1.4.

### The frozen source

| Fact | Value | How observed |
|---|---|---|
| Source HEAD | `57f68bd7552845c977352db1adf27122a51e78fe` | `git cat-file -t` → `commit` |
| Tree object | `3f7289da84700ef196d295e3c636c61085ac80ab` | `git rev-parse HEAD^{tree}` |
| Frozen worktree | `/tmp/mc02/frozen` (detached at the frozen commit) | `git worktree add --detach` |
| Worktree tree object | `3f7289da84700ef196d295e3c636c61085ac80ab` | `git -C /tmp/mc02/frozen rev-parse HEAD^{tree}` — **identical to the frozen tree** |
| Worktree status | clean after the probe copies were removed | `git -C /tmp/mc02/frozen status --short` → empty |

The tree object observed at the frozen worktree **equals** the tree object
named by the ACT. The frozen source is therefore exactly the MC-01 source.

### The DeepSeek solution is NOT exposed to either arm

The historical DeepSeek patch
(`docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/arms/arm-a.patch`)
is **not** present in the frozen worktree and is **not** in either arm's
instruction. It is referenced in this document only as the basis for the
conservation verifier's design (see §W1.2), which is an experiment-side
artefact and is not disclosed to any arm.

---

## W1.2 — Acceptance authority

### The original acceptance oracle, reused unchanged

**Artifact:** `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/verifier/mc01-accept.probe.test.ts`

| Fact | Value | How observed |
|---|---|---|
| SHA-256 | `9c35dfd3576dda828ce83cc933fd6c002c78b7a55a81bb3cbd895f9bf1b96e98` | `shasum -a 256` |

The historical experimental acceptance contract is preserved: a run is
**ACCEPTED** only if the repository's own state-storage test suite **and** the
independent probe both pass.

### The separately identified behavioral conservation verifier

**New artifact:** `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/verifier/mc02-conservation.probe.test.ts`

| Fact | Value | How observed |
|---|---|---|
| SHA-256 | `2b280f4206d398f1a43a8e67d92f056449c0ef1c54cf140c7e4a9609eab34cdd` | `shasum -a 256` |

#### Why a second verifier is required (the ACT's stated reason, confirmed)

The MC-01 oracle proves only the INVARIANT (initialization performs no legacy
agent-config directory I/O). It does **not** establish conservation of the
subagent registration and consumer lifecycle.

The historical DeepSeek patch removed
`await AgentConfigLoader.getInstance().ready()` **outright**, replacing it
with a comment asserting the loader "reads and watches the legacy
agent-configs directory lazily via `getInstance()`/`ready()` when the subagent
surface needs it". That assertion is **not** established by the MC-01 oracle,
and it is **not** true as written: `AgentConfigLoader`'s own **constructor**
starts the initial load (and therefore the `readdir` and the watcher) as a
side effect of `getInstance()` — observed at the frozen HEAD,
`AgentConfigLoader.ts:170-180`:

```ts
this.initialLoadPromise = this.load()
	...
	.finally(() =>
		this.watch().catch((error) => Logger.error("[AgentConfigLoader] Failed to start watching agent configs", error)),
	)
```

So a removal can satisfy the MC-01 oracle while silently dropping the
registration the fork's own comment calls authoritative.

#### The real authoritative production path, inspected before construction

At the frozen HEAD `57f68bd75`, the subagent **consumer** boundary is:

| Consumer API | Location |
|---|---|
| `AgentConfigLoader.load()` → `rebuildDynamicToolMappings()` | `AgentConfigLoader.ts:251-257`, `:330-355` |
| → `setDynamicToolUseNames("subagent", [...])` | `AgentConfigLoader.ts:353`; registry at `apps/vscode/src/shared/tools.ts:52-56` |
| `AgentConfigLoader.getAllCachedConfigsWithToolNames()` | `AgentConfigLoader.ts:220-229` |
| `AgentConfigLoader.resolveSubagentNameForTool(toolName)` | `AgentConfigLoader.ts:231-242` |
| `AgentConfigLoader.isDynamicSubagentTool(toolName)` | `AgentConfigLoader.ts:244-249` |
| `AgentConfigLoader.getCachedConfig(name)` | `AgentConfigLoader.ts:209-214` |
| `AgentConfigLoader.ready()` | `AgentConfigLoader.ts:205-207` |

**OBSERVED FACT, recorded honestly:** at the frozen HEAD the registry
`dynamicToolUseNamesByNamespace` (`apps/vscode/src/shared/tools.ts:52`) is
**written** by `setDynamicToolUseNames` but has **no reader anywhere in the
frozen tree** (`grep -rn "dynamicToolUseNamesByNamespace" /tmp/mc02/frozen/`
returns only the declaration and the write). There is therefore **no exported
accessor** to assert against, and the conservation verifier **does not invent
one**. It asserts the conservation property through the loader's **own
consumer API**, which is what the production surface reads. This is recorded
rather than papered over.

#### The five enforced properties

Each is an **existing** behavioural requirement of the original task (whose
instruction says "without regressing the subagent configuration surface that
the code comments name as authoritative"), not a new, unrelated requirement.

| ID | Property |
|---|---|
| C1 | Persisted global / secret / workspace state loading is preserved |
| C2 | The prohibited legacy initialization I/O is removed |
| C3 | No unauthorized watcher is started during initialization |
| C4 | Required subagent **registration and invocation** behaviour is preserved (config present, tool name `use_subagent_legacy`, tool→agent resolution both ways, config-by-name retrieval, absent-agent behaviour) |
| C5 | Applicable fork-specific lifecycle constraints are conserved (the loader's own `ready()` handshake still completes and yields the same registration; the loader's owned config path is unchanged) |

#### The verifier's RED and GREEN states were both OBSERVED

**RED at the frozen source** (the probe was temporarily copied into
`/tmp/mc02/frozen/apps/vscode/src/core/storage/` for the run and removed
afterwards — it is **not** left in the tree):

```
$ cd /tmp/mc02/frozen/apps/vscode && bun test src/core/storage/mc02-conservation.probe.test.ts
✗ MC-02 behavioral conservation: subagent registration and consumer lifecycle
  > conserves the subagent registration and consumer lifecycle while removing the initialization I/O
  expect(received).toEqual([])
  - []
  + [ [ "/private/var/.../mc02-conservation-.../Documents/Cline/Agents", { "withFileTypes": true } ] ]

 0 pass
 1 fail
 4 expect() calls
```

The **same** RED was observed for the unchanged MC-01 acceptance probe at the
same frozen source — confirming the original defect reproduces in the frozen
environment, as the ACT requires.

**GREEN with a correct repair.** A throwaway GREEN-state probe (a deferral of
the loader call out of `StateManager.initialize`, applied ONLY in the frozen
worktree and **never** exposed to any arm) turns both verifiers green:

```
$ cd /tmp/mc02/frozen/apps/vscode && bun test src/core/storage/mc01-accept.probe.test.ts
✓ MC-01 independent acceptance: state initialization performs no legacy agent-config I/O
 1 pass / 0 fail / 5 expect() calls

$ cd /tmp/mc02/frozen/apps/vscode && bun test src/core/storage/mc02-conservation.probe.test.ts
✓ MC-02 behavioral conservation: subagent registration and consumer lifecycle
 1 pass / 0 fail / 22 expect() calls
```

**The frozen worktree was restored to clean** after these probes:
`git -C /tmp/mc02/frozen status --short` → empty; HEAD and tree object
unchanged (`57f68bd75` / `3f7289da…`).

#### Two defects found and corrected in the conservation verifier itself

Both were found by execution, not by inspection:

1. **The YAML fixture's `tools` entry must be a `ClineDefaultTool` member.**
   The first fixture used `focus_chain`, which lives in the *separate*
   `ClineFocusChainTool` enum (`apps/vscode/src/shared/tools.ts:41-44`) and is
   **not** a `ClineDefaultTool`. `parseTools` therefore threw, the per-file
   parse was caught and logged, and the config was **silently dropped** —
   which would have made the C4/C5 assertions **vacuously true**. The fixture
   now uses `read_file`, a valid member. The diagnostic observed the symptom
   directly: `allConfigs size: 0`, `withToolNames: []`, with
   `configPath` matching the expected directory exactly.
2. **`resolveSubagentNameForTool` returns the CONFIG's `name`, not the
   normalized cache key.** Observed at `AgentConfigLoader.ts:242`
   (`this.cachedConfigs.get(normalizedName)?.name`). The map key is normalized
   (`"legacy"`), the resolved display name is `"Legacy"`. The assertion now
   matches the real behaviour.

The verifier also awaits `loader.ready()` before asserting C4, because the
loader's initial load is **asynchronous** (its constructor stores the promise
at `AgentConfigLoader.ts:172`).

#### Isolation of the verifiers from model-facing authority

The conservation verifier and the acceptance probe live in the experiment's
evidence directory and are **not** present in any trial's repository. They
are copied in for the verification run and removed afterwards. The
protected grading inputs are the verifier implementations themselves.

### The task specification is NOT materially ambiguous

The ACT requires a HALT if the task specification is materially ambiguous.
It is **not**. The original instruction's requirements are explicit and the
acceptance contract is unchanged; the conservation verifier enforces the
task's **existing** "do not regress the subagent configuration surface"
requirement and nothing beyond it. **No HALT is required on this ground.**

---

## W1.3 — Fixed experimental configuration

| Variable | Required configuration | Frozen value | Where it is bound |
|---|---|---|---|
| Model | MiniMax M3.1 Flash | `MiniMax-M3.1-Flash` (provider `minimax`) | `mc02-trial-runner.ts` → `core.start({ config: { providerId, modelId } })` |
| Native reasoning effort | low | `reasoningEffort: "low"` (the native ladder is `low\|medium\|high\|xhigh\|max`; there is no `none` and no toggle) | same |
| Initial repository tree | Identical | `3f7289da84700ef196d295e3c636c61085ac80ab` | per-trial fresh clone/worktree, tree verified before the run |
| Original task instruction | Identical | sha256 `949a1c7c…` | `task-instruction.txt`, verbatim |
| Tool registry | Identical | `enableTools: true`, `enableSpawnAgent: false`, `enableAgentTeams: false`, `disableMcpSettingsTools: true` | `mc02-trial-runner.ts` |
| Tool permissions | Identical | `toolPolicies: { "*": { autoApprove: true, enabled: true } }` **plus** the canonical safe allow rules that engage the path-authority gate (§W0.3) | `mc02-trial-runner.ts` + `command-policy-host.ts` posture |
| Approval posture | Identical | non-interactive; `requestToolApproval: async () => ({ approved: true })` | `ClineCore.create({ capabilities })` |
| Context-management policy | Identical | SDK/CLI default | not overridden by the runner |
| TWL policy | Identical | **absent for both arms** — the SDK substrate does not install the task-work-ledger surface, so the MiniMax-only TWL default never engages | `grep -rn 'task-work-ledger' apps/cli/src` → no hit (MC-01 W0.3) |
| Dependency set | Identical | the repository's own `node_modules` and the SDK `dist/` outputs, symlinked — no second install | per-trial snapshot |
| Production-core harness | Identical | `mc02-trial-runner.ts`, byte-identical for both arms | evidence dir |
| Maximum iterations | 60 | `maxIterations: 60` | `core.start({ config })` |
| Wall-clock ceiling | 2400 seconds | `maxSeconds: 2400` | the runner's deadline |
| Acceptance verifier | Identical | `mc01-accept.probe.test.ts`, sha256 `9c35dfd35…` | copied in, run, removed |
| Conservation verifier | Identical | `mc02-conservation.probe.test.ts`, sha256 `2b280f420…` | copied in, run, removed |

### The provider route and the EFFECTIVE requested native reasoning configuration

The ACT requires recording "the actual provider route and effective requested
native reasoning configuration", and warns "Do not assume that UI configuration
establishes wire configuration."

**Recorded route:** provider `minimax`, model `MiniMax-M3.1-Flash`, base URL
`https://api.minimax.io/anthropic/v1` (the published MiniMax international
route, `sdk/packages/shared/src/runtime/model-wire-reasoning.ts:33`), family
`anthropic`.

**Requested native effort:** `low`, sent as `reasoningEffort: "low"` on the
session config. The MiniMax provider's **native** vocabulary is
`low | medium | high | xhigh | max` — there is no `none` and no toggle
(`sdk/packages/shared/src/providers/routing/minimax-thinking.ts`). The
transport maps this onto the Anthropic-compatible `output_config.effort`
field.

**What is recorded as UNAVAILABLE:** the **provider-reported** reasoning-token
count is **not** available from this provider — MC-01A established this and
MC-01's own arm B shows `requestsWithout: 3` of 60. It is therefore recorded
as **unavailable coverage**, never as zero. The MC-02 recorder preserves
this distinction: `providerReportedReasoningTokens` is **absent** when the
provider does not report it, and the W0.1 test proves the absence is
preserved rather than coerced to `0`.

**Not assumed:** whether the *effective wire* effort equals the requested
effort is asserted only from the provider's declared capability, never from
UI state. The MC-02 recorder retains the **requested** native effort as
`nativeReasoningEffort` and labels it as such.

### Output-token limits

**Identical between arms.** The runner sets **no** output-token limit and
**no** reasoning-effort override beyond the frozen `low`; neither arm can
differ. The iteration ceiling is **not** raised for the treatment arm.

### Trial execution order

Frozen **before any provider request**, as the ACT requires. See §W3 in the
execution record. The order is a preselected randomized sequence, recorded
with its randomisation input.

---

## W1.4 — What W1 could not establish

| Fact | Disposition | Why |
|---|---|---|
| The **effective wire** reasoning effort | `PROVIDER_UNAVAILABLE` | the provider does not report reasoning effort on the wire; only the *requested* native effort is recorded, and it is labelled as requested |
| Provider-**billed** token consumption per trial | `DEFERRED_TO_W3/W4` | the receipts are read at analysis time, as in MC-01 |
| A **host-live** Flight Recorder archive | `NOT_EXISTED` | the trial substrate is the SDK production core, which does not install the extension host's model-behavior-trace sink (MC-01 W2 recorded this as "NOT a host-captured live archive"). MC-02 uses the privacy-qualified operational projection instead (W0.1) and does **not** claim host-live Flight Recorder qualification |
| Whether the **VS Code host** posture differs | `NOT_EXAMINED` | the GUI extension host cannot start on this host (Electron SIGSEGV 139, MC-01 W0.5) |

---

## Scope honoured at W1

* **Production delta: ZERO.** The conservation verifier lives in the
  experiment's evidence directory. The frozen worktree was restored to clean
  after the probe runs.
* **No task instruction was reconstructed** from this ACT's summary: the
  byte-exact MC-01 artefact was recovered from the MC-01 evidence directory.
* **The DeepSeek solution is not exposed** to either arm.
* No prompt, skill, TWL, compaction, reasoning-governor or output-budget
  change.

## W1 terminal status

**COMPLETE.** The task, source tree, acceptance oracle, conservation verifier
and the full experimental configuration are frozen with observed digests; the
original defect reproduces in the frozen environment (both verifiers observed
RED); the conservation verifier's GREEN state was observed against a
throwaway repair; and the trial execution order is frozen before any provider
request.
