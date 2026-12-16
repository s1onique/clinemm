# 03 — Retirement decision (E9-DER-01)

```text
RETIREMENT_BOUNDARY=FULL
```

## Option selection

Option A (full retirement) is authorized because every condition it requires holds:

| Condition | Evidence |
| --- | --- |
| No meaningful effect execution is required | `EFFECT_EXECUTION_PATHS=ZERO_ESTABLISHED`; the flag had no runtime reader and no dispatcher/interpreter exists |
| No necessary effect-representation consumer remains | zero `.effects` property reads; zero `shadowOnlyEffect` call sites; all 22 reducer return paths returned the same sentinel |
| Reducer behaviour is conserved | 45 expected-value assertions in the update/explorer suites unchanged and still green |
| Shadow observation semantics are conserved | `model`, `projections`, `violations`, `event` untouched; only the never-read `effects` field removed |
| Verification strength is conserved | M8 (shadow non-authority) unchanged; M9 replaced by an equivalent-or-stronger structural witness |
| No public or persistent contract change is required | the `TaskState` namespace is documented `@internal` / `PROVISIONAL / INTERNAL-USE-ONLY`; no wire, trace, env, dogfood or setting surface referenced these members |

## Decision record

```text
DECISION_EVIDENCE=
  01-consumer-inventory.json
  02-necessity-and-ablation.json
  04-executable-results.json

REQUIRED_RETAINED_CONTRACTS=
  TaskModel / TaskMsg / taskUpdate transition semantics
  Selectors and projections
  Invariant library
  TaskShadowObservation { event, model, projections, violations }
  TaskStateShadow observation ownership (no authority)
  The @internal TaskState namespace itself (still the host's single import path)

REMOVAL_SCOPE=
  sdk/packages/agents/src/runtime/state/task-state/effects.ts (deleted)
  five speculative non-none TaskEffect variants
  EFFECT_EXECUTION_ENABLED
  noEffect() and the NO_EFFECTS sentinel
  UpdateResult (taskUpdate returns TaskModel)
  TaskShadowObservation.effects
  shadowOnlyEffect()
  stale barrel exports
  7 prose comments in apps/vscode that named the retired constant

EXCLUDED_SCOPE=
  E8 legacy writer retirement / TurnStateTracker migration
  General Elmization / TANC retirement
  Factory documentary simplification / APPVERIF naming
  Feature-profile redesign / historical presentation generators
  The E9 general-interpreter objective (superseded, not implemented)
```

## Historical disposition

```text
GENERAL_INTERPRETER_SUPERSEDED
DORMANT_EFFECT_ALGEBRA_RETIRED
```

The historical E9 general-interpreter objective is **superseded**: real effects are
owned by the SDK tool runtime, provider dispatch, the approval store, StateManager /
the persistence writer, the background-notify coordinator and the TWL kernel. This ACT
does not claim any of those successor capabilities were delivered by it, and it does
not rewrite HRE-02's frozen catalogues.
