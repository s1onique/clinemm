# 32 - Current authority map (HRE-02 W3)

14 logical authority domains were inspected at ENTRY_HEAD. Each component was
assigned a ROLE from source evidence, not from its name or its import graph.

| Domain | Decision owner | Role | Finding |
|---|---|---|---|
| task_progression | SdkSessionEventCoordinator | CANONICAL_DECISION_AUTHORITY | SINGLE_CANONICAL_AUTHORITY |
| task_completion | SdkSessionEventCoordinator | CANONICAL_DECISION_AUTHORITY | LEGITIMATE_LAYERED_AUTHORITY |
| obligation_selection | TWL kernel | CANONICAL_DECISION_AUTHORITY | SINGLE_CANONICAL_AUTHORITY |
| obligation_settlement | TWL settle transition | CANONICAL_STATE_WRITER | SINGLE_CANONICAL_AUTHORITY |
| application_verification | TWL host verification | VERIFICATION_ORACLE | LEGITIMATE_INDEPENDENT_VERIFICATION |
| background_observation | notify coordinator | OBSERVATION_PRODUCER | SINGLE_CANONICAL_AUTHORITY |
| background_completion_consumption | Controller | OBSERVATION_CONSUMER | LEGITIMATE_LAYERED_AUTHORITY |
| completion_publication | presentation authority | PRESENTATION_ADAPTER | LEGITIMATE_PROJECTION |
| transcript_hydration | task history | PERSISTENCE_ADAPTER | LEGITIMATE_PROJECTION |
| host_command_authorization | host mode | POLICY_INPUT_PROVIDER | LEGITIMATE_LAYERED_AUTHORITY |
| approval_policy | auto-approval | CANONICAL_DECISION_AUTHORITY | LEGITIMATE_LAYERED_AUTHORITY |
| effect_execution | tool runtime | CANONICAL_EFFECT_EXECUTOR | REDUNDANT_AUTHORITY_CANDIDATE |
| feature_activation | profile resolver | CANONICAL_DECISION_AUTHORITY | SINGLE_CANONICAL_AUTHORITY |
| evidence_validity | leamas CLI | VERIFICATION_ORACLE | LEGITIMATE_INDEPENDENT_VERIFICATION |

## Why overlap is not redundancy

- `task_completion` is a LAYERED authority: the Elm kernel decides, the deferred
  barrier defers, and the session coordinator publishes. Three components, three
  distinct logical decisions, one chain. Not redundant.
- `application_verification` is INDEPENDENT VERIFICATION: the host check is a
  different oracle from the model's own account. Removing it would trade a real
  invariant for convenience.
- `completion_publication` and `transcript_hydration` are PROJECTIONS of state
  owned elsewhere. They are allowed to duplicate information because they do not
  claim the decision.
- Only `effect_execution` produced a REDUNDANT_AUTHORITY_CANDIDATE: the Elm effect
  algebra exists with `EFFECT_EXECUTION_ENABLED = false`, so two effect vocabularies
  exist while only one can execute.

## Legitimate defence in depth that must NOT be simplified

1. Host policy decision vs sandbox enforcement (Darwin Seatbelt).
2. TWL obligation settlement vs independent host verification receipt.
3. Dogfood profile activation vs a mechanism's own qualified operating mode.
