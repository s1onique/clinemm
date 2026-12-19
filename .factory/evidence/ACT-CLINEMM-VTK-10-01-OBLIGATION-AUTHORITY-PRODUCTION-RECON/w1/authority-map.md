# W1 — OPERATIVE ELIGIBILITY AUTHORITY MAP

## The answer (one line)

The operative eligibility decision is made by the **compiled Elm TWL kernel**,
specifically the pure declaration closure

```
Transition.elm  eligibilityRefusal : Model -> WorkItem -> Maybe EligibilityRefusal   (line 436)
  + isOpen (Transition.elm:397)  + isEligible (Transition.elm:455)
  + Domain.elm unresolvedDependencies (1291) / dependenciesSatisfied (1277)
  + Domain.elm hasTerminalDisposition (1096) / applicabilityApplies (1113)
  + Domain.elm findItem
```

It is **NOT TypeScript**. Every TypeScript predicate over the same facts is a
**proxy** (declared as such in source) whose result only shapes guidance /
advisory, never a committed transition.

## Leg 1 — obligation creation / identity

| item | value |
| --- | --- |
| file | `apps/vscode/elm/task-work-ledger/src/Transition.elm` |
| declarations | `initialize` (~686), `rootItem` (~470, itemId = `"root"`), `buildItem` (504), `buildChild` (~540), `breakdown` (~928) |
| input | `InitPayload.items: List ItemSpec` / `BreakdownPayload` |
| identity | `itemId : String`; canonical root id is literally `"root"` |
| admission rules | `validateSpecs` (568) → `DuplicateItemId`, `SelfDependency`, `UnknownItem(dep)`, `CyclicDependency` (`cycleViolation` → `reachableFrom`), `AssuranceRequirementNotAdmissible`, `BreakdownTooLarge` |
| dependency edges | `buildItem`: `dependencies = spec.dependencies` (508); wire origin `contracts.ts specToWire` (503) |
| snapshot invariant | `contracts.ts snapshotValid` (692): every dependency id must exist in `itemIds` |

`Domain.wouldCreateCycle` (1339) exists but is **not called by Transition.elm**;
`cycleViolation` uses `reachableFrom` directly (675).

## Leg 2 — authoritative dependency and status facts

| fact | declaration | vocabulary |
| --- | --- | --- |
| item state | `Domain.WorkState` (205) | `Pending · InProgress · Blocked · AwaitingVerification · Verified · Attested · Decomposed · Withdrawn` (wire snake_case via `workStateName`) |
| terminal disposition | `Domain.hasTerminalDisposition` (1096) | **`Verified | Attested | Withdrawn`** — `Decomposed` is NOT terminal |
| applicability | `Domain.applicabilityApplies` (1113) | `qualificationApplicability == Applicable` |
| dependency satisfaction | `Domain.unresolvedDependencies` (1291) / `dependenciesSatisfied` (1277) | dep `d` satisfied iff `findItem d` is `Just x` AND `hasTerminalDisposition x.state` AND `applicabilityApplies x`; a **missing** id ⇒ UNRESOLVED (1299-1300 → `True`) |
| blocker fact | `item.blockers` | `Blocked && blockers /= []` refuses; `Blocked` with empty blockers does NOT |
| ledger suspension | `model.suspended` | global input, refuses every item |
| applicability mutation | `invalidateQualificationEvidence` (235) → `NotApplicable reason`; restored by `consumeVerification` `VerdictVerified` (~1798) | |

## Leg 3 — the eligibility decision (SOURCE OF TRUTH)

`Transition.elm:436-452`

```elm
eligibilityRefusal : Model -> WorkItem -> Maybe EligibilityRefusal
eligibilityRefusal m item =
    if m.suspended then Just RefusedSuspended
    else if not (isOpen item.state) then Just RefusedClosedState
    else if item.state == Blocked && not (List.isEmpty item.blockers) then Just RefusedBlocked
    else if not (List.isEmpty (unresolvedDependencies m item.dependencies)) then Just RefusedDependency
    else Nothing
```

`isOpen` = `Pending | InProgress | Blocked | AwaitingVerification`;
`isEligible m item = eligibilityRefusal m item == Nothing`.
Output vocabulary: `Maybe EligibilityRefusal` with the four constructors above;
`Nothing` = eligible. Decision ownership: the kernel; **no second authority in
the kernel or the TS host** (Transition.elm:426-434).

## Leg 4 — selection consumer

