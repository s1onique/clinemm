# ACT-CLINEMM-OPD-03-C5-PRODUCTION-E21-DURABLE-ELM-RECOVERY-AND-NATIVE-CURRENT-CLOSURE-01

Date: 2027-01-01
Disposition: **D2** — `OPD03_C5_BOUNDED_REPAIR_OR_FORMAL_EXECUTABLE_NATIVE_CURRENT_RESIDUAL`
REPAIR: **PARTIAL** (genuine pre-repair causal REDs executed; no production repair delivered)

## 1. Custody (rediscovered, not assumed)

| Fact | Value |
| --- | --- |
| Authorized root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` |
| Origin | `git@github.com:s1onique/clinemm.git` |
| HEAD | `a2a26ecfd8048a0d01cea1047a75a527c0bec57c` |
| Tree | `ceaa21fc40335b64f9d13e7dcb43ef537da0854a` |
| Tracked status at W0 | clean |
| Stashes | 0 |
| Worktrees | 1 (primary) |
| Operation markers | none (`MERGE_HEAD`/rebase absent; only a benign `AUTO_MERGE` ref) |

No reset, rebase or history rewrite was performed. Forbidden paths, protected
stashes and unrelated ACTs were not touched.

## 2. Toolchain (rediscovered by read-only probes)

| Tool | Path | Version |
| --- | --- | --- |
| Bun | `~/.bun/bin/bun` | 1.4.4 |
| Node | `/opt/homebrew/bin/node` | v26.0.0 |
| Dafny | `/run/current-system/sw/bin/dafny` -> `/nix/store/hjbzcay8rlj69la10j51x1yz37cipgnv-Dafny-4.11.0/bin/Dafny` | 4.11.0 |
| Z3 | `/nix/store/3zr28jvx0x53785am0q4v7xj6y09rprj-z3-4.16.0/bin/z3` | 4.16.0 |

No installation, no PATH-wide search, no devShell change. Dafny/Z3 were NOT
executed in this session (no formal work was reached), so no solver-identity
claim is made beyond the version probe above.

## 3. Work-plane allocation (actually committed, not advisory)

`task_work_ledger` (the actual session ledger, not the Leamas board) was
inspected at revision 3 (`currentItem: null`, mandatory outstanding `root`,
`repository-hygiene`, `extension-typecheck`). A fresh acyclic graph was
proposed and committed at revision 4 and the eligible repair item selected at
revision 5:

| Item | Depends on |
| --- | --- |
| `OPD03-C5-REPAIR` | none |
| `OPD03-C5-FORMAL` | `OPD03-C5-REPAIR` |
| `OPD03-C5-NATIVE` | `OPD03-C5-FORMAL` |
| `OPD03-C5-SEAL` | `OPD03-C5-NATIVE` |

`OPD03-C5-REPAIR` remained the active item through the session (re-selections at
revisions 15, 24, 33, 42, 52). No child depends on its own parent, the root
depends on nothing, and no self-referential receipt was created.

## 4. Executed evidence — genuine pre-repair causal REDs (P0-A / P0-B / P0-C)

Subject: the UNMODIFIED C4 tree at HEAD `a2a26ecf`.
Witness source: `red-witness.source.ts` (deliberately NOT committed into
`apps/vscode/src` — a permanently failing test must not be committed, and the
tracked baseline stays clean).
Raw output: `red-c5-p0abc.raw.log`; recorded exit: `red-c5-p0abc.exit` = `EXIT=1`.
Result: **5 failed / 5** — every witness RED.

### 4.1 P0-A — production composition supplies no owner-bound provider

```
C5_A_PRODUCTION_COMPOSITION {"productionSuppliesProvider":false,"coordinatorDeclaresOption":true}
```

The option is declared at `sdk-session-event-coordinator.ts:284` and consumed at
`:2022`, `:2038`, `:2059`; a repository-wide search shows it injected ONLY by 11
test files. The real composition at `SdkController.ts:4484` does not supply it.

### 4.2 P0-A — the committed fact is retained and still never observed

```
C5_A_UNOBSERVED {"turnAppliedStopRetained":true,
 "acceptedOccurrence":"run-opd03-c5-accepted-owner",
 "phaseWrites":[{"phase":"terminal_non_success",
   "writerId":"session-event-turn-complete-terminal-non-success",
   "terminalOutcome":{"kind":"terminal_non_success",
     "disposition":"internal_execution_error",
     "cause":"no_matching_applied_terminal",
     "occurrence":"run-opd03-c5-accepted-owner"}}],
 "finalPhase":"terminal_non_success",
 "reservationWrites":null}
