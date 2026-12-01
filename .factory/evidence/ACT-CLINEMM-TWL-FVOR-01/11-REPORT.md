# ACT-CLINEMM-TWL-FVOR-01 — bounded qualification addendum (Q1/Q2/Q3)

PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
AUTHORITY: native FWL (`LEDGER_AUTHORITATIVE`)
ENTRY_HEAD: `e32fead29019767d2685e952abcfb0a4782a43a2`

TERMINAL DISPOSITION: **`PASS_OBSERVATION_IDENTITY_CONSERVED_AND_MULTI_RUN_RECOVERY_QUALIFIED`**

The accepted three-ordering correction is PRESERVED. The Elm kernel, the
scheduling architecture, verification admissibility and completion authority are
NOT reopened: **no Elm file and no transition changed** (`10-source-identity.txt`).

## Q1 — Observation identity conservation

### The actual delivery contract (inspected, not assumed)

| Producer / transport | Fact | Consequence |
|---|---|---|
| `AgentRuntime.execute()` (`sdk/packages/agents/src/agent-runtime.ts:4665`) | `this.state.iteration += 1` immediately precedes ONE `turn-started` emit per iteration | the PRODUCER is exactly-once per `(runId, iteration)` |
| `AgentRuntime.emit()` (`:10352`) | fans out to EVERY listener in `this.listeners` (a `Set`) | delivery is exactly-once **per listener** |
| `LocalRuntimeHost.subscribeRuntimeEvents()` (`sdk/packages/core/src/runtime/host/local-runtime-host.ts:2926`) | attaches one listener per ACTIVE SESSION per subscription call | two live subscriptions for one session deliver the same event twice |
| `subscribeRuntimeEventsThroughProxy` → `subscribeCanonicalRuntimeEventsToShadow` (`apps/vscode/src/sdk/canonical-event-subscription.ts:67`) | each subscription calls `feedTaskWorkLedgerRuntimeRound` | TWL's consumer is one listener; its bookkeeping (`schedulingStates`) is module-level and keyed by SESSION, so both deliveries reach the SAME state |

**Established:** the same `runId`/`iteration` observation CAN reach TWL more than
once. The mechanism is stated in the executable control
(`02-q1-red-observation-identity.txt`, first test): one produced event, two
subscriptions, two deliveries of the identical identity string.

### The defect (reproduced at ENTRY_HEAD)

`ensureInitialSchedulingOwner` advanced `ownerlessTurns` once per DELIVERY. After
the accepted correction that counter no longer contained a run ordinal, but it
also contained no observation identity, so a re-delivered turn consumed grace
that no ordinary turn elapsed. Reproduced against the ENTRY_HEAD implementation
(sha256 `1125320c…`) with only the new discriminator added:

```
× Q1 Arm A — re-delivering one turn-started cannot elapse the bounded grace
  AssertionError: expected [ null, null, null, 'm1' ] to deeply equal [ null, null, null, null ]
1 failed | 4 passed
```

Four deliveries of ONE ownerless turn elapsed the whole grace and the host
continued an owner after a single real turn. The three remaining arms and the
delivery-contract control were GREEN, so the defect is isolated to identity
conservation and not to grace counting in general.

### The bounded correction (one place, at the existing consumption boundary)

`session-host.ts`:

- `TWLSchedulingState.ownerlessObservations: Set<string>` — the identities already
  counted by the CURRENT ownerless boundary;
- `ensureInitialSchedulingOwner(..., runId?)` refuses to count an identity it has
  already counted for that boundary (`(runId, iteration)` — the SAME pair
  `roundIdentity` already uses for the round charge);
- the set is cleared wherever `ownerlessTurns` is reset (`observeCommittedOwnership`,
  the "nothing eligible" reset, `establishActivationBaseline`) and once the ONE
  permitted automatic attempt for the boundary has been made — so it is bounded
  by construction (`grace + 1` identities, then dropped), in memory only,
  never persisted, never consulted by the kernel;
- `feedTaskWorkLedgerRuntimeRound` passes its `runId` through. Without a run
  identity there is no identity to conserve, so a caller that cannot supply one
  keeps byte-identical behaviour.

No new scheduler, no durable state subsystem, no second reducer, no change to the
grace constant, to the one-attempt rule, to the quantum limit or to any kernel
transition.

### The four required checks (all GREEN — `03-q1-green-observation-identity.txt`)

| Arm | Property | Result |
|---|---|---|
| A | repeated observation of the same ownerless turn consumes NO additional grace (and the grace still elapses on distinct turns) | ✓ |
| B | distinct turns across different runs consume grace normally (3 inside, 4th continues) | ✓ |
| C | same-run replay adds NO durable charge (replay accepted, `quantumAdvanced:false`, revision unmoved, one charged id) | ✓ |
| D | the same iteration in two different runs is independently chargeable (1 → 2 rounds, two distinct ids) | ✓ |

### Ablation — only the run-identity correction reverted

`roundIdentity()` was returned to the pre-correction identity string and nothing
else was changed (`04-q1-ablation-run-identity-only.txt`):

```
✓ Arm A   ✓ Arm B   ✓ Arm C   × Arm D   (expected 1 to be 2)
1 failed | 4 passed
```

Exactly the cross-run independent-charge discriminator goes RED, so the third
defect is established INDEPENDENTLY of the other two repairs, and the new
observation-identity correction does not stand in for it.


## Q2 — Actual connected multi-run recovery

