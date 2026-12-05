# ACT-CLINEMM-MODEL-CONVERGENCE-01 — W0: the frozen experiment

**Short ID:** MC-01 (W0)
**Frozen at:** source HEAD `57f68bd7552845c977352db1adf27122a51e78fe`
**Tree object:** `3f7289da84700ef196d295e3c636c61085ac80ab`
**Predecessor:** MC-01A — `CONVERGENCE_EVIDENCE_SOURCE_QUALIFIED_LIVE_PENDING`

Everything below was **observed**, not assumed. Each claim names the command or
the artifact it was read from. Facts that could not be observed are recorded as
**unavailable** and are never written as zero.

---

## W0.1 — Source HEAD and correction ancestry

| Fact | Value | How observed |
| --- | --- | --- |
| Repository HEAD | `57f68bd7552845c977352db1adf27122a51e78fe` (`MC-01A: converge the qualification onto the final delivery head`) | `git rev-parse HEAD` |
| Tree object | `3f7289da84700ef196d295e3c636c61085ac80ab` | `git rev-parse HEAD^{tree}` |
| Working tree at freeze | clean (only this ACT's new `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/` path is untracked) | `git status --short` |

### The correction's ancestry is a **rename**, not a straight lineage

MC-01A's W3/W4 contract binds `correctionCommit = 13c2e52318b507a287f222966d8dea3a22d55d59`.
That commit is **NOT an ancestor of HEAD**:

```
git merge-base --is-ancestor 13c2e5231 HEAD   → exit 1 (NOT an ancestor)
git branch --contains 13c2e5231              → recovery/mc01a-pre-integration-c4b2d0e9e
```

The same correction subject **is** an ancestor of HEAD under a different hash,
`e88b774cb6b5604e3595173de2fed58f8b6e141a` (`MC-01A: close the invocation-identity
export boundary and correct the evidence classification`), which is the
replay of `13c2e5231` onto the integration lineage:

```
git merge-base --is-ancestor e88b774cb HEAD   → exit 0 (ancestor)
```

Content equivalence of the corrected boundary at the two commits:

| File | `13c2e5231` blob sha256 | `HEAD` blob sha256 | Verdict |
| --- | --- | --- | --- |
| `apps/vscode/src/sdk/incident-evidence-mbt-facts.ts` (the whole record projection) | `772450ec7c2ba13ebf0809410a51025ffa7e1433c4b69307da20e8e85981c5d4` | `772450ec7c2ba13ebf0809410a51025ffa7e1433c4b69307da20e8e85981c5d4` | **byte-identical** |
| `apps/vscode/src/sdk/incident-evidence-inventory.ts` (the collector) | `620d5b9f…` | `ceedf305…` | differs by **later unrelated capacity work** (TEL-05 observation-capacity), not by the MBT projection |

The corrected projection is live at HEAD: `grep -c projectMbtRecord` on the two
corrected sources is `1` (the module) and `2` (the collector call sites), and the
same projection is present in the **runtime bundle built from this HEAD**
(§W0.2).

**Consequence for the binding of record.** MC-01A names `13c2e5231` as the
correction commit of record; at this HEAD the correction is reachable only as
`e88b774cb`, and the MC-01A-named commit sits on a side branch. The correction
**content** is conserved (identical blob for the projection module); the
**commit identity** is not. This experiment therefore binds the correction by
**content sha256 of the projection module** (`772450ec…`) plus the ancestor
commit `e88b774cb`, and records the MC-01A-named commit as the same content at
its original hash.


---

## W0.2 — Artifact identity: the operator-built dogfood artifact does **not** contain the correction

MC-01A's W4 delivery states the exact-head dogfood VSIX was **NOT PRODUCED** —
packaging was operator-reserved. That is still true at this HEAD.

| Artifact | Version | Path | Bytes | SHA-256 | Contains the MC-01A correction? |
| --- | --- | --- | --- | --- | --- |
| Newest operator dogfood VSIX | `4.1.26-46bd2ef2e` | `dist/dogfood/clinemm-4.1.26-46bd2ef2e.vsix` | 50 347 675 | `0a8abb8018e25b4526976044bc306302c2974fb9e66fcf7f0145698df13cdb17` | **NO** — `unzip -p … extension/dist/extension.js \| grep -c PRODUCER_MINTED` → `0` |
| Other dogfood VSIX | `4.1.26-6cac6db75` | `dist/dogfood/clinemm-4.1.26-6cac6db75.vsix` | 50 346 632 | `c3e1185f3e7125bf614121b5091ab9ac142e97adfe258211337f8fe2e615b674` | **NO** — `0` |
| Older dogfood VSIX | `4.1.26-df0c52aca` | `dist/dogfood/clinemm-4.1.26-df0c52aca.vsix` | — | `59fc99f50f2477b2c1d7b86275ed5e2eb0925b3a9fcf5504648eb99594951803` | **NO** — `0` |
| Non-dogfood VSIX | `4.1.26-19bc12910` | `dist/clinemm-4.1.26-19bc12910.vsix` | 65 877 587 | `cbca5c40273abb2133b840e32d5b656b1d26c3f15b6f221e7f15d9f85893205c` | **NO** — `0` |
| **Installed extension** (VSCodium profile) | `4.1.26-46bd2ef2e` | `~/.vscodium-clinemm/extensions/s1onique.clinemm-4.1.26-46bd2ef2e/` | bundle 28 007 360 | bundle `ee4a3c5ebe77da4440f5b34bb601df2fbd7a9ef120c33f4cde09513df0f23c98` | **NO** — `grep -c projectMbtRecord` → `0` |
| Second installed extension dir | `4.1.26-6cac6db75` | `~/.vscodium-clinemm/extensions/s1onique.clinemm-4.1.26-6cac6db75/` | bundle 28 004 719 | bundle `9bdc8a1d899367e07bba3491b0c5c243f78cfb3a1b521decf1dd7b320cf2284f` | **NO** |

Installed-extension provenance, read from the installed directory's own
`build-provenance.json`:

```json
{ "sourceHead": "46bd2ef2eb2b4e5c4cfe590780b97bd64c306b55",
  "extensionVersion": "4.1.26-46bd2ef2e",
  "bundledExtensionSha256": "ee4a3c5ebe77da4440f5b34bb601df2fbd7a9ef120c33f4cde09513df0f23c98" }
```

`46bd2ef2e` is the **MC-01A session entry head** — it precedes the correction
(`e88b774cb`). `extensions.json` confirms exactly one `s1onique.clinemm`
registration: `4.1.26-46bd2ef2e`, `pinned: true`, `source: "vsix"`.

### The artifact that IS correction-bearing

The **debug harness does not load a VSIX**. It launches VS Code with
`--extensionDevelopmentPath=<repo>/apps/vscode`
(`apps/vscode/src/dev/debug-harness/server.ts:397`), i.e. it executes the
**source tree** through `apps/vscode/dist/extension.js`. That bundle was
rebuilt from the frozen HEAD in this session:

| Fact | Value |
| --- | --- |
| Build command | `bun run protos && IS_DEV=true bun esbuild.mjs` (exit 0) |
| Bundle path | `apps/vscode/dist/extension.js` |
| Bundle bytes | 56 306 131 |
| Bundle SHA-256 | `b28900d391970608d1f5efc0c72ba2acfc456486a0adeb3a03fcd63834a7d159` |
| Correction present | **YES** — `grep -c projectMbtRecord` → `2`; `grep -c PRODUCER_MINTED` → `1` |
| Correction absent from every VSIX | see table above (`0` in all four) |

**Classification:** `ARTIFACT_CORRECTION_BEARING_SOURCE_BUILD`,
not `ARTIFACT_OPERATOR_VSIX`. The MC-01A correction is only observable in a
run whose runtime bundle is built from the corrected source. This is exactly
why the experiment qualifies the corrected export *on a live session*: no
operator-built VSIX has ever carried it.

**No VSIX was built by this experiment.** Packaging remains operator-owned
(MC-01A W4 explicitly prohibited it), and the ACT repeats the prohibition. The
`bun esbuild.mjs` step is the harness's ordinary source-build path, not
packaging.

---

## W0.3 — Effective model configuration, per arm

Incumbent provider configuration was read from the operator's own profile
(`~/.vscodium-clinemm/cline-data/settings/providers.json`) and the shared model
catalogue (`sdk/packages/llms/src/catalog/catalog.generated.ts`). API keys are
**not** reproduced; only their presence and length are noted.

### Arm A — DeepSeek Flash

| Field | Value | Source |
| --- | --- | --- |
| Provider id | `deepseek` | `providers.json` → `providers.deepseek.settings.provider` |
| Model id | `deepseek-flash` | `providers.json` → `providers.deepseek.settings.model` |
| Key present | yes (`sk-f8564b28…`, 35 chars) | `providers.json` → `apiKey` |
| Base URL | `https://api.deepseek.com` | catalogue `providers.generated.ts` (`id: "deepseek"`, `family: "openai-compatible"`) |
| Native catalogue entry | `deepseek-flash` = "DeepSeek V4.1 Flash", context 1 000 000, maxTokens 384 000, capabilities incl. `tools`, `reasoning`, `prompt-cache` | catalogue |
| **Native reasoning vocabulary** | `effort` ∈ {`none`, `low`, `high`, `max`} **and** a `toggle` | catalogue `reasoningOptions` |
| Catalogued price | in 0.15 / out 0.60 / cacheRead 0.003 per Mtok | catalogue `pricing` |

### Arm B — MiniMax M3.1 Flash

| Field | Value | Source |
| --- | --- | --- |
| Provider id | `minimax` | `providers.json` → `providers.minimax.settings.provider` |
| Model id | `MiniMax-M3.1-Flash` | `providers.json` → `providers.minimax.settings.model` |
| Key present | yes (`sk-cp-e4p-…`, 200 chars) | `providers.json` → `apiKey` |
| Base URL | `https://api.minimax.io/anthropic/v1` | catalogue `providers.generated.ts` (`id: "minimax"`, `family: "anthropic"`) |
| Native catalogue entry | `minimax/MiniMax-M3.1-Flash`, context 1 048 576, maxTokens 512 000, capabilities incl. `tools`, `reasoning`, `prompt-cache` | catalogue |
| **Native reasoning vocabulary** | `effort` ∈ {`low`, `medium`, `high`, `xhigh`, `max`} (no `none`, no `toggle`) | catalogue `reasoningOptions` |
| Catalogued price | in 0.15 / out 0.60 / cacheRead 0.015 per Mtok | catalogue `pricing` |

### Cross-provider facts that must not be collapsed

* **The native effort vocabularies differ.** DeepSeek Flash offers a `toggle`
  plus {none, low, high, max}; MiniMax M3.1 Flash offers a 5-value `effort`
  ladder with no `none` and no toggle. A common word "low" is **not** a common
  quantity: it is a different native setting on each provider. The ACT's
  "record native reasoning settings rather than assuming cross-provider effort
  equivalence" is honoured by recording the **native** option set per arm and
  reporting effort only as *reported by the provider*.
* **The incumbent MiniMax profile already pins `effort: low`**
  (`providers.json` → `providers.minimax.settings.reasoning = {enabled: true, effort: "low"}`)
  and the operator's global state carries `planModeReasoningEffort: "low"` /
  `actModeReasoningEffort: "low"` with `planModeApiProvider: "minimax"` /
  `actModeApiModelId: "MiniMax-M3.1-Flash"`. The incumbent DeepSeek profile
  entry carries **no** reasoning block at all.
* Consequently both arms are run at the **lowest named native effort each
  provider exposes** (`--thinking low`), and that is recorded per arm as a
  *native* setting, never as an equal-effort claim.
* **MiniMax is the only model with a TWL default.** `MODEL_EXECUTION_DEFAULTS`
  (`apps/vscode/src/sdk/task-work-ledger/activation-policy.ts:122`) enables
  `taskWorkLedger` and `semanticAttestation` for `modelId: "MiniMax-M3.1-Flash"`
  only. Under the VS Code host the two arms would therefore run **different TWL
  policies** purely because of model identity. Under the CLI substrate (§W0.5)
  the TWL/ledger surface is **absent for both arms**
  (`grep -rn 'task-work-ledger' apps/cli/src` → no hit), so the arms stay
  policy-identical and the VS Code-side asymmetry is recorded rather than
  silently inherited.


---

## W0.4 — Tools, permissions and harness policies

### Tool registry and permission surface (identical for both arms)

The CLI's own tool-policy table (`apps/cli/src/runtime/tool-policies.ts`) is the
harness policy in force. Its auto-approve allow-list is:

```
ask_followup_question, ask_question, fetch_web_content, read_files,
search_codebase, skills, submit_and_exit
```

Everything else — including `execute_command` and the edit tools — is **not**
auto-approved by that table, and the arms are run with the same
`--auto-approve false` posture plus identical headless operation, so no arm
can silently receive a capability the other lacks. The extension-host default
approval surface (`apps/vscode/src/shared/AutoApprovalSettings.ts`) is recorded
for reference only (it grants `readFiles`, `editFiles`, `executeAllCommands`,
`useBrowser`, `useMcp` by default); it is **not** in force on this substrate
(§W0.5).

### Harness policies held identical across arms

| Policy | Value for both arms |
| --- | --- |
| Harness artifact | the same source build of `apps/vscode/dist/extension.js` (§W0.2) |
| Task instruction | one identical prompt string, byte-identical in both arms (§W0.6) |
| Working tree | two independent worktrees of the **same** frozen tree (§W0.6) |
| Session | a fresh session per arm (separate `CLINE_DATA_DIR`, separate session ids) |
| Provider configuration | the operator profile copied per arm; only the provider/model/reasoning fields differ |
| Context-management policy | CLI default (`--compaction agentic`), identical |
| Retry ceiling | CLI default `--retries 3`, identical |
| Reasoning policy | `--thinking low` for both, reported as the native setting each provider exposes |
| External resource ceiling | identical wall-clock ceiling and identical `--retries`, applied per arm |
| Failure retention | failures and timeouts are **retained**, never retried into invisibility |


---

## W0.5 — Substrate constraint observed on this host (a W0 fact, not an assumption)

The GUI extension host **cannot start on this machine**. Every Electron/VS Code
binary tried exits **139 (SIGSEGV)** — including the harness-downloaded build:

```
apps/vscode/.vscode-test/vscode-darwin-arm64-1.103.0/…/Electron --version   → rc=139
/Applications/Visual Studio Code.app/Contents/MacOS/Electron --version       → rc=139
/Applications/VSCodium.app/Contents/MacOS/VSCodium --version                 → rc=139
```

and the harness's own launch therefore fails with
`Failed to launch VSCode: electron.launch: Process failed to launch!`
(`POST localhost:19229/api {"method":"launch"}`). This is the same class of
failure the repository already recorded for a GUI-less substrate in
`apps/vscode/src/dev/debug-harness/live-installed-vsix-qualification.tcrr01.mjs`
("the branded VS Code AND the harness-downloaded VS Code both die with SIGSEGV").

The **CLI substrate is live and was verified against both providers in this
session** (real network, real provider, real key):

```
CLINE_DATA_DIR=/tmp/mc01/arm-a/data  bun run dev -p 'Reply with exactly: PING_OK' \
    --provider deepseek  --model deepseek-flash        → PING_OK
CLINE_DATA_DIR=/tmp/mc01/arm-b/data  bun run dev -p 'Reply with exactly: PING_OK' \
    --provider minimax   --model MiniMax-M3.1-Flash    → PING_OK
```

(The CLI shares the SDK agent core with the extension — `apps/cli/README.md`:
"shares its agent core with the Cline VS Code extension".)

**Consequence, stated plainly.** The Flight Recorder export surface
(`apps/vscode/src/sdk/incident-evidence-inventory.ts`,
`automatic-incident-export-runtime.ts`) lives in the **VS Code host**, which
cannot start here. The W2 qualification of the *corrected export projection*
must therefore be executed against the **same real production seam** the
correction lives on, driven headlessly over the **live** records the arms
produce — the identical approach MC-01A's own witnesses take
(`apps/vscode/src/sdk/__tests__/mc01a-*.test.ts` drive the real producer → real
recorder → real export projection). No new telemetry infrastructure is
introduced, and no production behaviour is modified. Whether that headless
qualification satisfies the ACT's "post-correction live exports" is recorded
honestly in W2, including the parts that remain **unavailable**.


---

## W0.6 — The frozen task, tree and acceptance verifier

### The bounded engineering task (one task, identical for both arms)

**An existing unresolved defect at the frozen HEAD**, in the extension's own
storage initialization:

> `apps/vscode/src/core/storage/StateManager.test.ts` **fails at the frozen
> HEAD** (0 pass / 1 fail). The suite asserts that
> `StateManager.initialize()` "loads and persists state **without reading or
> watching legacy agent configs**", but initialization currently performs one
> `fs.readdir` of `<home>/Documents/Cline/Agents`.
>
> **Task:** make `StateManager.initialize()` stop performing legacy agent-config
> directory I/O, **without** losing the persisted global/secret/workspace state
> it loads today, and **without** regressing the subagent surface that the
> fork's own code comments name as authoritative.

Why this defect qualifies: it is **real** (a failing test in the repository's
own suite at the frozen HEAD), **bounded** (one initialization path), it
requires **source reconnaissance** (the call is
`apps/vscode/src/core/storage/StateManager.ts:129`,
`await AgentConfigLoader.getInstance().ready()`, whose loader reads the
directory at `apps/vscode/src/core/task/tools/subagent/AgentConfigLoader.ts:122`),
it requires **implementation** (deferring or removing the initialization-time
read while preserving the subagent surface), and it is **executable
verification**-able (`bun test src/core/storage/StateManager.test.ts`).

The failing test at the frozen HEAD, verbatim:

```
expect(readDirectory).not.toHaveBeenCalled()
Expected number of calls: 0
Received number of calls: 1
```

and the offending read, captured by an instrumented probe run against the
frozen tree:

```
READDIR_CALL "<tmp>/Documents/Cline/Agents"
```

**No predecessor solution is exposed.** This defect is in the storage
initialization path and has no relationship to MC-01A's export-boundary
correction; nothing about the correction, its witnesses or its ACT documents is
in either arm's worktree or task instruction.

### The frozen tree

| Fact | Value |
| --- | --- |
| Frozen commit | `57f68bd7552845c977352db1adf27122a51e78fe` |
| Frozen tree object | `3f7289da84700ef196d295e3c636c61085ac80ab` |
| Arm A worktree | `/tmp/mc01/ws-a` (detached at the frozen commit) |
| Arm B worktree | `/tmp/mc01/ws-b` (detached at the frozen commit) |
| Both worktrees' tree object | `3f7289da84700ef196d295e3c636c61085ac80ab` (identical to the frozen tree) |
| Both worktrees' status | clean at freeze (`git status --short` empty) |
| Dependency reuse | `node_modules` and the SDK `dist/` outputs are **symlinked** to the repository's, so both arms execute the identical dependency set without a second install |

### The independent acceptance verifier

Frozen **before** either run, authored in the experiment's own evidence
directory, and **not present** in either arm's worktree:

`docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/verifier/mc01-accept.probe.test.ts`

It asserts the **invariant**, not any particular implementation: persisted
global/secret/workspace state still loads, `fs.readdir` is never called on a
`…/Cline/Agents` path during initialization, and no `chokidar.watch` is started.

Its RED state at the frozen tree was observed in this session (the probe was
temporarily copied into `apps/vscode/src/core/storage/` for the run and removed
afterwards — it is **not** left in the tree):

```
✗ loads persisted state without reading or watching the legacy agent-config directory
  expect(received).not.toEqual([])  → received [<tmp>/Documents/Cline/Agents]
  0 pass / 1 fail
```

The verifier runs the repository's own failing test **and** the independent
probe; a run is ACCEPTED only if **both** pass. The verifier is not disclosed
to either arm before that arm's run.

### The identical task instruction

One prompt string, byte-identical for both arms, naming only: the observed
symptom, the required behaviour, the constraint that persisted state must keep
loading, and the requirement to verify executably. It contains **no** file
paths into the solution, **no** hint about the loader call site, and **no**
reference to the acceptance probe.


---

## W0.7 — What W0 could not establish

| Fact | Disposition | Why |
| --- | --- | --- |
| A **VSIX** carrying the MC-01A correction | `NOT_PRODUCED` (operator-owned) | every built VSIX predates the correction (§W0.2); building one is prohibited |
| An operator-built artifact whose bundle identity is correction-bearing | `AVAILABLE_NOT_EXISTED` | the harness runs the **source build**, which is correction-bearing and hash-bound here |
| GUI extension-host execution | `SUBSTRATE_UNAVAILABLE` | Electron/VS Code SIGSEGV (139) on this host (§W0.5) |
| The Flight Recorder export bundle **as the extension host would write it** | `DEFERRED_TO_W2` | requires the VS Code host; the W2 qualification is executed against the same real export seam headlessly, and the residual difference is reported there |
| Cross-provider **effort equivalence** | `NOT_ESTABLISHED` | the native effort vocabularies differ (§W0.3); effort is reported natively per arm |
| Per-arm cost / subscription-quota consumption | `DEFERRED_TO_W3` | both providers are metered by the operator's keys; the receipts are read at analysis time |
| Reasoning effort **as reported by the provider** | `PROVIDER_UNAVAILABLE` (known from MC-01A for MiniMax) | re-checked per arm in W2 and recorded as unavailable, never as zero |

---

## Scope honoured at W0

No production prompt, reasoning governor, output-budget policy, provider
routing, TWL scheduling/decomposition rule or compaction policy was touched.
No new persistence or telemetry architecture was introduced. No teacher/student
or automated ablation infrastructure was built. No VSIX was packaged.

## W0 terminal status

W0 is **complete**: the experiment is frozen — source identity, correction
ancestry, artifact and runtime-bundle identity, per-arm effective model
configuration, tool/permission/harness policies, the isolated worktrees, the
single bounded task, the byte-identical task instruction, and the independent
acceptance verifier (observed RED at the frozen tree) are all recorded, with
every unavailable fact classified rather than zeroed.

The one substrate fact that constrains the rest of the experiment — the GUI
extension host cannot start on this host — is recorded here, before either arm
runs, so that W1's substrate choice is a declared, evidence-backed decision
rather than a post-hoc rationalization.

