# DEV-04 W0 — the actual product provisioning seam

`ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04`, predecessor `DEV-03-C1`
(`8503326747957699bbf708e06b06babe79979f45`).

Reconnaissance only. No production source was modified in W0.

## 1. Repository identity at W0

| Fact | Value |
| --- | --- |
| HEAD | `8503326747957699bbf708e06b06babe79979f45` (`fix(sdk): make applicability authority loss fail closed and bind settlement identity (DEV03-C1)`) |
| Tracked tree | clean (`git status --short` empty) |
| Protected stashes | `stash@{0}: On main: SEP01-baseline-vscode` — preserved, not touched |
| Predecessor delivery | `813ecc96…` is superseded by the DEV-03-C1 commit stated above |

## 2. The production call graph (as it actually is)

```
VscodeSessionHost.create()                         apps/vscode/src/sdk/vscode-session-host.ts
  if (sessionIdForMcp)                              :528   <- after the runtime allocated the id
    resolveDogfoodEngineeringScope({workspaceRoots}):563
    resolveSessionExecutionPolicy(sessionId, ...)   :566
    resolveLocalQualificationActivation({           :571
      workspaceRoots, engineeringTaskEligible: sessionExecutionPolicy.taskWorkLedger.enabled })
    await attachTaskWorkLedgerForStartedSession({   :580
      sessionId, objective, mode, workspaceRoots,
      providerId, modelId,
      runtimeObservations: createRuntimeObservationAuthority(commandJobManager),
      qualificationExecutor: commandJobManager,     :610   <- the incumbent run_commands manager
      taskQualificationRequirement?, localQualificationContract? })   :616-621
  createVscodeExtraTools({ ... commandJobManager ... })  :624   <- tool surface built AFTER attach
```

```
attachTaskWorkLedgerForStartedSession()            .../task-work-ledger/session-host.ts
  registry.get(sessionId)                            :3759  <- already attached => reused, no second binding
  mode !== "act"                                     :3769  <- PLAN resolves no execution quantum
  settleSessionExecutionPolicy(sessionId)            :3798  <- the decision the config build bound
    ?? resolveEffectiveExecutionPolicy({providerId, modelId})
  resolveQualificationAuthority(policy, {            :3817
      producerComposed: input.qualificationExecutor !== undefined,
      taskRequirement: input.taskQualificationRequirement })
  restoredRequiresQualification / incompatible-refusal :3843-3880   <- fail closed
  openTWLEvidenceLocation({sessionId, sessionsDir, workspaceRoots}) :3910
  openTaskWorkLedgerBinding({                        :3928
      ..., completionPolicy, rootAssurance,
      qualificationRequirement: qualificationAuthority.requirement.requirement,
      /* NO executableVerification */ })
  qualificationExecutors.set(sessionId, ...)         :4005
  qualificationWorkspaceRoots.set(sessionId, ...)    :4008
  qualificationDemonstrations.set(sessionId, ...)    :4042  (experimental profile only)
  qualificationLocalContracts.set(sessionId, {check, requiredAssurance}) :4066
```

```
openTaskWorkLedgerBinding()                          .../task-work-ledger/session-host.ts:2048
  registry.set(sessionId, binding)                   :2061   <- THE single session binding
  build -> openTaskWorkLedgerForSession()             .../session-binding.ts:286
    executableVerification: options.executableVerification    :318
      -> TaskWorkLedgerCoordinator.open({... executableVerification ...})   .../coordinator.ts:573,673
```

```
composeTaskWorkLedgerBeforeTool(hooks)               .../before-tool-admission.ts:728
  beforeTool wrapper -> decideWorkPlaneAdmission({sessionId, toolName})
  baseBeforeTool runs FIRST; a denial is skip:true with a reason, never `stop`
  idempotent via `taskWorkLedgerBeforeToolComposed`
```