| consumer | declaration | how it reaches the decision |
| --- | --- | --- |
| `selectItem` | `Transition.elm:1042` | `eligibilityRefusal` at 1053; maps `RefusedBlocked`/`RefusedDependency` → `Err (UnresolvedBlockers itemId)`; `RefusedSuspended`/`RefusedClosedState` → `Err (ItemNotEligible itemId)`; `Nothing` → active-slot check (`DuplicateActiveExecution`) then commit; unknown id → `UnknownItem` |
| `breakdown` ownership handoff | `Transition.elm:~1013` | `isEligible withChildren child` over `descendantIds` (the same predicate) |
| host caller | `coordinator.ts:833 selectItem(itemId)` → `run({ tag: "select_item", itemId })` | `coordinator.ts:540` loads the kernel via `elm-bridge.ts:268 loadTaskWorkLedgerKernel` under `kernel-integrity.ts validateTaskWorkLedgerKernelIntegrity` (artifact digest + build-input freshness + protocol `clinemm.task-work-ledger.protocol.v2` + authority capabilities) |
| compiled artifact | `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js` (230399 B, sha256 `3df8edf8…` = build.json artifactDigest = .sha256 sidecar) | compiled from `src/{Domain,Transition,Codec,Main}.elm` (sha256 sidecars = build.json materialInputs) |

Violation labels (`Codec.elm violationLabel`): `unknown_item:<id>`,
`unresolved_blockers:<id>`, `item_not_eligible:<id>`,
`duplicate_active_execution:<id>`, `self_dependency:<id>`,
`cyclic_dependency:<id>`, `stale_revision:<e>:<a>`, …

## Leg 5 — admission / advancement consumers (neighbouring, NOT folded in)

| consumer | file:decl | reads |
| --- | --- | --- |
| work-plane admission | `before-tool-admission.ts:607 decideWorkPlaneAdmission` | `probeTwlEligibleWork(committed)` (378) — a PROXY, denial guidance only |
| eligible-work probe | `before-tool-admission.ts:378 probeTwlEligibleWork` | returns `eligible_work_exists | all_obligations_settled | outstanding_but_none_eligible | ledger_suspended | unknown`; declared PROXY at 296-366 |
| allocation advisory | `allocation-advisory.ts:331 advisoryCandidateFor` | mirrors `eligibilityRefusal`; explicit limitation set `TWL_ALLOCATION_ELIGIBILITY_PROXY_LIMITATIONS` |
| continuation selector | `session-host.ts:5335 eligible` / `selectContinuationTarget` (~5498) | mirror; documented as "not an admission" |
| tool guidance | `ledger-tool.ts:1422` | reads the probe for `nextStep` text only |

## Explicit answers to the W1 questions

1. **Declaration closure of the operative decision** — `Transition.eligibilityRefusal`
   + `isOpen` + `isEligible` + `Domain.unresolvedDependencies` /
   `dependenciesSatisfied` / `hasTerminalDisposition` / `applicabilityApplies` /
   `findItem`.
2. **Dependency edges and satisfaction states** — edges from
   `ItemSpec.dependencies` at `initialize`/`breakdown`/`decompose` (`buildItem`
   508); satisfaction is COMPUTED, not stored: `hasTerminalDisposition(state) &&
   applicabilityApplies(item)` over the depended-on item.
3. **Accessible predicate class** — PROXY. `probeTwlEligibleWork` and
   `advisoryCandidateFor` only shape guidance/advisory. The only authority is
   the compiled Elm kernel decision consumed by `coordinator.selectItem`.
4. **Stale / conflicting / unavailable facts** — `qualificationApplicability =
   NotApplicable reason` (a Verified item stops satisfying dependents);
   `pendingRequestRevision`; `receipts[].verdict` ∈ `verified | unverified |
   unavailable`; missing item ⇒ unresolved dependency (Domain 1299);
   `snapshot.suspended`. Interpretation owned by the kernel.
5. **Input domain** — a committed `Model` (snapshot) for one `WorkItem`;
   model-relative, depends on `model.suspended` (so not a function of the item
   alone).
6. **Selection/ranking and execution admission** — downstream: `selectItem`
   adds active-slot + revision checks; admission gate/advisory separate.

## Routes distinguished

| route | active production? | note |
| --- | --- | --- |
| Elm kernel `eligibilityRefusal` via `coordinator.selectItem` → `select_item` | YES — THE AUTHORITY | exercised in w3 |
| Elm kernel `isEligible` in `breakdown` handoff | YES | same predicate |
| `probeTwlEligibleWork` | YES (guidance) | PROXY |
| `advisoryCandidateFor` | YES (advisory) | PROXY |
| `session-host.selectContinuationTarget` | YES (selector) | mirror; not the decision |
| Elm-native unit suite `tests/TaskWorkLedgerTest.elm` | test-only | NOT EXECUTED (elm-test absent) |
| `.leamas` factory ledger | out of scope | separate ledger; not the TWL eligibility authority |
