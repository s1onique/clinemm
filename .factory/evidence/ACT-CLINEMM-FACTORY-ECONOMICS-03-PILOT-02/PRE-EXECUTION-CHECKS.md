# Pre-Execution Prerequisite Checks — PILOT-02

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02`
Item: `pilot02-prereq`
Recorded: **before** any paid inference. No arm has been executed.

Governing spec: `.factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02/EXPERIMENT-SPEC.md`

Every mechanism below is an **incumbent** mechanism — nothing here is new, repaired or
extended by this ACT. Each is cited to the code that implements it.

---

## 1. Containment of evaluated code

| Fact | Value | Source |
|---|---|---|
| Arm workspace root | `/tmp/fem03-pilot02/{arm-a,arm-b}` — **outside** the repository | spec §2.3 |
| Evaluated source | `git worktree add --detach <arm>/repo <pre-fix-commit>` | spec §2.2 |
| Pre-fix commit | `fbee2279e65a01a0f61bf8bacaa2fb3a668ae288` — the commit that **added** `evidence-continuity.ts`; its parent is the pre-fix seam | `git log --diff-filter=A -- sdk/packages/core/src/extensions/context/evidence-continuity.ts` |
| Historical solution removed | `evidence-continuity.ts` + `evidence-continuity.test.ts` deleted from the detached worktree before the arm runs | spec §2.2 |
| Successor evidence removed | `.factory/evidence/ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-*` and `.factory/acts/ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-*` are **not copied** into the arm workspace; the arm workspace holds only `repo/` + its own instruction surface | spec §2.3 |
| Production changes | impossible outside the arm workspace — the main repo is not the agent's cwd, and the arm's edits land in the detached worktree | spec §2.2 |

**Containment of evaluated code is ESTABLISHED** at the workspace level: the evaluated
code is the detached pre-fix worktree, and the historical solution and successor
evidence are absent from it and from the arm workspace.

Recorded limitation (spec §13.1): the successor commit remains *reachable* as a git
object from the arm worktree's object store. This is a **workspace-content** protection,
not a repository-history protection, and is not claimed as one. The agent is not given
the historical fix, and the successor evidence files are not present in the arm
workspace.

## 2. Credential isolation

| Fact | Value | Source |
|---|---|---|
| Isolation mechanism | per-arm `--config <arm>/cline-home` → `setClineDir()` **before** any provider settings manager is constructed | `apps/cli/src/main.ts:226-235` (`--config` re-applied inside the action as defense-in-depth) |
| DeepSeek provider entry | `providers.json` under the arm's own `cline-home/data/settings/`, containing exactly **one** provider (`deepseek`) | `/tmp/fem03-deepseek/arm-a/cline-home/data/settings/providers.json` (the existing DeepSeek configuration from the PILOT-01 DeepSeek pair) |
| DeepSeek credential | `secrets.json` key `deepSeekApiKey` under the arm's own `cline-home/data/`, mode `0600` | `/tmp/fem03-deepseek/arm-a/cline-home/data/secrets.json` |
| Incumbent credential not reachable | the incumbent `~/.cline` holds `openRouterApiKey`, `openAiApiKey`, `minimaxApiKey` — **not** copied into either arm | `~/.cline/data/secrets.json` key set |
| Provider env isolation | `CLINE_PROVIDER_SETTINGS_PATH` is redirected to the arm's own data dir under sandbox mode | `apps/cli/src/utils/helpers.ts:583-604` (`configureSandboxEnvironment`) |

**Credential isolation is ESTABLISHED**: each arm reads its provider settings and
secrets from its own isolated `--config` directory; no incumbent provider entry or
credential is present in either arm, and the arm's own `secrets.json` holds exactly one
key.

## 3. Command admission through the headless execution path

The ACT requires that the required **read**, **edit** and **test** commands are
admitted through the headless execution path. Verified against the incumbent tool
catalog:

| Required capability | Headless tool name | Admitted? | Source |
|---|---|---|---|
| Read | `read_files` | ✅ | `sdk/packages/core/src/extensions/tools/runtime.ts:51-55` (`headlessToolNames: ["read_files"]`) |
| Read (secondary) | `search_codebase` | ✅ | `runtime.ts:57-61` |
| Edit | `editor` | ✅ | `runtime.ts:69-73` (`headlessToolNames: ["editor"]`) |
| Test / shell | `run_commands` | ✅ | `runtime.ts:63-67` (`headlessToolNames: ["run_commands"]`) |
| Skills (on-demand knowledge) | `skills` | ✅ | `runtime.ts:81-85` |

**Presets.** The `act` preset — the incumbent preset for full development work —
enables `enableReadFiles`, `enableSearch`, `enableBash`, `enableWebFetch`,
`enableEditor`, `enableSkills`, `enableAskQuestion`
(`sdk/packages/core/src/extensions/tools/presets.ts`, `act` block). The `plan` preset
hard-blocks file-editing commands through the plan-mode command-guard hook, so
**`act` mode** is the admissible preset for this repair task (which requires edits and
test execution).

**Tool admission is identical in both arms.** The tool catalog is resolved by
`getCoreBuiltinToolCatalog` / `resolveCoreSelectedToolIds` /
`getCoreHeadlessToolNames` (`runtime.ts:252-327`) from the preset flags and the
selected-tool set. Neither the spec nor the arm construction touches any tool flag,
allowlist, or `unavailableClientTypes` entry — `tasks` is the only catalog entry
excluded for the `cli` client type (`runtime.ts:96-98`), and it is irrelevant to this
task. **No tool is enabled or disabled per arm.**

**Command approval.** `-y` (auto-approve preset) is used identically in both arms, as in
the prior DeepSeek pair; it changes no tool admission, only whether an approval prompt
is raised.

**Command admission is ESTABLISHED.**

## 4. Protected repository constraints preserved in both arms

| Constraint | How it is preserved | Status |
|---|---|---|
| Repository trust / trust tiers | Incumbent rule surface retained **verbatim** in Arm B (spec §4.1) — not deleted | preserved |
| Credential handling & redaction | `network.md` / `storage.md` / `general.md` constraint content retained verbatim in Arm B | preserved |
| Operator authority | `general.md` constraint paragraphs retained verbatim in Arm B | preserved |
| Sandbox containment | incumbent `CLINE_SANDBOX` mechanism active per arm via isolated `--config`/data dir; **no** sandbox change per arm | preserved |
| Execution ownership (TWL, HEP) | incumbent runtime features, unchanged; no flag toggled | preserved |
| Resource containment | `--thinking none`, `-t 180`, `timeout 600` outer — identical in both arms | preserved |
| Required verification | `FACTORY-LEAN.md` itself mandates "Establish RED before repairing" and "Execute the acceptance checks" — the treatment **adds** the verification obligation rather than relaxing it | preserved |
| AER / TWL / HEP / resource policy | **not modified** by this ACT | preserved |

**Protected constraints are ESTABLISHED as preserved in both arms.**

## 5. Identical model, reasoning settings, runtime features and resource envelope

| Fact | Arm A | Arm B | Source of the pin |
|---|---|---|---|
| Provider | `deepseek` | `deepseek` | per-arm `providers.json` |
| Model | `deepseek-flash` | `deepseek-flash` | `sdk/packages/llms/src/providers/providers.generated.ts:707-718`; verified per arm from that arm's own capture + `run_result.model` |
| Credential | `deepSeekApiKey` | `deepSeekApiKey` | per-arm `secrets.json` |
| Reasoning | `{enabled:false, effort:"none"}` + `--thinking none` | identical | per-arm `providers.json` + launch flag |
| Approval preset | `-y` | `-y` | launch flag |
| Task timeout | `-t 180` | `-t 180` | launch flag |
| Outer wall-clock ceiling | `timeout 600` | `timeout 600` | launch wrapper |
| Runtime features (TWL, HEP, sandbox, stop authority, approval lifecycle, checkpointing) | incumbent | incumbent | spec §7 — no flag toggled |
| Tool set | incumbent `act` preset | incumbent `act` preset | §3 above |

**Envelope parity is ESTABLISHED.** The pin is re-verified per arm from that arm's own
provider-request capture and `run_result`; a mismatch voids the pair (spec §6).

## 6. Treatment delivery — verification method established

The delivery check is defined and executable before the pair:

- Capture mechanism: `CLINE_CAPTURE_PROVIDER_REQUEST=full` with a per-arm
  `CLINE_CAPTURE_DIR`, producing persisted
  `provider-request-captures/*.provider-request.json` for the arm's session — the
  incumbent mechanism already used by the PILOT-01 DeepSeek and MiniMax pairs
  (`/tmp/fem03-deepseek/run-pair.sh`).

- **Arm A** delivery is established iff the capture contains incumbent-only content
  (`sdk-transport-integration` or `Debug Harness`) and contains **no** `FACTORY LEAN`
  marker.
- **Arm B** delivery is established iff the capture contains `FACTORY LEAN` and
  `smallest safe, executable path`, plus the protected-constraint markers, and
  contains **no** incumbent-only marker.

- Instruction-surface resolution is also checked per arm through the incumbent
  resolver (`cline … config --json`), per the prior pilot's A4 amendment, so the
  **resolved** surface and the **delivered** surface must agree.

**The verification method is ESTABLISHED.** Delivery itself can only be *observed* after
the arms run; a failed assertion yields disposition `TREATMENT_UNESTABLISHED` and no
comparative claim (spec §5).

## 7. Reused incumbent infrastructure

| Infrastructure | Path | Status |
|---|---|---|
| Headless CLI path | `apps/cli/src/index.ts` (invoked as `bun --conditions=development apps/cli/src/index.ts`) | reused unchanged |
| Capture mechanism | `CLINE_CAPTURE_PROVIDER_REQUEST=full` / `CLINE_CAPTURE_DIR` | reused unchanged |
| Accounting / analyzer | `factory/scripts/economics/factory-economics.ts` (`--cline-data`, `--sessions`, `--out`) | reused unchanged |
| Independent acceptance infrastructure | production-seam conservation suite `sdk/packages/core/src/extensions/context/evidence-continuity.test.ts` (18 tests, real production boundary) | reused unchanged |
| Oracle | new file `oracle/accept.ts` under this ACT's evidence dir — runs **outside** both arm workspaces, reads no transcript/ledger/self-report, receives no provider credentials | added by this ACT (permitted: an evidence artifact, not a framework) |

## 8. Outstanding gate

**The operator authorization for paid experimental inference (spec §11) is NOT yet
obtained.** Until it is, the disposition is `BLOCKED_EXECUTION_AUTHORIZATION` and no
arm may run. Every prerequisite above is established *in advance of* that gate, so the
pair can be executed verbatim once authorization arrives.

## 9. Disposition of this item

Prerequisites **ESTABLISHED** (containment, credential isolation, command admission,
protected-constraint preservation, envelope parity, treatment-delivery method, reused
infrastructure). The single remaining precondition for execution is the **operator
authorization**, which is an authorization, not a technical prerequisite — it is
recorded as the next item's entry condition.
