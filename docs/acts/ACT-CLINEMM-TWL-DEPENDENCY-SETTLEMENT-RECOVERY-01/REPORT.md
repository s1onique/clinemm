# ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 — REPORT

**ENTRY_HEAD:** `d49b9f6c0c962f318362f2cd9b3b5e433e09f402`
**ENTRY_TREE:** `7c7a50dea48b1c288f303a4455e6f9bd918f80ce`
**PRIMARY_DISPOSITION:** `TWL_DEPENDENCY_SETTLEMENT_RECOVERY_SOURCE_QUALIFIED`
**HISTORICAL_CAUSALITY:** `HISTORICAL_CAUSE_UNPROVEN`
**LIVE_QUALIFICATION:** `NOT_EXECUTED`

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
