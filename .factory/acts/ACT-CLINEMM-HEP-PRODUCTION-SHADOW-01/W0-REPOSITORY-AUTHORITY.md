# ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 — W0 repository authority and real seam

**Epic:** HEP-03 · **Authorization:** C1: GO
**Predecessor:** `ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01`

## 1. Repository identity at entry

```text
ENTRY_HEAD   = 87f314012c662916c02f739430c792247598aa42
ENTRY_TREE   = 79646ded28ba8d4ec2c46ced4474c9f4d54e2dcd
BRANCH       = main
```

```text
git status --short  ->  (empty working tree)
```

Predecessor evidence trees were NOT touched by this ACT:

```text
git status --short .factory/acts/ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 \
              .factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01   ->  (empty)
```

The predecessor's terminal disposition
`HEP_TRUSTED_HOST_QUALIFIED_OPERATOR_POLICIES_ONLY` is carried forward as a
**fact about the predecessor**, not re-derived here. In particular:

- the host is qualified for **operator-approved policies only**;
- **OS capability containment is NOT established**;
- **no policy was installed**, **no policy was activated**, and **no
  production attachment existed** at the predecessor's HEAD;
- the supported trust class therefore forbids admitting arbitrary
  agent-authored policies.

## 2. The REAL production compaction decision seam


### 2.2 Where mandatory compaction overrides the trigger

There is exactly ONE mandatory-override site: **the mode**. `effectiveMode !==
"auto"` (i.e. `manual` or `overflow_recovery`) forces `compactionInitiated`
to `true` regardless of `shouldCompact` (`compaction.ts:1527`, `:1560`).
The `auto` mode has no mandatory override — it simply declines at
`compaction.ts:1562`.

Nothing in the production path ever authorises *deferring* a compaction that
the incumbent already decided. A "defer" concept exists nowhere in the
production compaction code (`grep` for `measurementAvailable|pressureHigh|
experimentActive|atWorkBoundary` over `sdk/packages/core` returns **no**
matches). **An active experiment therefore does NOT authorise deferral of
mandatory production compaction**, and this ACT does not infer that it does.

### 2.3 Where manual and overflow-recovery compaction enter

| Path | Entry |
|---|---|
| manual (extension adapter) | `apps/vscode/src/sdk/sdk-compaction.ts:129` → `createContextCompactionPrepareTurn(..., { mode: "manual" })` |
| manual (CLI) | `apps/cli/src/runtime/interactive/compaction.ts:92` |
| imported-history resume | `sdk/packages/core/src/extensions/context/compaction.ts:2238` (`mode: "manual"`) |
| overflow recovery | `compaction.ts:1218` — driven by `context.overflowRecovery` |
| auto (runtime) | `sdk/packages/core/src/runtime/host/local-runtime-host.ts:1046` |

Manual and overflow-recovery therefore enter the **same** seam with a
different `effectiveMode`, and both bypass the token trigger.

### 2.4 Where PCK checkpoint and evidence-retention work begins

PCK (pre-compaction knowledge checkpoint) work starts **after** the decision
point:

```text
compaction.ts:1603-1607   const pckSeam = context.knowledgeCheckpoint ?? options.knowledgeCheckpoint
                           const pckEligible = strategy === "agentic" &&
                                               effectiveMode !== "overflow_recovery" &&
                                               pckSeam !== undefined
compaction.ts:1633+       the checkpoint attempt itself
```

PCK is reachable **only** for an eligible, non-declined decision: the
`return undefined` at `compaction.ts:1562` happens first. PCK is therefore
*downstream* of the incumbent decision and of every PCK evidence-retention
step. A shadow observation must not be able to reach, reorder or suppress
any of it.

### 2.5 Which identities are already available at the seam

