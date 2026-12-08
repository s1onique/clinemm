# ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 — REPORT

**ENTRY_HEAD:** `d49b9f6c0c962f318362f2cd9b3b5e433e09f402`
**ENTRY_TREE:** `7c7a50dea48b1c288f303a4455e6f9bd918f80ce`
**PRIMARY_DISPOSITION:** `TWL_DEPENDENCY_SETTLEMENT_RECOVERY_SOURCE_QUALIFIED`
**HISTORICAL_CAUSALITY:** `HISTORICAL_CAUSE_UNPROVEN`
**LIVE_QUALIFICATION:** `NOT_EXECUTED`

> **CORRECTION-01** (ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-01)
> corrected the EVIDENCE BOUNDARY of the delivered witnesses and the
> decomposed-parent guidance contract. The delivered witnesses were KERNEL
> RECEIPT-CONSUMPTION witnesses whose verdict was SUPPLIED BY THE TEST; the
> authoritative host derivation is now qualified separately, at the real
> model-facing `request_verification` operation, where the verdict is derived by
> the host and never supplied. Two decomposed-parent guidance defects were
> corrected (section 2). The V30 witness was completed with the exact
> outstanding-count, root-disposition, completion-evaluation and terminal-status
> assertions, and reclassified as SCRIPTED PRODUCTION-SEAM SETTLEMENT
> REACHABILITY. Full detail: section 2 and `evidence/qualification.md` section
> 1.1. `HISTORICAL_CAUSALITY` remains `HISTORICAL_CAUSE_UNPROVEN` and
> `LIVE_QUALIFICATION` remains `NOT_EXECUTED`.

---

## 1. The headline

The motivating incident was diagnosed against its own retained archive and
reproduced against current source. The result is **not** the one the incident
narrative proposed:

> **The Task Work Ledger kernel was never defective for this class. The
> lawful settlement route existed, worked, and was reachable. What was missing
> was the instruction that tells the model it exists — and the shape of that
> omission is precisely what pushes a model into creating replacement
> obligations.**

Every one of the ACT's four defect hypotheses was refuted by executable
evidence against the real production seam, and the first genuinely defective
boundary was found in the **model-facing instruction surface**, not in the
reducer, the verifier, the dependency semantics or the persistence contract.

The repair is one string and one branch.

---

## 1.5 CORRECTION-01 - what changed, and what the evidence now says

### 1.5.1 The delivered witnesses' evidence scope was narrower than it read

The delivered `production-seam` and `conservation` suites settle their
obligations by calling `consumeVerification(itemId, receiptId,
"host_observation", "verified" | "unverified", conditionId, requestRevision)`
with the VERDICT LITERALLY SUPPLIED BY THE TEST. That demonstrates KERNEL
RECEIPT CONSUMPTION - the kernel accepts a receipt bound to the committed
condition identity and the recorded request revision, and the item state
follows - and NOT that the host independently DERIVED the verdict from an
observation. A verdict handed to the kernel as an INPUT cannot refute an
incorrect verifier: it would pass just as happily if the host were inverted.

Both suites now state their evidence scope in their header and point at the
authoritative witness. Their assertions are PRESERVED.

### 1.5.2 The authoritative artifact-verification witness (C1)

`apps/vscode/src/sdk/__tests__/task-work-ledger.dependency-settlement-recovery01.verifier-authority01.test.ts`
- **PASS (5/5)**. It drives the REAL model-facing `request_verification`
operation, which enters `TaskWorkLedgerCoordinator.verifyItem()`: the contract
is derived from the COMMITTED condition, the verdict is derived by
`verifyItemContract` observing the LIVE filesystem, and the receipt is bound to
the COMMITTED `conditionId` and `pendingRequestRevision`. **The test never
supplies a verdict.**

The five cases: artifact present before declaration (`verified`); artifact
created after declaration (`verified`); artifact absent (`unverified`, the item
stays `in_progress` and OUTSTANDING); a DECOMPOSED PARENT's own artifact
absent after both children settle (`unverified`, the parent does NOT settle and
its dependent's `select` is REFUSED - missing parent evidence prevents
settlement AND dependent eligibility); and the parent's artifact created LATE
(`verified` - the ORIGINAL parent settles, with NO `-v2` replacement item and
the item count exactly 5, and the dependent becomes eligible again).

**The actual verifier does NOT contradict the expected contract**, so no P0
halt was required. The ACT's directional conclusion is CONFIRMED at the
authoritative boundary.

### 1.5.3 The decomposed-parent guidance contract (C2)

Two production defects were corrected in
`apps/vscode/src/sdk/task-work-ledger/request-instruction.ts`:

