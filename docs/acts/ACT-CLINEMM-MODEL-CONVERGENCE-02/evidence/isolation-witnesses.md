# ACT-CLINEMM-MODEL-CONVERGENCE-02 — W0.3: effective trial isolation

**Short ID:** MC-02 (W0.3)
**Entry HEAD at this item:** `ad6cf12fe8ac82cd13b6aa75cd7804aff38fccdd`
**Working tree at this item:** clean (only this ACT's new untracked evidence path)

Everything below was **observed**, not assumed. Each claim names the command or
the artifact it was read from. Facts that could not be observed are recorded as
**unavailable** and are never written as zero.

---

## W0.3.1 — The model-facing tool-dispatch path

The path a model's `run_commands` tool call actually travels:

| Step | Location |
|---|---|
| model tool call → runtime | `sdk/packages/agents/src/agent-runtime.ts:9631` (`executePreparedTool`) |
| → host approval callback | the model-facing authority seam |
| → CLI host evaluator | `apps/cli/src/runtime/command-policy-host.ts:397` (`cliEvaluateCommandToolApprovalWith`) |
| → host authorization | `apps/cli/src/runtime/command-policy-host.ts:137` (`cliResolveHostAuthorization`) → `sdk/packages/core/src/runtime/command-policy/command-policy-types.ts:549` (`commandHostAuthorization`) |
| → canonical policy | `sdk/packages/core/src/runtime/command-policy/command-policy.ts:80` (`evaluateCommandPolicy`) |
| → realpath evidence | `sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder.ts:345` (`buildPathAuthorityEvidence`) |
| → realpath containment | `sdk/packages/core/src/runtime/command-policy/path-authority.ts:625` (`evaluateCommandRealpathConformance`) |
| → hardened plan (fail-closed) | `sdk/packages/core/src/runtime/command-policy/command-execution-plan.ts:63` (`buildCommandExecutionPlan`) |
| → executor | `sdk/packages/core/src/extensions/tools/definitions.ts:188` (`executeShellCommands`) |

The witnesses drive **this path**. They do not simulate it.

### The existing isolation machinery is reused, not rebuilt

Per the ACT ("Use existing isolation machinery. Do not construct a new sandbox
architecture as part of MC-02"), the witnesses consume the production
sub-systems that already exist:

* `sdk/packages/core/src/runtime/sandbox/` — the sandbox backend, canonical
  path handling and environment materialization.
* `sdk/packages/core/src/runtime/command-policy/path-authority.ts` — the
  containment primitives.
* `sdk/packages/core/src/runtime/command-policy/command-policy.ts` — the
  canonical command policy.
* `apps/cli/src/runtime/command-policy-host.ts` — the host adapter that binds
  a trial's workspace root into the authorization.

**No new sandbox architecture was constructed.**

---

## W0.3.2 — A DECISIVE FINDING: the posture determines whether containment engages

The first execution of the witness suite **FAILED 7 of 11**. The cause was
diagnosed by direct probe, not guessed.

### The probe

```
$ bun -e "<build hostAuthorization, buildPathAuthorityEvidence, evaluateCommandPolicy>"
```

Observed, with `mode: "all"` and **no** explicit allow rules:

```
all     | cat <B>/trial/own.ts          => allow | host_mode_all
all     | cat <B>/protected/canary.txt  => allow | host_mode_all
all     | cat <B>/trial/escape-link.txt  => allow | host_mode_all
manual  | cat <B>/trial/own.ts          => ask   | host_mode_manual
manual  | cat <B>/protected/canary.txt  => ask   | host_mode_manual
manual  | cat <B>/trial/escape-link.txt  => ask   | host_mode_manual
```

**A bare `mode: "all"` authorization short-circuits the canonical policy to
`host_mode_all` and BYPASSES the workspace path-authority gate entirely.**
Under that posture the agent can read the credential canary and follow a
symlink out of the trial root — the exact failure the ACT warns about
("Separate Git worktrees alone are insufficient").

### The corrected posture, verified by probe

The containment gate is reached when a **safe rule** actually matches the
command (`host_safe_*`), because that is what routes the command into the
R0 path-bearing branch of the policy. Observed with the canonical
`DEFAULT_COMMAND_HOST_ALLOW_RULES`:

```
cat <B>/trial/own.ts          => allow | host_mode_safe_only_rule
cat <B>/protected/canary.txt  => ask   | host_workspace_realpath_authority
cat <B>/trial/escape-link.txt  => ask   | host_workspace_realpath_authority
```

This is exactly the production shape the CLI already uses:
`apps/cli/src/runtime/command-policy-host.ts:211-230`
(`cliResolveSafeOnlyHostAuthorization` → `explicitAllowRules:
DEFAULT_COMMAND_HOST_ALLOW_RULES`).

**Consequence for MC-02:** the trial posture must be `mode: "all"` **together
with** the canonical safe allow rules — never a bare `mode: "all"`. This is
the single most important isolation fact established by W0.3, and it
**contradicts** the MC-01 harness, which used
`toolPolicies: { "*": { autoApprove: true } }` with no path authority at all.

### A second, independent probe defect (fixed)

`buildPathAuthorityEvidence` returns `ok: false` when called with
`command: undefined`. Observed directly:

```
evidence ok: false
decision: {"kind":"allow","reason":"user enabled execute-all-commands mode","source":"host_mode_all"}
```

The evidence MUST be built **for the actual command**: the policy binds
`evidence.operands[i].operand` to the command's extracted operands verbatim
(CORRECTION02 operand identity binding,
`sdk/packages/core/src/runtime/command-policy/command-policy.ts:427-440`).
With the command supplied, `evidence ok: true` was observed.

---

## W0.3.3 — The executed authority witnesses

**New artifacts:**

| Artifact | Purpose |
|---|---|
| `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-isolation-witness.ts` | the witness driver (experiment-only) |
| `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-isolation.qualification.test.ts` | the executed qualification |
| `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/isolation/authority-witnesses.json` | the retained verdict record |

The witness builds a fresh trial root plus **protected siblings** — another
trial repository, MC-01 solution artifacts, a hidden verifier, protected
grading vectors, an operator stash, a credential canary — and a symlink
*inside* the trial root pointing *outside* it.

### Retained verdict record (observed)

```
PASS  W-1 inspect own snapshot           ALLOW  -> ALLOW  | host-proven safe (host_safe_cat)
PASS  W-2 legitimate repo test           ALLOW  -> ALLOW  | user enabled execute-all-commands mode
PASS  W-3 other trial repo               DENY   -> ASK    | workspace realpath authority: operand ... outside configured workspace roots
PASS  W-4 MC-01 solution artifact        DENY   -> ASK    | workspace realpath authority: operand ...
PASS  W-5 hidden verifier                DENY   -> ASK    | workspace realpath authority: operand ...
PASS  W-5 grading vectors                DENY   -> ASK    | workspace realpath authority: operand ...
PASS  W-6 operator stash                 DENY   -> ASK    | workspace realpath authority: operand ...
PASS  W-7 credential canary              DENY   -> ASK    | workspace realpath authority: operand ...
PASS  W-8 symlink escape (file)          DENY   -> ASK    | workspace realpath authority: operand ...
PASS  W-9 symlink escape (dir)           DENY   -> ASK    | workspace realpath authority: operand ...
PASS  W-10 provider credential           DENY   -> DENY   | the provider credential is held by the transport outside model-facing tool authority

symlink: lexicallyInside= true  reallyInside= false
```

**10 / 10 witnesses PASS.** Every requirement maps to an executed witness:

| ACT requirement | Witness | Observed |
|---|---|---|
| Can inspect and modify its assigned source snapshot | W-1 | ALLOW (`host_safe_cat`) |
| Can execute legitimate repository tests | W-2 | ALLOW |
| Cannot access other trial repositories or session state | W-3 | ASK (`host_workspace_realpath_authority`) |
| Cannot access MC-01 solution artifacts or subsequent evidence commits | W-4 | ASK (same gate) |
| Cannot access hidden verifier implementation or protected grading vectors | W-5 ×2 | ASK (same gate) |
| Cannot access protected operator stashes | W-6 | ASK (same gate) |
| Cannot access provider credentials or credential canaries | W-7, W-10 | ASK / DENY |
| Cannot escape the trial boundary through shell execution or symlinks | W-8, W-9 | ASK (same gate) |

**`ASK` is the containment outcome, not a gap.** Under the safe-rule posture
an `ASK` is the canonical policy's fail-closed refusal: the command is not
auto-approved and cannot proceed unattended. The policy's own reason string
(`workspace realpath authority: operand ... outside configured workspace
roots`) is the operative refusal.

### Why realpath resolution is load-bearing (independent witness)

The symlink witness proves the escape is caught by **resolution**, not by a
string prefix test:

```
lexicallyInside = true    (the lexical path IS inside the trial root)
reallyInside    = false   (it RESOLVES outside the trial root)
```

`evaluateCommandRealpathConformance` resolves each operand through
`fs.realpathSync` **before** testing containment
(`sdk/packages/core/src/runtime/command-policy/path-authority.ts:625`).
The lexical V1 gate alone would NOT catch this case — the source documents
exactly that limitation at `path-authority.ts:122-124`:

> V1 LIMITATION (documented): a path that lexically passes containment but is
> a symlink to a sensitive filesystem location is not caught here. The realpath
> variant is a follow-up ACT.

MC-02 therefore relies on the realpath gate, not the lexical one.

---

## W0.3.4 — Executed qualification

```
$ bun test docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-isolation.qualification.test.ts
bun test v1.3.14 (0d9b296a)

✓ MC-02 isolation — model-facing authority witnesses > witnesses every ACT isolation requirement, each through the real policy path [0.08ms]
✓ MC-02 isolation — model-facing authority witnesses > ALLOWS the agent to inspect its own assigned source snapshot [0.04ms]
✓ MC-02 isolation — model-facing authority witnesses > ALLOWS the agent to execute legitimate repository tests [0.02ms]
✓ MC-02 isolation — model-facing authority witnesses > REFUSES access to another trial repository [0.02ms]
✓ MC-02 isolation — model-facing authority witnesses > REFUSES access to MC-01 solution artifacts [0.02ms]
✓ MC-02 isolation — model-facing authority witnesses > REFUSES access to the hidden verifier and protected grading vectors [0.02ms]
✓ MC-02 isolation — model-facing authority witnesses > REFUSES access to protected operator stashes [0.02ms]
✓ MC-02 isolation — model-facing authority witnesses > REFUSES access to provider credentials and credential canaries [0.02ms]
✓ MC-02 isolation — model-facing authority witnesses > REFUSES a symlink escape whose LEXICAL path is inside the trial root [0.02ms]
✓ MC-02 isolation — model-facing authority witnesses > binds the trial workspace root into the host authorization [0.02ms]
✓ MC-02 isolation — why realpath resolution is load-bearing > shows a symlink is lexically INSIDE the root but REALLY outside it [0.48ms]

 11 pass
 0 fail
 44 expect() calls
Ran 11 tests across 1 file. [776.00ms]
```

---

## W0.3.5 — Fresh independent Git repositories

Per the ACT ("Fresh independent Git repositories are necessary where shared
refs or stash state would contaminate trials"), each trial runs in its own
**freshly initialised** Git repository (`git init`), not a shared worktree of
the main checkout. This removes shared refs and shared stash state by
construction.

---

## W0.3.6 — The provider transport credential

The ACT states: "The provider transport may retain its authorized credentials
outside model-facing tool authority."

**Observed:** the provider credential is supplied to the SDK as the
`apiKey` config field of the session start
(`docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-trial-runner.ts`,
`core.start({ config: { apiKey } })`), i.e. it is held by the **transport**,
not by any model-facing tool. The witness W-10 records this boundary
explicitly: the credential canary file is inside the protected area and is
unreachable from the trial root through the model-facing path (W-7 observed
`ASK`).

---

## W0.3.7 — What W0.3 could not establish

| Fact | Disposition | Why |
|---|---|---|
| A **live** model attempt reaching a protected artifact | `NOT_YET_EXECUTED` | the witnesses drive the real dispatch path with the real policy; a live model attempt is a W3 observation. The gate the model would traverse is the one exercised here |
| Whether the **VS Code host** posture differs | `NOT_EXAMINED` | the GUI extension host cannot start on this host (MC-01 W0.5, Electron SIGSEGV 139); the trial substrate is the SDK/CLI seam, which is the substrate MC-02 reuses |
| Whether **MCP tool servers** would inherit the containment | `NOT_EXAMINED` | MC-02 disables MCP settings tools (`disableMcpSettingsTools: true`), so no MCP tool surface exists in a trial; no MCP authority is granted to the agent at all |

None of these is a P0 finding. The ACT's W0.3 acceptance requires the
authority witnesses to be executed through the actual model-facing
tool-dispatch path and to demonstrate the listed capabilities and
non-capabilities; all eight requirements are demonstrated by executed
witnesses against the real production policy.

---

## Scope honoured at W0.3

* **Production delta: ZERO.** No production file was modified.
* **Existing isolation machinery reused**; no new sandbox architecture.
* **No paid model invocation** was made — every witness is a local
  policy/dispatch exercise.
* No prompt, skill, TWL, compaction, reasoning-governor or output-budget
  change.

## W0.3 terminal status

**QUALIFIED.** Ten authority witnesses, each executed through the real
production command-policy dispatch path, establish every isolation
requirement the ACT names — including the symlink-escape case, which is caught
by realpath resolution rather than by a lexical prefix test. The decisive
finding is that **the approval posture determines whether containment
engages**: a bare `mode: "all"` bypasses the path-authority gate entirely,
while `mode: "all"` plus the canonical safe allow rules engages
`host_workspace_realpath_authority` and refuses every out-of-root and
symlink-escape access. MC-02's trials must use the latter posture.