| Identity | Available at the seam? | Source |
|---|---|---|
| `sessionId` | **YES** | `config.sessionId` (`compaction.ts:1408`) |
| iteration | **YES** | `context.iteration` |
| decision ordinal | **YES** | per-session monotonic counter (`compaction.ts:1202`, `:1398`) |
| decision id | **YES** | `${sessionId}#${iteration}#${ordinal}` (`compaction.ts:1408`) |
| `preparationRequestId` | **CONDITIONAL** | forwarded from the agent runtime (`compaction.ts:1502-1505`); `decisionJoinAuthority` is `AUTHORITATIVE` only when present, else `UNAVAILABLE` |
| `taskId` | **NO** | `taskId` does not exist in the SDK core compaction seam (`grep` over `compaction.ts` returns no `taskId`). The extension adapter owns the task identity (`apps/vscode/src/sdk/sdk-compaction-coordinator.ts:297`). |

**`taskId` is therefore reported UNAVAILABLE at the core seam** and must not
be fabricated. The extension-side adapter, which owns the task identity, is
the correct place to bind task scope to a shadow observation.

### 2.6 Which inputs are genuinely authoritative and observable

Authoritative, already-computed, privacy-safe scalars at the seam:

| Input | Location | Note |
|---|---|---|
| `requestInputTokens` | `:1267` | measured request size |
| `requestTriggerTokens` | `:1340` | the production trigger |
| `maxInputTokens` / `rawMaxInputTokens` | `:1339` / `:1312` | budget and its provenance |
| `underestimateFactor` | `:1330` | provider-count correction |
| `effectiveMode` | `:1218` | `auto` / `manual` / `overflow_recovery` |
| `shouldCompact` (the incumbent) | `:1347` | the decision itself |
| `compactionInitiated` | `:1527` | whether real work began |
| `sessionId`, `iteration`, decision id/ordinal | `:1408` | identity |

**Not available at the seam (and therefore omitted, not defaulted):**
`pressureHigh` as a named boolean, `experimentActive`, `atWorkBoundary`,
`measurementAvailable` as a named flag, and any `taskId`. `pressureHigh` is
*derivable* from `requestInputTokens >= requestTriggerTokens`, which is
exactly the incumbent computation — so a policy input that merely restates
the incumbent is not an independent observation.

The ACT's designated seam is `createContextCompactionPrepareTurn`. Its
production implementation lives in the **SDK core**, not in the extension
adapter:

