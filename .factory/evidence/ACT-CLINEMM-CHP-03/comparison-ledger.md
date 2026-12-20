# W3 — side-by-side property ledger at the active comparison pins

Pins: ClineMM 2767b0f3797b2278df961dd3edd9eeefcbe8f62c / 1709f3ccda1f3d06c13c1dfe2dce2ecab3a4b71a;
OpenCode v2.6.6 bd15a6c20e7fc1af357e209f5627f184e644c40c / 2ecf21f6f88ff20ee383e342f582af77cd90c9a2.
Evidence class for every row of this ACT: STATIC_PRODUCTION_PATH (source, exact pins). No executed claim.
Executed status of every W2 case: NOT_EXECUTED (see case-manifest.json).

## CHP03-A — completion and verified-execution authority

| Side | Production seam (pin) | Observable contract (source) | Executed? |
| --- | --- | --- | --- |
| ClineMM | task-work-ledger activation-policy.ts (executable-qualification mandate resolver), executable-qualification-predicate.ts / -consumer.ts, committed-subject-qualification.ts, TWL coordinator + Elm kernel, dogfood registry twl-executable-qualification (DOGFOOD_DEFAULT_ON_QUALIFIED) | a mandatory obligation is qualified only by a host-verified executable check result; a model statement is not executable evidence; a mandatory obligation that cannot be provisioned refuses activation rather than silently downgrading | NOT_EXECUTED |
| OpenCode | packages/core/src/session/execution.ts and session/message terminal consumers | no host-verifiable engineering qualification requirement or model-attestation/executable-evidence split found in the declared perimeter; a turn ends when the model and its tools end (scoped absence, not a failed trial) | NOT_EXECUTED |

Comparator scope: the stronger mandatory-host-obligation contract is UNILATERAL (ClineMM). No artificial mandatory
obligation was added to OpenCode. NOT_COMPARABLE for that stronger contract; the OpenCode native session-terminal
contract is a divergent-semantics control, not an "unsuccessful ClineMM contract".

## CHP03-B — durable admission, recovery and settlement vs delivery

| Side | Production seam (pin) | Observable contract (source) | Executed? |
| --- | --- | --- | --- |
| ClineMM | durable-job-lifecycle-store / session persistence, HAA-02 exact-bound production/fixture receipts, notification decision/settlement/dispatch path, cm.background.elm | durable admission and job lifecycle retained facts; settlement and delivery are distinct dimensions with their own acknowledgement/readback | NOT_EXECUTED |
| OpenCode | session store / session run coordinator / recovery + background result delivery | native session store semantics; text-history persistence is NOT durable execution claim | NOT_EXECUTED |

## CHP03-C — managed configuration and provider-selection authority

| Side | Production seam (pin) | Observable contract (source) | Executed? |
| --- | --- | --- | --- |
| OpenCode | managed-policy.ts (provider.use decision allow/deny), config/normalize.ts (legacy enabled/disabled_providers -> provider.use), config/discovery.ts (config default), config/plugin/policy.ts blob 7fccd1e3f2b88f2dd7d1be4a673a4a31ce7de363 | effective provider-selection effect = denied provider removed from the effective registry inside ctx.provider.transform (providers.remove(record.provider.id)); logDebug only; no per-inference refusal exception asserted (W0-P1) | NOT_EXECUTED |
| ClineMM | sdk/packages/core/src/remote-config/integration.ts, apps/cli/src/utils/enterprise.ts, apps/vscode/src/core/storage/remote-config/sdk-refresh.ts | remote-config/settings merge surface; NO source-defined provider availability/operation-authorisation policy at the active pin (bounded negative search); provider availability = user configuration + credential availability | NOT_EXECUTED |

## Shared vs divergent vs unilateral vs untested

- SHARED contract surface: "a denial removes a provider from what is selectable" (both sides describe a provider-selection decision surface).
- CLINEMM-SPECIFIC: mandatory host-verified executable completion obligation; durable admission + separate settlement/delivery dimensions (static scope only here).
- OPENCODE-SPECIFIC: managed provider.use / integration.use policy evaluated inside managed policy and applied by registry removal (static scope only here).
- DIVERGENT SEMANTICS: OpenCode session-terminal semantics vs ClineMM host-qualified completion; OpenCode managed-policy authority vs ClineMM configuration/credential availability.
- UNTESTED: all 9 W2 cases (both sides); ordinary production invocation of the gated BRQ relative route (UNKNOWN/UNQUALIFIED).

No parity percentage is computed. Evidence of an absent counterpart is a scoped STATIC result, never TEST_FAILED.
