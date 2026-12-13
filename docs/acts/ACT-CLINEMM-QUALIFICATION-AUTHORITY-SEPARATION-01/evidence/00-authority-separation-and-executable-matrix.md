# QAS-01 / 00 — Authority separation and the executable matrix

ACT: `ACT-CLINEMM-QUALIFICATION-AUTHORITY-SEPARATION-01`
Repository: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
Entry HEAD: `21ce48efeea3f80361ea1dad48d0edf3c91e3310` (branch `main`)

## W0 — The conflation, as actually implemented

DQDA-01 reported that ONE bit carried TWO independent propositions. Source
inspection of the current tree confirms it exactly.

`apps/vscode/src/sdk/task-work-ledger/activation-policy.ts`

| Symbol | Actual role before QAS-01 |
| --- | --- |
| `readExecutableQualificationEnvironmentOverride` | tri-state read of `CLINEMM_TWL_EXECUTABLE_QUALIFICATION` |
| `EffectiveExecutionPolicy.executableQualification` | **both** "capability available" **and** "every affected task is mandatory" |
| `isQualificationAdmissionIncompatible(policy)` | `executableQualification.enabled && !taskWorkLedger.enabled` |
| `resolveExecutableQualificationProfile` | profile identity (`none` \| `experimental-demonstration`) — a separate channel already |

### Actual readers of `executableQualification.enabled` (production, pre-QAS-01)

| Consumer | Needs | Pre-QAS-01 truth |
| --- | --- | --- |
| `session-host.ts` attach seam (task requirement writer A) | task requirement | read capability as requirement |
| `cline-session-factory.ts` (task requirement writer B) | task requirement | read capability as requirement |
| `session-host.ts` demonstration binding | requirement + profile | required capability as requirement |
| `isQualificationAdmissionIncompatible` | task requirement | refused ordinary tasks on an unused capability |

### Actual task-initiation seam

`attachTaskWorkLedgerForStartedSession` (called by `vscode-session-host.ts`,
which composes `qualificationExecutor: commandJobManager`) is the ONLY
independently reachable production requirement writer. The
`cline-session-factory.ts` writer is the pre-identity seam (`R2` exclusion
decision) and creates the same committed requirement shape. Both now consume
`resolveQualificationAuthority`.

### Existing committed representation was SUFFICIENT

`apps/vscode/src/sdk/task-work-ledger/contracts.ts` already carried

```ts
TWL_QUALIFICATION_NONE = "none"
TWL_QUALIFICATION_EXECUTABLE_REQUIRED = "executable_qualification_required"
```

and the Elm kernel already encodes/decodes both, so

`ELM_KERNEL_SOURCE_DELTA=NONE`

No new Elm state, no codec migration, no second completion authority.

## W2 — The smallest correction

Two separated decisions now exist in the incumbent resolver:

```ts
resolveQualificationCapability(policy, host)       -> QualificationCapabilityAvailability
resolveTaskQualificationRequirement(policy, host)  -> TaskQualificationRequirementSetting
resolveQualificationAuthority(policy, host)        -> { capability, requirement }   // the ONE shared decision
```

`HostQualificationComposition` is the trusted host input:

- `producerComposed` — the host composed the authorized producer facility
  (the incumbent `CommandJobManager` route). Capability fact only.
- `taskRequirement` — the host's task-level decision
  (`executable_qualification_required`).

`EffectiveExecutionPolicy` gained `taskQualificationRequirement`; the
overloaded `executableQualification` is now documented and consumed as the
operator's own REQUEST/capability channel.

## W0.4 — Frozen precedence (executable decision matrix)

Capability availability:

1. explicit operator disablement (`=0`) → `unavailable(operator_disabled)`
2. explicit operator mandate (`=1`) → `available(operator_requirement)`
3. authorized producer composition → `available(authorized_producer)`
4. otherwise → `unavailable(no_authorized_producer)`

Task qualification requirement:

1. explicit operator mandate (`=1`) → `required(operator_requirement)` —
   session-wide, cannot be weakened by an ordinary task classification
2. trusted host task authorization → `required(host_task_authorization)`
3. otherwise → `none(legacy_default)`

Admission compatibility (corrected):

```text
no mandatory requirement           -> ordinary admission preserved
mandatory requirement, no ledger   -> truthful refusal (executable_qualification_requires_twl)
capability available, no requirement -> NO admission effect at all
```