Extended the EXISTING connected witness
`twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts` (real
`buildSessionConfig` → real `SessionRuntime` → real `AgentRuntime` → real
`LocalRuntimeHost` → real Elm kernel → real durable sidecar). No runtime class was
substituted; the only substitutes remain the scripted model transport and the
simulated approval decision the ACT already authorized.

Two changes were needed to make the run identity the RUNTIME's own:

1. the harness subscription now feeds `event.snapshot.runId` — exactly what
   `canonical-event-subscription.ts:141` passes in production;
2. an `onTurnStarted` observation hook lets the witness count ordinary ownerless
   turns without inventing a turn ordinal.

The new witness (`recovers ownership across TWO ordinary runtime runs and
completes the same durable task`) exercises, in one scenario:

- **run 1**: decompose → a REAL artifact that does not satisfy the
  machine-checkable condition → a REAL host verification answering `unverified` →
  the model stops selecting; run 1 is interrupted after TWO ordinary ownerless
  turns (deliberately less than the three-turn grace);
- **run 2** (an ordinary follow-up `runTurn`, its OWN runtime-generated run id):
  the grace elapses ACROSS the run boundary → the host's bounded continuation
  establishes the owner → the `unverified` receipt is conserved → the ACTIVE
  OBJECTIVE reaches the provider-bound request → accounting resumes on the
  recovered quantum with a round identity carrying the SECOND RUN's id → the
  corrected artifact is really verified → the semantic children and root are
  attested → the ledger reaches its own terminal disposition.

Asserted (all GREEN, `06-connected-bridge-witnesses.txt`):

| Assertion | Evidence |
|---|---|
| the actual runtime terminal result | `finishReason === "completed"` |
| the host's continuation really happened and was announced | `sawContinuationNotice === true` |
| the objective actually reached a provider-bound request | `/\[TWL ACTIVE OBJECTIVE\][\s\S]*Active item: impl/` over `ScriptedModel.requests` |
| resumed accounting, keyed by the second run's own id | a charged round id contains `:run:<run2Id>:` |
| both receipts conserved, no substitution/duplication | `["unverified","verified"]` |
| terminal completion | `status.kind === "terminal"`, `disposition === "completed"` |
| durable agreement | sidecar `revision` === ledger revision, terminal, `impl` verified |

## Q3 — Gates

The pre-existing `TS2352` at
`twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts:730`
(`Conversion of type 'readonly AgentMessage[]' to type '{…}[]'`) was corrected IN
SOURCE: the canonical `readonly AgentMessage[]` type is used directly and each
part is narrowed by its discriminant (`part.type === "text" ? part.text : ""`).

The diagnostic baseline was **NOT** refreshed to hide it: the baseline file is
byte-identical to ENTRY_HEAD (5 entries, no diff), and the wrapper now reports
`OK — 5 diagnostic(s) match the frozen baseline`. Before this ACT the same
wrapper exited 1 on that added diagnostic.

| Gate | Result |
|---|---|
| Q1 discriminator (5 arms) | 5/5 GREEN |
| Q1 RED probe at ENTRY_HEAD | 1 failed / 4 passed (defect reproduced) |
| Q1 ablation (run-identity only) | exactly Arm D RED |
| TWL suites (base config) | 25 files, 250/250 GREEN |
| Connected bridge witnesses | 2 files, 9/9 GREEN (includes the new multi-run witness) |
| `bun run check-types` | exit 0 |
| `bun run check-types:c2-4-c-bridge` | exit 0, exact baseline match (no refresh) |
| biome check (touched files) | clean |

## Source identity bound by this ACT

| File | Role | sha256 |
|---|---|---|
| `apps/vscode/src/sdk/task-work-ledger/session-host.ts` | the bounded correction | `19257b4510a77050f3702c1fb59b82deefc5eb3eae22252f7082dba91e75357b` |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.fvor01.observation-identity.test.ts` | Q1 discriminator (new) | `c023909bdde28ab86dedb31f3d60639e453c6fe1f30ed217601871f3478101d0` |
| `apps/vscode/src/sdk/__tests__/twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts` | Q2 witness extension + Q3 correction | `71be7a2dff3fc09c8dda9432467c209df48b7bdc63adec132f5b828b8fd68672` |

## Conservation

Preserved: the Elm kernel (no file changed), the quantum, the eight-round limit,
`TWL_SCHEDULING_GRACE_TURNS = 3`, the one-attempt-per-boundary rule,
`selectContinuationTarget`, the scheduling-notice contract, the active-objective
projection, the completion gate, the sidecar snapshot store, the delivery
contract in `canonical-event-subscription.ts` (unchanged), and the frozen
diagnostic baseline.

Not done, deliberately: no second scheduler, no new lifecycle state, no durable
identity store, no revision-meaning change, no quantum-limit change, no automatic
attestation, no obligation withdrawal, no forced sibling selection, no swallowed
verification failure, no provider-request-as-round equivalence, no prompt text as
a substitute for recovery, no filesystem-authority broadening, no extra model
invocations beyond ordinary execution.

## Interpretation limits

Evidence class is **SYNTHETIC_REAL / REAL_PRODUCTION_SEAM**, not installed-VSIX
LIVE qualification. Q2 proves recovery across two ordinary runtime runs on real
production classes with the runtime's own run identities; it does not observe the
provider wire and makes **no live-model adherence claim**. The fact that two live
subscriptions can share one session is established from the transport contract
and exercised executably, not by a live multi-surface capture.

**REC-06 acceptance remains PENDING until LIVE dogfood.** No further review cycle
is claimed; packaging qualification proceeds on the closed, independent
evidence-location identity P0.