```

The runtime's own committed applied-stop fact (an APPLIED
`completion_hold_dead_end`) IS retained after terminal ingress, the accepted
occurrence IS bound, and yet **no observation boundary ever consults it** and
**no reservation is written at all** (`reservationWrites: null`). The published
terminal is the fail-closed `internal_execution_error` /
`no_matching_applied_terminal` instead of the truthful `blocked` /
`completion_hold_dead_end` the fact establishes. This is the exact E21 defect:
the single bounded reconciliation is reported exhausted before any observation.

### 4.3 P0-B1 — the reservation is an unacknowledged cache write

```
C5_B1_DEBOUNCE {"stateManagerDebounceMs":500,"coordinatorDeadlineMs":250,
 "cacheUpdated":false,"durableAfterDeadline":false}
```

Verified against the REAL sources, not a fixture:
`StateManager.PERSISTENCE_DELAY_MS = 500`
(`apps/vscode/src/core/storage/StateManager.ts:85`),
`setGlobalStateBatch(updates: ...): void` (`:179`) — a cache write with no
acknowledgement channel — versus the coordinator's
`RECONCILIATION_DEADLINE_MS = 250` (`:1844`). The observation effect can
therefore outrun the durable write, and a fresh process sees nothing.

### 4.4 P0-B2 — `retiredCount > 0` poisons a genuinely fresh owner

```
C5_B2_POISON {"freshOwner":"run-opd03-c5-fresh-independent-owner",
 "finalPhase":"terminal_non_success",
 "cacheAfter":{"v":2,"retained":["run-opd03-c5-old-0", ... "run-opd03-c5-old-99"],"retiredCount":3}}
```

With the real v2 envelope the coordinator itself persists after an overflow, the
genuinely fresh, independently known owner
`run-opd03-c5-fresh-independent-owner` is refused: `retained` does NOT gain it.
`hasReconciliationAttempt` (`:1930`) returns `budget.retiredCount > 0` for every
absent key, so safety is bought with global denial rather than owner-local
monotonicity.

### 4.5 P0-C — TS reserves and schedules before the compiled Elm decision

```
C5_C_ORDER {"reservesInTs":true,"schedulesInTs":true,"consultsElmBeforeReserving":false}
```

`recordReconciliationAttempt` and `setTimeout` both run inside
`resolveAcceptedAppliedStop` (`:2029`, `:2037`) with NO
`resolveLifecycleDecisionForWriter` consulted first. The Elm input
`reconciliationAvailable` at `:1710` is a TS predecision
(`!(fault && reconciliation === "exhausted")`), and the effect
`case "admit_reconciliation"` (`:1792`) falls through to a no-op.

## 4.6 E21 ATOMICITY / NON-DELAY DISCRIMINATOR (ACT-authorised D3/D2 outcome for P0-A)

The ACT authorises exactly this artefact when bounded recon shows no legitimate
transient visibility opportunity exists in supported production paths:

> "If bounded recon proves no legitimate transient opportunity exists in
> supported production paths even after authorized minimal wiring, produce real
> atomicity/non-delay discriminator and D3 or D2 with specific contract
> amendment proposal."

Executed discriminator (committed at `249b07736`,
`apps/vscode/src/sdk/__tests__/opd03-c5-e21-atomicity-discriminator.test.ts`,
3 passed / 3):

```
E21_ATOMICITY_DISCRIMINATOR {"runtimeFactAssignments":1,
 "adapterSpreadsFactOntoTerminalEvent":true,
 "translatorReadsFactFromSameEvent":true,
 "translatorSlotWriters":1,
 "setTurnInterruptedCallSites":1}