```text
sdk/packages/core/src/extensions/context/compaction.ts:1117
  export function createContextCompactionPrepareTurn(config, options)

## 3. Where Flight Recorder can accept a correlated shadow observation

The consolidated Flight Recorder capture/export is the existing
**completion-incident flight recorder** plus the incident bundle/export
runtime. It is NOT a new dump family.

| Concern | Existing facility |
|---|---|
| record sink | `apps/vscode/src/shared/completion-incident-flight-recorder.ts` → `recordCompletionIncident(input)` (`:423`) |
| per-task capsule retention | `CompletionIncidentCapsule` (`:154`), per-capsule ring bound + global caps, all eviction counters explicit |
| correlated receipt carrier | `CompletionIncidentRecord` (`:120`) — `stage`, bounded `outcome`, `predicates`, bounded `detail` |
| bundle export | `apps/vscode/src/sdk/completion-incident-bundle-runtime.ts` (`buildCompletionIncidentBundle*`) |
| automatic export member | `evidence-completion-flight-recorder.jsonl` (`automatic-incident-export.ts:115`) |
| evidence inventory | `incident-evidence-inventory.ts:901` (source id `completion_incident_flight_recorder`) |

The stage vocabulary (`CompletionIncidentStage`) is documented as **frozen**
for consumers that enumerate it (`completion-incident-flight-recorder.ts:80-99`),
and the bundle's barrier-stage set is explicit
(`completion-incident-bundle-runtime.ts:224`). A shadow receipt must
therefore be carried through the **existing bounded `detail` /
`predicates` / `outcome` fields** of the existing recorder rather than by
minting a new record family or a new dump family.

## 4. Explicit experimental-configuration boundary available for opt-in

The repository already owns a closed-runtime dogfood profile
(`apps/vscode/src/sdk/dogfood-diagnostic-profile.ts`) and an established
default-off experimental selector precedent
(`apps/vscode/src/sdk/sandbox-policy.ts:311`, `resolveExperimentalSandboxMode`,
reading `CLINEMM_EXPERIMENTAL_SANDBOX`, default-off unless explicitly set).
The HEP opt-in reuses that established **default-off env-selector** shape; it
introduces no new configuration subsystem, and it does not use the webview
settings surface (which would require the settings plumbing documented in
`.clinerules/general.md`).

## 5. What the ACT must NOT do at this seam (recorded to prevent drift)

1. The synthetic 16-state `CompactionState` contract
   (`measurementAvailable|pressureHigh|experimentActive|atWorkBoundary`)
   **does not describe production compaction** and is not substituted for it.
2. The production incumbent is a BOOLEAN `shouldCompact` plus a `mode`; the
   shadow candidate must be expressed over inputs that exist at the seam.
3. An active experiment does **not** authorise deferring a mandatory
   production compaction.
4. `taskId` is unavailable at the core seam and is not fabricated.
5. Manual and overflow-recovery paths enter the same seam with a different
   `effectiveMode`; a shadow candidate must be unable to influence either.
6. PCK checkpoint and evidence-retention work is downstream of the decision
   point and must be unreachable from the shadow path.

## 6. Gap between the predecessor host and this seam

The predecessor host (`sdk/packages/policy-host`) was qualified against the
synthetic 16-state contract and was never attached to production. The two
materially differ:

| Predecessor host | Production seam |
|---|---|
| hook input = 4 booleans | hook input = measured scalars + mode |
| hook output = `COMPACT|DEFER|USE_DEFAULT` | incumbent is a boolean `shouldCompact` + `effectiveMode` |
| host-owned incumbent state, mutated by adopted candidates | the incumbent is computed by the production resolver and is not host state |

Two consequences are carried into W1 and W2:

- **W1.1** (incumbent conservation) applies to the host's own state model:
  the predecessor host lets an adopted candidate mutate `this.incumbent`, so
  a later invocation can fall back to a *historical candidate decision*
  instead of the invocation's own incumbent.
- **W2** (packaged policy) must select inputs that exist at the real seam,
  and the host must be able to express a shadow candidate over them without
  claiming decision authority.

```

### 2.1 Where the incumbent decision is computed

Inside the returned prepare-turn closure:

| Fact | Location |
|---|---|
| effective mode (`auto` / `manual` / `overflow_recovery`) | `compaction.ts:1218` (`context.overflowRecovery ? "overflow_recovery" : mode`) |
| measured request input tokens | `compaction.ts:1267` (`estimateRequestInputTokens`) |
| effective max input tokens | `compaction.ts:1312` / `:1339` (`maxInputTokens = rawMaxInputTokens / underestimateFactor`) |
| request trigger tokens | `compaction.ts:1340` (`maxInputTokens * COMPACTION_TRIGGER_RATIO`, ratio `0.9` in `compaction-shared.ts:20`) |
| **the incumbent decision** | `compaction.ts:1347` (`const shouldCompact = requestInputTokens >= requestTriggerTokens`) |
| the decline branch | `compaction.ts:1562` (`if (effectiveMode === "auto" && !shouldCompact) return undefined`) |
| compaction-initiated classification | `compaction.ts:1527` / `:1560` (`compactionInitiated: effectiveMode !== "auto" || shouldCompact`) |
| decision identity | `compaction.ts:1408` (`${sessionId}#${iteration}#${decisionOrdinal}`) |

**The incumbent decision is a BOOLEAN (`shouldCompact`), not a three-valued
enumeration.** The synthetic 16-state contract's `COMPACT | DEFER |
USE_DEFAULT` vocabulary does **not** exist in production compaction
semantics, and this ACT does not substitute it (§5).
