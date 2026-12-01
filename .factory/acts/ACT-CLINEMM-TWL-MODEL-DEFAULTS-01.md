# ACT-CLINEMM-TWL-MODEL-DEFAULTS-01

**Primary epistemic purpose:** `ACTIVATION-CONFIGURATION` (no TWL semantics change)

**Authorization:** operator ACT, `main` @ `626a312775e1b0e4eec9b25ee8e09bb01a0b9aed`

**Verdict:** `PASS_MODEL_DEFAULT_ACTIVATION_QUALIFIED`
(source + connected-lifecycle GREEN; `LIVE_GREEN = PENDING_OPERATOR_QUALIFICATION`
— the debug harness Electron launch is unavailable in this sandbox, see §6)

> **Scope discipline.** REC-06 stays CLOSED. Nothing in this ACT touches TWL
> correctness, quantum accounting, scheduling, the Elm kernel, assurance classes
> or permission infrastructure. The change is the ACTIVATION CONFIGURATION of two
> already-existing, already-independent host settings.

---

## 1. Problem

`isTaskWorkLedgerEnabled()` and `isSemanticAttestationAuthorized()` were
`process.env`-only booleans (`CLINEMM_TASK_WORK_LEDGER`,
`CLINEMM_TWL_SEMANTIC_ATTESTATION`). Consequences:

- an execution activation could not carry a MODEL-SPECIFIC default, so the ledger
  was on for every model or for no model;
- the only per-activation carrier was process-wide environment mutation, which
  makes two concurrent sessions on different models inseparable;
- the two settings could not be configured independently per model.

## 2. W0 — reconnaissance (what already existed, reused)

| Surface | Finding | Decision |
| --- | --- | --- |
| `src/sdk/model-catalog/contracts.ts` (`ModelSelection`, `ModelSelectionOverrides`) | `models.json` overrides carry RUNTIME REQUEST metadata (maxTokens, contextWindow, temperature, apiFormat). User-authored, per provider+model. | Reused as the identity source; NOT extended with execution fields (see below). |
| SDK provider catalog (`sdk/packages/llms/src/providers/providers.generated.ts`) | `minimax`, `minimax-cn`, `minimax-coding-plan`, `minimax-cn-coding-plan` all default to `MiniMax-M3.1-Flash`; full `MiniMax-M3` is a different model. | The model identity is the key; no catalog mutation. |
| `resolveTaskWorkLedgerAttachment` / `attachTaskWorkLedgerForStartedSession` / `openTaskWorkLedgerForSession` / `sdk-task-start-coordinator` / `vscode-session-host.prepareStartSessionInput` | four production consumers of the two booleans. | all migrated to the one resolver. |
| `bindModelBehaviorTraceConfigToSession`, `registerTaskWorkLedgerObjective`, `AdjudicationTaskContractStore` | established session-id-keyed handoff discipline (peek at config build, consume at allocation). | reused verbatim for the policy handoff. |
| `SidecarTWLSnapshotStore` + `TaskWorkLedgerCoordinator.committed` | a restored ledger's completion policy comes from the COMMITTED kernel model (`coordinator.ts:470`). | no new persistence; durable policy stays authoritative. |

**Selected surface.** The smallest existing typed surface able to supply
model-specific EXECUTION defaults is the effective provider/model identity the
session config already resolves. Adding execution flags to `models.json` was
rejected: it would make a user-file edit the only way to obtain a default (no
shipped default possible) and would import user data into an authorization
decision. Instead a single typed resolution authority (`activation-policy.ts`)
keys a *built-in activation default* on the exact `(providerId, modelId)` identity.
It contains **no** model metadata, capability, pricing or resolution order — it is
not a registry, and a test asserts every configured identity agrees with the SDK
catalog default.

## 3. W1 — the resolution authority

`apps/vscode/src/sdk/task-work-ledger/activation-policy.ts`

Precedence (per setting, the two settings independent):

1. explicit environment override (read-only; never written);
2. explicit model-profile preference (`profilePreference`, honoured where the
   profile surface exposes one — production supplies `undefined` today);
3. effective model configuration default (`MODEL_EXECUTION_DEFAULTS`);
4. existing disabled fallback (`disabled_default`).

Invariants:

- **absent ≠ false**: unset/blank → fall through; explicit `0`/`false` → disable.
- an uninterpretable value is an explicit DISABLE (a typo can never turn an
  experimental architecture on).
- accepted spellings are exactly the historical ones (`1`/`true`), so every value
  that meant "off" before still means "off".
- resolution is against the exact normalized provider/model identity; display
  names and family substrings never match.

Configured default (single entry, bounded):

```ts
{ providerIds: ["minimax","minimax-cn","minimax-coding-plan","minimax-cn-coding-plan"],
  modelId: "MiniMax-M3.1-Flash", taskWorkLedger: true, semanticAttestation: true }
```