```

What this establishes, from the REAL sources:

1. `sdk/packages/agents/src/agent-runtime.ts` assigns `result.appliedStop`
   **exactly once**, on the same `AgentRunResult` the adapter translates.
2. `runtime-event-adapter.ts` spreads **that same field** onto the ONE terminal
   `done` event (`...(result.appliedStop !== undefined ? { appliedStop: result.appliedStop } : {})`).
3. `message-translator.ts:3066-3071` reads the fact **from that same event**
   (`event.appliedStop`) and `setTurnInterrupted` is the **sole** production
   writer of the retained slot (`this.turnAppliedStop = interrupted ? appliedStop : undefined`,
   one writer, one call site).
4. The slot is cleared only at the next user-turn boundary, so it cannot be
   *delayed into* existence.

Therefore the committed applied-stop fact is either already present at terminal
ingress or never committed at all: there is **no** legitimate transport /
storage / retention delay, and the E21 premise ("transiently unavailable, later
visible through a real distinct observation boundary") has **no production
carrier** in the current producer/adapter/translator path.

Consequence: a positive E21 GREEN is NOT achievable by wiring a provider. The
C4 reconciliation machinery is vacuous in production — the RED at 4.2 shows the
real harm: with the fact retained, the coordinator publishes the fail-closed
`internal_execution_error` / `no_matching_applied_terminal` and writes no
reservation at all.

### Contract amendment proposal (specific)

The ACT's E21 requirement presupposes a delayed-visibility carrier that does
not exist. Amendment proposal, minimal and inside OPD-03:

- **A-1 (scope)**: Replace the E21 "transiently unavailable applied-stop fact"
  premise with the *actually reachable* gap: the applied-stop fact is atomic
  with the terminal event, so the reachable failure is (i) a terminal event
  that carries **no** fact (runtime committed none) and (ii) the turn-scoped
  slot being **cleared** before a deferred-Q5 / straggler evaluation runs.
  E21 should be redefined as: *the accepted owner's fact is destroyed by
  turn-boundary clearing between ingress and a deferred evaluation*, which IS a
  real production path.
- **A-2 (mechanism)**: Provide the retained fact an occurrence-keyed,
  authoritative committed store (populated at the same committing boundary as
  `result.appliedStop`) OR make the deferred routes carry the sighted fact on
  their marker (the C4 `carriedAppliedStop` pattern) for all writers, and prove
  it. Only then is a distinct observation boundary meaningful.
- **A-3 (admission order)**: Independent of A-1/A-2, the P0-C and P0-B findings
  stand unchanged and remain mandatory: Elm admission BEFORE reservation, an
  acknowledged durable commit, owner-local retirement and an absolute deadline.

Until this amendment is ruled on, P0-A is **not** repairable by provider wiring
alone, and E21 must not be counted as a vacuous PASS.

## 5. Honest limitations of this RED corpus

- P0-A is proved structurally (option absent from the real composition) and
  behaviourally (production-shaped composition never observes), **not** through
  a real `SdkController` instance: its constructor
  (`SdkController.ts:2872`) requires a full `ClineExtensionContext` and no test
  in the repository instantiates it.
- The W1 R3 roster is NOT fully executed: crash-before/after-ack, restart,
  clock regression, late callback, cancelled/superseded owner before read,
  stale result before commit, duplicate pending event, and malformed
  v1/v2/legacy codec cases were not run.
- The W1 R2 all-routes census (ordinary, done-with-no-report, deferred-Q5,
  straggler/containment, host control/restore) was not executed; P0-C is proved
  only at the ordinary route's decision site.
- No production repair was implemented, so no GREEN and no ablation exist.

## 6. Not executed

`E01`-`E26` frozen roster census: NOT EXECUTED.
Fresh Dafny verify/audit: NOT EXECUTED.
M01-M24 impact map and affected mutant campaign: NOT EXECUTED.
Common frozen roster compiled oracle <-> actual Elm/host correspondence: NOT EXECUTED.
Native C5 successor registration, selected campaign, independent acceptance,
literal strict `CURRENT`: NOT EXECUTED.
Host gates (`verify:repository-hygiene`, `check:elm-policy-kernels`,
`check-types`, contract scripts, dogfood conservation, lint): NOT EXECUTED.

## 7. Terminal digest (discovered values only)

```
OPD03_C5_DISPOSITION=OPD03_C5_BOUNDED_REPAIR_OR_FORMAL_EXECUTABLE_NATIVE_CURRENT_RESIDUAL
REPAIR=PARTIAL
ENTRY_ROOT_ORIGIN_BRANCH_HEAD_TREE_WORKTREE_STASH=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review git@github.com:s1onique/clinemm.git main a2a26ecfd8048a0d01cea1047a75a527c0bec57c ceaa21fc40335b64f9d13e7dcb43ef537da0854a 1 0
ACTUAL_ACYCLIC_TWL_ALLOCATION_SELECT_CURRENT_OWNER_RECEIPTS=propose_breakdown rev4; select OPD03-C5-REPAIR rev5; re-select rev15/24/33/42/52; checkpoint rev48
EFFECTIVE_BUN_NODE_ELM_DAFNY_Z3_PATH_VERSION_HASH_ENV_LOCK=~/.bun/bin/bun 1.4.4; /opt/homebrew/bin/node v26.0.0; dafny /nix/store/hjbzcay8rlj69la10j51x1yz37cipgnv-Dafny-4.11.0/bin/Dafny 4.11.0; z3 /nix/store/3zr28jvx0x53785am0q4v7xj6y09rprj-z3-4.16.0/bin/z3 4.16.0
R1_R2_R3_CAUSAL_REDS_GREEN_ABLATION_EXACT_COMMIT_HASHES=RED ONLY (5/5) on a2a26ecf; no GREEN; no ablation
TWL_POLICY_DELTA=NONE
DEDICATED_TESTBED=NONE
VSIX_ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
LIVE_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
PUSH=NONE
```

All remaining digest keys are `NOT_EXECUTED`.

No root qualification attestation is made. D2 is a truthful terminal report, not
a successful semantic attestation.

## 8. Exact reopen conditions

1. P0-A: wire a real owner-bound operational applied-stop provider at the
   `SdkController` composition (a genuine retained, occurrence-keyed committed
   fact - not a test map), then re-run `red-witness.source.ts` 4.1/4.2 to GREEN.
2. P0-B1: replace the `void` cache write with an acknowledged durable commit and
   fence the observation effect behind that acknowledgement; 4.3 to GREEN.
3. P0-B2: replace `retiredCount > 0` global denial with owner-local
   spent/retired identity authority; 4.4 to GREEN (old restorable must not
   renew, fresh owner must still be eligible).
4. P0-B3: persist and validate the absolute deadline before reservation, before
   the observation and before commit; add explicit-clock expiry/rollback cases.
5. P0-C: route the recovery decision through the compiled Elm closed
   lifecycle/effect and execute `admit_reconciliation` after a confirmed durable
   reservation; 4.5 to GREEN; extend to the deferred-Q5 and straggler routes.
6. Complete the W1 R3/R2 rosters, then W2d (E01-E26 census), W3 (formal +
   affected mutants + compiled correspondence) and W4 (native acceptance).