1. The decomposed-parent branch emitted the generic leaf-oriented `focusLine`
   ALONGSIDE the settlement statement. Every `focusLine` form ends with an
   imperative about FINISHING the active item ("work this item now, and finish
   it before starting anything else", or "do not work <siblings> until this item
   is checkpointed, attested or blocked"). Both are FALSE for a decomposed
   CONTAINER: it is settled by `request_verification` against its OWN
   condition, and a machine-checkable parent can be NEITHER checkpointed NOR
   attested NOR blocked into a settlement. The branch now emits a
   `decomposedParentScopeLine` that preserves the LEGITIMATE sibling-scope
   restriction without the leaf-oriented imperative.
2. `decompositionStanding` classified a parent by its OPEN children only, so a
   parent whose children had ALL been dispositioned REGRESSED to a
   non-container standing and LOST the settlement statement - the guidance
   vanished at exactly the moment it became actionable (the moment
   `request_verification` on the parent becomes lawful), and the leaf-oriented
   focus sentence took its place. The classification now reads the parent's own
   committed state: an item that HAS children is a container.

`apps/vscode/src/sdk/__tests__/task-work-ledger.decomposed-parent-guidance01.correction01.test.ts`
- **PASS (5/5)** against REAL committed coordinator snapshots: state A
   (outstanding children), state B (all children dispositioned - the guidance
   SURVIVES the transition), state C (genuinely blocked child), state D
   (ordinary leaf - KEEPS the leaf-oriented focus instruction), state E
   (undecomposed root - KEEPS the `Decomposition:` guidance). The assertions are
   on the ACTUAL ACTIONABLE INSTRUCTION, not on keyword presence.

**ABLATION (necessity proven by execution):** restoring BOTH delivered
behaviours makes states A, B and C FAIL while D and E still PASS. The
correction is load-bearing and correctly scoped.

**SEMANTIC ASSURANCE CONSERVATION:** no semantic obligation is directed toward
a host-verification operation that cannot settle it. The renderer states the
parent's OWN condition verbatim through the existing `conditionLine`, and the
settlement statement is scoped to the container shape. No generalized guidance
infrastructure was added.

One existing assertion was corrected rather than preserved:
`task-work-ledger.active-objective-delivery.test.ts` pinned
`expect(text).toContain("Focus: work this item now")` onto a DECOMPOSED PARENT
- it asserted the very leaf-oriented imperative this correction removes. It now
asserts the corrected contract. That suite is 23/23 PASS.

### 1.5.4 Convergence and terminal evidence (C3)

The V30 witness now asserts, in addition to the item states: the exact
outstanding obligation count (`["root"]` before the root settles, `[]` after);
the root disposition (`in_progress` before its own verification,
`host_verification` assurance, no attestations); the AUTHORITATIVE completion
evaluation (`not_persisted` - HELD - before the root settles; `committed` after);
and the successful terminal status (`terminal` / `completed`).

**CLASSIFICATION: SCRIPTED PRODUCTION-SEAM SETTLEMENT REACHABILITY.** The
operation sequence is fixed by the test; the model chooses nothing. The witness
proves the kernel CAN reach lawful settlement along that sequence. It does NOT
prove that a model WOULD follow the new guidance.

The five claims are distinguished as follows:

| Claim | Qualified? | By what |
| --- | --- | --- |
| Renderer RED/GREEN | **YES** | the C2 guidance witnesses, with ablation |
| Authoritative verifier correctness | **YES** | the C1 witness, at the model-facing `request_verification` operation |
| Kernel settlement reachability | **YES** | V30, as scripted production-seam reachability |
| Model operation choice | **NO** | a scripted sequence cannot qualify a choice |
| Live behavioural convergence | **NO** | `NOT_EXECUTED` (operator-owned) |

### 1.5.5 CORRECTION-01 executable gates

| Gate | Result |
| --- | --- |
| New authoritative verifier witness | **PASS** - 5/5 |
| Corrected guidance witnesses | **PASS** - 5/5 |
| The three ACT-owned TypeScript suites | **PASS** - 7 + 10 + 2 tests |
| Relevant instruction-delivery suite | **PASS** - 23/23 |
| Canonical host TypeScript qualification (`bun run check-types`) | **PASS** - exit 0 |
| Relevant lint (biome, changed files) | **PASS** - 0 errors |
| Elm kernel suite | **1 pre-existing failure**, unchanged and proven pre-existing (identical at the delivered HEAD: 33 passed / 1 failed in both runs) |
| Full `src/sdk/__tests__/` scope vs the delivered baseline | **NO NEW FAILURES** - 172 failed / 4918 passed with the correction, against 175 failed / 4905 passed at the delivered HEAD |
| CPB / resume witness | **NOT_EXECUTED** - preserved |
| Live / paid-model qualification | **NOT_EXECUTED** - operator-owned |

---

---

## 2. What the incident's own archive says

The archive (`clinemm-incident-manual-incident-mxed7dv1-1-155uto.zip`,
SHA-256 `84f7ec1f2f2391d7305857393f88815a49f7367cb0a89e0c2d57f7b56ba70704`,
independently recomputed and matching) declares `CAPTURE_INSUFFICIENT` with
557 records dropped. It nonetheless retains the **committed** ledger
accounting, which is authoritative:

```json
"committed": { "ledgerRevision": 240, "ledgerSchemaVersion": 3,
  "chargedRounds": 160, "expiries": 13, "renewals": 13, "yields": 0,
  "breakdown": { "items": [
    { "itemId": "root",                "state": "blocked",    "chargedRounds": 89 },
    { "itemId": "mutation-accounting", "state": "decomposed", "chargedRounds": 63 },
    { "itemId": "mutation-accounting-v2",         "state": "verified" },
    { "itemId": "cross-subnet-isolation-v2",      "state": "verified" },
    { "itemId": "central-telemetry-values-v2",    "state": "verified" },
    { "itemId": "repair-proposal-v2",             "state": "verified" },
    { "itemId": "final-report-v2",                "state": "verified" },
    { "itemId": "probe-new-file-existing-dir",    "state": "verified" },
    { "itemId": "probe-new-file-new-dir",         "state": "verified" },
    { "itemId": "verifier-visibility-probe",      "state": "verified" }
  ], "displayed": 10, "omittedItemCount": 4, "totalItems": 14 },
  "successfulCompletion": false }
```

So: the container obligation ended **decomposed**, the root ended **blocked**,
five `-v2` **replacement** obligations and two probe obligations ended
**verified**, and the root was never host-verified. 152 of 160 committed
charged rounds went to `root` and `mutation-accounting` — allocation
concentration, not cost attribution. The 55 ownerless round observations are
host-side binding-lifetime observations and are **not** additive to the 160
committed charged rounds (the archive says so itself).

**What the archive does not retain:** the 4 omitted items, the actual
dependency edges, `mutation-accounting`'s verification condition, and the
sequence of control-plane operations the model attempted. Those are the
reasons historical causality stays unproven.

---

## 3. The actual seam

The TWL has exactly **one** transition authority: the **compiled Elm kernel**
at `apps/vscode/elm/task-work-ledger/src/{Domain,Transition,Codec,Main}.elm`.
The TypeScript host marshals to it and never decides a transition. The
incident build (`61c63ea4a1094e6394ec211615ae18d6087123ba`) and the current
HEAD carry a **byte-identical** kernel — so no landed repair was duplicated
and any incident-build defect still existed.

The decisive semantics, read directly from source:

| Question | Answer | Source |
|---|---|---|
| Is a decomposed obligation terminal? | **No — it is OUTSTANDING** | `Domain.elm:769-787` |
| Can a decomposed obligation satisfy a prerequisite? | **No** — only a terminal disposition can | `Domain.elm:871-899` |
| Does a child settle its parent? | **No** — `childrenResolved` only *enables* the parent's own verification | `Domain.elm:1008-1026`, `Transition.elm:1358-1368` |
| Is an artifact snapshotted at declaration? | **No** — only the condition string and its identity | `Domain.elm:998-1005` |
| Can a late-created artifact satisfy an `exists:` condition? | **Yes** — the host re-reads the live filesystem | `host-verification.ts:736` |
| Does blocker removal satisfy a dependency? | **No** — it removes a recorded obstruction only | `Transition.elm:1263-1300` |
| Is there a supersession protocol? | **No** — replacements are simply additional obligations | `Transition.elm:51-101` |

---

## 4. What the executable witnesses established

Seven incident-shaped witnesses drive the **real compiled kernel** through the
production bridge, coordinator, host-verification binding and durable sidecar.

| # | Contract asserted | Result |
|---|---|---|
| R1 | a decomposed parent reaches its OWN verification once its children settle | **PASS** |
| R3 | verifying that parent restores its dependents' eligibility | **PASS** |
| R2 | a decomposed parent keeps its dependents ineligible | **PASS** (correct refusal) |
| R1-artifact | an artifact created AFTER declaration satisfies an `exists:` condition | **PASS** |
| R1-artifact | an absent artifact yields no positive verification | **PASS** |
| R4 | removing a recorded blocker does NOT satisfy a dependency | **PASS** (correct refusal) |
| R6 | a verified replacement does NOT settle the original | **PASS** (correct behaviour) |

**All four incident hypotheses are refuted.** The kernel already supports the
settlement the incident failed to reach.

---

## 5. The defect that was found

`apps/vscode/src/sdk/task-work-ledger/request-instruction.ts` routes every
non-`undecomposed-root` shape to the generic **leaf-oriented** focus sentence:

> *"Focus: work this item now, and finish it before starting anything else."*

For a **decomposed parent** that sentence is **false**. A decomposed parent
cannot be finished by execution: its own completion condition — not its
children's — governs it, and the kernel admits `request_verification` on it
only once every child is dispositioned. So the instruction told the model to
do something it could not do, and never named the one route that *can*
discharge it.

The only remaining visible move for a model so instructed is to **create a new
obligation it can finish**. That is exactly the incident's five `-v2`
replacement obligations — verified, while the originals stayed outstanding and
the root stayed unattested.

This is the same defect shape the repository already corrected once, on the
other side of the decomposition: `ACT-CLINEMM-TWL-DECOMPOSITION-GUIDANCE-01`
fixed an *undecomposed* root being told "finish it before starting anything
else" for 32 rounds.

### The controlled discriminator

The same incident-shaped graph, the same kernel, two routes:

| Route | Result |
|---|---|
| (a) `request_verification` on the decomposed parent once its probes settle | parent settles; dependents become selectable |
| (b) create a replacement obligation and verify it | original stays outstanding; dependents stay ineligible |

The kernel is byte-identical in both, so **the kernel cannot be the
discriminator**. What differs is only what the instruction tells the model.

---

## 6. The repair

**One production file changed:** `apps/vscode/src/sdk/task-work-ledger/request-instruction.ts`.

A new mandatory statement for the `decomposed-parent` standing:

> *"Decomposed parent: this item is a decomposed container that is still
> OUTSTANDING — its own completion condition still governs it, and its children
> do not satisfy it. Once its children are settled, settle THIS item with
> request_verification against its own condition; creating a replacement
> obligation does NOT discharge it."*

Every clause of that statement is a **restatement of what the kernel already
enforces**. It grants no authority, relaxes no refusal, and changes no kernel
semantics.

### What was deliberately NOT changed

- the Elm kernel (reducer, domain, codec) — untouched, and byte-identical to
  the incident build;
- the dependency semantics — a decomposed parent still cannot satisfy a
  prerequisite, and children still never settle a parent;
- the verifier and the closed reserved grammar — unchanged;
- the persistence contract and snapshot format — unchanged, so **no schema
  bump** is required and existing persisted ledgers remain compatible by
  construction;
- the execution-ownership model, the control-plane bound, the execution
  stagnation detector and the renewal policy — untouched, and **not** relaxed
  or raised;
- the undecomposed-root decomposition guidance and the scoped-child clause —
  unchanged.

### Necessity, demonstrated by ablation

Routing `decomposed-parent` back to the generic focus line made the decisive
witness **fail again** (`Tests 1 failed | 1 passed (2)`); restoring the repair
returned it to green (`Tests 2 passed (2)`). The causal condition is
therefore demonstrated necessary, not incidental.

---

## 7. Acceptance criteria

| ID | Acceptance | Evidence |
|---|---|---|
| A01 | Actual responsible production seam identified | §3, §5 — the compiled Elm kernel plus the instruction composer |
| A02 | Incident-shaped defect reproduced before repair | §4, §5 — the causal RED failed before the repair |
| A03 | Controlled causal discriminator executed | the two-route ablation, §5 |
| A04 | Minimum repair implemented | §6 — one string, one branch, one file |
| A05 | Repair necessity established | §6 — the ablation |
| A06 | Artifact and receipt authority conserved | V01-V05 — authority derives from the committed condition; the late-created artifact verifies; an absent artifact does not |
| A07 | Dependency and obligation truth conserved | V06-V09, V12 |
| A08 | No false successful completion | V21, V30 — the root stays gated on host verification |
| A09 | Legitimate productive continuation preserved | V06, V24, V30 |
| A10 | Genuine blockers remain genuine blockers | V07, V08 — a blocked child still blocks its parent |
| A11 | Reproduced recovery loop eliminated or truthfully bounded | §4 + §6 — the lawful route is now stated to the model; V30 converges |
| A12 | CPB and stagnation protections conserved | no CPB/stagnation file was modified |
| A13 | Persistence and stale-revision protections conserved | V16, V19 |
| A14 | Background observation obligations conserved | no background-job path was touched |
| A15 | No speculative production architecture introduced | §6 — no API, wire field, schema revision, feature flag, provider branch or diagnostic subsystem |
| A16 | Relevant adversarial witnesses executed | the V-matrix, 10/10 |
| A17 | Canonical source qualification passed | RESULTS.md §2 |
| A18 | Exact source identity recorded | RESULTS.md §3 |
| A19 | Clean repository delivery | RESULTS.md §3 |
| A20 | Live qualification explicitly NOT_EXECUTED | this report's header |