Full `MiniMax-M3` and every other model keep the disabled fallback.

## 4. W2 — production integration

- `cline-session-factory.buildSessionConfig` resolves the policy ONCE from the
  EFFECTIVE identity (`toSdkProviderId(providerId)` + final `modelId`), logs its
  provenance, and feeds `policy.taskWorkLedger` into the R2 mutual-exclusion
  decision (`allowsBoundedObjectiveRecovery`). A known session id (resume) binds
  the policy to that id; **first binding wins**.
- `sdk-task-start-coordinator` binds the resolved policy to the ALLOCATED session
  id and gates the objective handoff on `policy.taskWorkLedger.enabled`.
- `vscode-session-host.prepareStartSessionInput` passes the EFFECTIVE
  `config.providerId` / `config.modelId` to the identity boundary.
- `attachTaskWorkLedgerForStartedSession` consumes
  `resolveSessionExecutionPolicy(sessionId, identity)` for BOTH settings: the
  attachment request AND `completionPolicy` (`semantic_attestation_authorized` vs
  `host_verification_only`).
- `projection.ts` keeps `isTaskWorkLedgerEnabled` /
  `isSemanticAttestationAuthorized` as the pure ENVIRONMENT answer (delegating to
  the tri-state readers), so environment-only callers and existing witnesses see
  identical behaviour.

Conserved without change: durable TWL authority on restore, persisted completion
policy, R2/TWL exclusion, pending-attachment suppression of R2, fail-closed ledger
initialization/restoration, PLAN-mode behaviour, tool registration, `beforeModel`
instruction delivery. A model switch cannot silently replace an initialized task's
authority: the durable sidecar is inspected independently of the switches, the
bound policy is never overwritten, and no running session is retro-actively
re-decided.

## 5. W3 — executable witnesses

`apps/vscode/src/sdk/__tests__/task-work-ledger.model-defaults01.test.ts`
(15 tests, real seams + real filesystem; no mocked resolver).

| # | Witness | Result |
| --- | --- | --- |
| A | fresh MiniMax M3.1 Flash, no env switches → ledger attaches, `semantic_attestation_authorized`, durable sidecar + marker written | PASS |
| B | unconfigured model (`anthropic/claude-sonnet-4-6`) → no ledger, no hold, incumbent behaviour | PASS |
| C | `CLINEMM_TASK_WORK_LEDGER=0` overrides the model default (attach path AND `buildSessionConfig`) | PASS |
| D | `CLINEMM_TASK_WORK_LEDGER=1` enables an otherwise unconfigured model (host-verification-only policy) | PASS |
| E | model default + `CLINEMM_TWL_SEMANTIC_ATTESTATION=0` → host-verification-only remains effective | PASS |
| F | ledger restored after a model/config change → `restored === true` and the PERSISTED `semantic_attestation_authorized` policy is conserved | PASS |
| G | R2 requested (`CLINE_BOUNDED_OBJECTIVE_DOGFOOD=1`) together with model-default TWL → `config.boundedObjectivePolicy` ABSENT on the real `buildSessionConfig`; control (unconfigured model) keeps R2; `CLINEMM_TASK_WORK_LEDGER=0` restores R2 | PASS |
| H | PLAN mode never attaches; the subsequent ACT activation keeps the existing contract | PASS (existing `fresh-activation-discriminator` + connected lifecycle) |
| I | two concurrent sessions on different model defaults do not interfere (no env mutation; unconfigured session untouched) | PASS |
| J | malformed switches and unknown identity shapes fail safe (`environment` false / `disabled_default`) | PASS |
| K | active-objective instruction reaches the production `beforeModel` composition for a model-default session, exactly ONE appended message, no inference call | PASS |

## 6. LIVE qualification — status

Attempted and **environmentally blocked**, not skipped:

1. rebuilt the dev bundle (`IS_DEV=true bun esbuild.mjs`) and confirmed the new
   resolver is present in `dist/extension.js`;
2. seeded an isolated `CLINE_DIR` (`/tmp/twl-live`) with the real `minimaxApiKey`
   and `actModeApiProvider=minimax` / `actModeApiModelId=MiniMax-M3.1-Flash` /
   `mode=act` (the real `~/.cline/data` is not writable from this sandbox:
   `Operation not permitted`);
3. launched the debug harness
   (`node src/dev/debug-harness/server.ts --skip-build --auto-launch --cline-dir /tmp/twl-live`)
   → `electron.launch: Process failed to launch!`, child `SIGSEGV`,
   `kill EPERM`; a bare Electron launch from this shell is likewise impossible.

`LIVE_GREEN = PENDING_OPERATOR_QUALIFICATION`. Operator procedure:

```bash
# 1. both switches unset in the extension host environment
env -u CLINEMM_TASK_WORK_LEDGER -u CLINEMM_TWL_SEMANTIC_ATTESTATION \
    code --extensionDevelopmentPath=<repo>/apps/vscode <scratch-workspace>
# 2. select provider minimax / model MiniMax-M3.1-Flash, ACT mode
# 3. run one short legitimate engineering task, then verify:
#    a) <CLINE_DIR>/data/sessions/<sessionId>.work-ledger.json exists  (autonomous init)
#    b) its committed completionPolicy === semantic_attestation_authorized
#    c) the TWL tool is registered and no boundedObjectivePolicy request appears
#    d) log line: "[SessionFactory] TWL execution policy ... taskWorkLedger=model_configuration_default"
```

## 7. W4 — receipts (bound to the tested source)

Tested tree: `main` @ `626a3127` + this bounded change. Digests below are of the
COMMITTED content (i.e. after the repository's pre-commit `biome check --write`
format hook); every gate in the next table was re-executed against exactly these
bytes. File digests (md5):

| File | md5 |
| --- | --- |
| `src/sdk/task-work-ledger/activation-policy.ts` (new) | `0b2462adda54dbd8b2cb66cacabc89ae` |
| `src/sdk/task-work-ledger/session-host.ts` | `759e03c025a1b7e319c9169fd9f02a21` |
| `src/sdk/cline-session-factory.ts` | `00bd71570e5c90fe6c633dd937077974` |
| `src/sdk/sdk-task-start-coordinator.ts` | `c29ff2f560df038922d9416f95127d65` |
| `src/sdk/vscode-session-host.ts` | `d571ff333efee654eaf77de87d623bfb` |
| `src/sdk/task-work-ledger/projection.ts` | `eb133ba19e0a4bb7a27779bf7d9bd33e` |
| `src/sdk/task-work-ledger/session-binding.ts` | `54b34b50929ce9771a932fe5e672f5c9` |
| `src/test/cline-core-vitest-stub.ts` | `4d4b79c7d4752bf94228604b245f8913` |
| `src/sdk/__tests__/task-work-ledger.model-defaults01.test.ts` (new) | `7091e0e3d252cc9be63ac175b61b01cf` |
| `src/sdk/cline-session-factory.test.ts` | `2b77ac5786a63596523c17ec54143d5b` |

| Gate | Command (from `apps/vscode`) | Result |
| --- | --- | --- |
| typecheck | `bun ./node_modules/typescript/bin/tsc --noEmit` | exit 0, no diagnostics |
| touched-file lint | `biome lint --config-path ./biome.jsonc --diagnostic-level=error <10 files>` | exit 0 |
| unit/config/TWL suites | `vitest run src/sdk/__tests__/task-work-ledger. src/sdk/__tests__/twl-live-request-delivery.discriminator01.test.ts src/sdk/cline-session-factory.test.ts src/sdk/sdk-task-start-coordinator.test.ts src/sdk/SdkController.test.ts src/sdk/model-catalog` | **48 files / 682 tests passed** |
| connected lifecycle (bridge config) | `vitest run --config vitest.config.c2-4-c-bridge.ts` (TWL + real `LocalRuntimeHost` bridges) | **4 files / 15 tests passed** |
| bridge-domain regression control | 11 pre-existing-failing bridge files measured WITH and WITHOUT this change | identical `19 failed / 19 passed / 44 skipped` → **no regression** |
| FWL | `leamas ledger validate` | `ledger validation PASSED` |
| generated board | `bash factory/scripts/fwl/ledger-render-board.sh --check` | `OK: generated board matches the canonical ledger` |

Baselines were NOT refreshed.

### Test-infrastructure note (unblocks witness G)

`src/test/cline-core-vitest-stub.ts` did not export
`createHostExecutionProgressClassifier`, so EVERY `buildSessionConfig` suite failed
with `is not a function` (49 pre-existing failures in
`cline-session-factory.test.ts`). The stub now re-exports the REAL implementation
from the SDK source (the established pattern in that file), so the production
config seam — and therefore witness G — is executable.

## 8. Packaging (exact head)

```bash
cd <repo> && git rev-parse HEAD          # commit containing this ACT
cd apps/vscode
bun install
bun run check-types                      # protos + tsc (+compat, webview)
bun run build:webview
IS_DEV=false bun esbuild.mjs             # production bundle
mkdir -p ../../dist
cd ../.. && bunx @vscode/vsce package \
  --out dist/cline-twl-model-defaults01-<HEAD>.vsix
sha256sum dist/cline-twl-model-defaults01-<HEAD>.vsix
```

Artifact verification:
`unzip -p <vsix> extension/dist/extension.js | grep -c "TWL execution policy"`
must be ≥ 1 (proves the resolution authority shipped).

## 9. Out of scope (untouched)

Elm, scheduling, quantum accounting, assurance relaxation, permission
infrastructure, context-ceiling migration, per-objective reasoning effort, global
default-on rollout, REC-06.