```
DOGFOOD_FEATURE_REGISTRY                            apps/vscode/src/sdk/dogfood-feature-profile.ts:363
  task-work-ledger-enablement             EXPLICIT_OPT_IN
  twl-executable-qualification            EXPLICIT_OPT_IN
  twl-executable-qualification-profile    EXPLICIT_OPT_IN
  twl-local-qualification-selection       DOGFOOD_DEFAULT_ON_QUALIFIED
  twl-local-qualification-dogfood-default DOGFOOD_DEFAULT_ON_QUALIFIED

## 3. The decisive gap (W0 result)

**The per-obligation executable verification authority is threaded through the
production composition but has no production supplier.**

Observed by searching the non-test runtime for the authority (the exact command
is the discriminator in §4):

| Location | Role |
| --- | --- |
| `contracts.ts:187` | the option exists on `TWLOpenOptions` |
| `session-binding.ts:102`, `:318` | forwarded verbatim to the coordinator |
| `coordinator.ts:244`, `:573`, `:673`, `:1369`, `:1672` | consumed |

There is **no** production assignment site. `attachTaskWorkLedgerForStartedSession`
constructs its `openTaskWorkLedgerBinding({...})` call at `session-host.ts:3928-3983`
and supplies `qualificationRequirement`, `completionPolicy`, `rootAssurance` and
`observationRoots` — but **not** `executableVerification`.

Consequences, stated precisely:

1. `coordinator.executableVerification === undefined` for every normal session.
2. An obligation committed with assurance `executable_verification` therefore
   has **no authorized executable route** in the product path; it fails closed
   (correct) but can never be settled (the product feature does not exist).
3. The **task-level** qualification machinery *is* provisioned (executor,
   workspace root, local contract registers at `:4005-4072`), which is why
   DEV-02/DEV-03 could qualify settlement on a task-level basis while
   ordinary-work admission (F1) and coordinator-authority loss (F2) stayed
   unqualified at the product level: the per-obligation authority those
   invariants govern was never composed.

This confirms the review's §2 conclusion from source: the remaining
unqualified behaviour is connected to the **missing product provisioning
seam**, not to a defect in the DEV-03 kernels.

## 4. The executable discriminator

```bash
cd apps/vscode
grep -rn "executableVerification" --include='*.ts' src/sdk src/extension.ts | grep -v '__tests__'
```

Current answer — three files, no supplier:

```
src/sdk/task-work-ledger/contracts.ts:187
src/sdk/task-work-ledger/session-binding.ts:102
src/sdk/task-work-ledger/session-binding.ts:318
src/sdk/task-work-ledger/coordinator.ts:244
src/sdk/task-work-ledger/coordinator.ts:573
src/sdk/task-work-ledger/coordinator.ts:673
src/sdk/task-work-ledger/coordinator.ts:1369
src/sdk/task-work-ledger/coordinator.ts:1672
```

After W1 the same command must additionally show the production composition
(the new provisioning module and its single call site in `session-host.ts`).
That is the discriminating observable: the presence of a runtime supplier, not
a test-local one.

## 5. The shortest connection (what W1 will do)

The host already possesses, at the identity boundary, every fact the authority
needs — it just never composes them:

| Authority input | Already present in production |
| --- | --- |
| `manager` (incumbent executor) | `qualificationExecutors.get(sessionId)` (`:4005`) |
| `workspaceRoot` | `qualificationWorkspaceRoots.get(sessionId)` (`:4008`) |
| authorized check | `qualificationLocalContracts.get(sessionId).check` (`:4066`) — a `declareAuthorizedLocalCheck` capability object, not a model value |

So W1 composes `TWLExecutableVerificationAuthority` from **those same registers**
and passes it into the **same** `openTaskWorkLedgerBinding` call. No second
coordinator, no second registry, no new session identity, no new execution
facility. The authority is an open-time option, so W1 resolves it from the
already-validated `input` values before the open, and the session registers are
populated afterwards exactly as today.

`checkFor(itemId)` must answer per obligation from the committed ledger state
(`binding.coordinator.model()`), never from a model argument: the authority is
constructed with a read-only accessor over the session's own committed model, so
a model turn cannot name a different check, a different workspace or a different
manager.

## 6. What W0 deliberately did not do

- No reconnaissance of unrelated EAC/typecheck surfaces (`F8` is an external
  gate owned by its own track).
- No new predicate family, no generalization of `checkFor`, no oracle-closure
  work (`F6` stays restricted to the initial profile).
- No production mutation — W0 is read-only, which is why its deliverable is this
  document plus the discriminator above.

  twl-work-plane-admission                DOGFOOD_DEFAULT_ON_QUALIFIED
```
