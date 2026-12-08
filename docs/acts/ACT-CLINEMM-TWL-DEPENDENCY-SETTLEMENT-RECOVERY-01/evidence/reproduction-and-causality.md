# ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01

## Evidence — W1 production-seam reconnaissance and W2/W3 reproduction & causality

> Status at the time of writing: **W1 reconnaissance complete** (this file is
> W1's done-when condition). The production defect is **not yet reproduced**;
> every causal statement below is explicitly marked HYPOTHESIS_ONLY until an
> executable witness demonstrates it. W2/W3 sections follow.

---

## 1. Repository entry and trust

| Property | Value |
|---|---|
| `ENTRY_HEAD` | `d49b9f6c0c962f318362f2cd9b3b5e433e09f402` |
| `ENTRY_TREE` | `7c7a50dea48b1c288f303a4455e6f9bd918f80ce` |
| Branch | `main` |
| Remotes | `origin git@github.com:s1onique/clinemm.git` (fetch + push) |
| Working tree | **clean** (`git status --short` empty) — no `HALT_UNEXPECTED_TRACKED_DIRT` |
| Stash inventory | empty (`git stash list`) — nothing popped, modified or deleted |

### 1.1 Incident artifacts — independently located and verified

Both operator-supplied artifacts were located in the operator's Downloads
directory and are **real files**, not ACT narration:

| Artifact | Path | Verification |
|---|---|---|
| Incident archive | `~/Downloads/clinemm-incident-manual-incident-mxed7dv1-1-155uto.zip` | `shasum -a 256` = `84f7ec1f2f2391d7305857393f88815a49f7367cb0a89e0c2d57f7b56ba70704` — **matches the ACT-declared SHA-256 exactly** |
| Companion transcript | `~/Downloads/Pasted text(20261208-071517).txt` | present (17 866 bytes) |

The archive was extracted to a scratch directory outside the repository
(`/tmp/inc_extract`) and read. It is **not** committed to Git; archive identity
is preserved by SHA-256 and by the per-file evidence references below.

### 1.2 Archive-declared evidence boundary (honoured verbatim)

`summary.json` declares:

```json
"evidence": { "classification": "CAPTURE_INSUFFICIENT", "loss": true,
  "captureCoverage": { "complete": false, "omissionCount": 1,
    "recordLoss": { "established": true, "recordCount": 557, ... } } }
```

557 records were dropped by the incident snapshot's own byte bound, and 20
further sources reported `EVICTED` / `AVAILABLE` record loss. Per the ACT §1.6:

| Claim | Status |
|---|---|
| Runtime stop occurrence | **REAL** |
| Historical allocation accounting | **REAL** |
| Exact historical reducer failure | **UNPROVEN** |
| Artifact snapshot explanation | **HYPOTHESIS_ONLY** |
| Dependency-settlement defect | **HYPOTHESIS_ONLY** |
| Blocker circularity | **HYPOTHESIS_ONLY** |
| Supersession deficiency | **HYPOTHESIS_ONLY** |

### 1.3 Build identity (from `build-identity.json`, independently read)

```json
"build": { "sourceHead": "61c63ea4a1094e6394ec211615ae18d6087123ba",
            "sourceTree": "685bb7d480d4c8a0542a38389491965812387891",
            "extensionVersion": "4.1.26-61c63ea4a",
            "sourceQualification": "SOURCE_QUALIFIED",
            "sourceQualificationGate": "bun run vscode:prepublish" }
```

The incident build is a **source-qualified** build. The incident source HEAD is
present in this repository's history (`git cat-file -t 61c63ea…` → `commit`),
so historical inspection is possible without resetting anything.

### 1.4 Has the current source already changed the affected seam?

**No.** `git log --oneline 61c63ea4a1094e6394ec211615ae18d6087123ba..HEAD --
apps/vscode/elm/task-work-ledger/` returns **no commits**, and
`git diff --stat 61c63ea… HEAD -- apps/vscode/elm/task-work-ledger/` is
**empty**.

The Elm transition authority is therefore **byte-identical** between the
incident build and the current HEAD. Any defect that existed in the incident
build still exists in current source, and **no landed repair may be
duplicated**. The landed TWL work visible in history (`6b2a9f92f` allocation
telemetry, `2ee23b192` progress indicator, `26f0c02cb` decomposition-handoff
guidance, `6e58b92c2` decomposition handoff, `9135d8cc2` semantic completion
contract, `b9bfd45eb`/`1d66790ef` the original Elm kernel ACTs) all predate the
incident HEAD.

---

## 2. The authoritative production seam

The Task Work Ledger has exactly **one** transition authority:

```
apps/vscode/elm/task-work-ledger/src/Domain.elm        (1036 lines)
apps/vscode/elm/task-work-ledger/src/Transition.elm     (1879 lines)
apps/vscode/elm/task-work-ledger/src/Codec.elm          (1444 lines)
apps/vscode/elm/task-work-ledger/src/Main.elm           ( 168 lines)
apps/vscode/elm/task-work-ledger/tests/TaskWorkLedgerTest.elm (1498 lines)
```

The TypeScript host in `apps/vscode/src/sdk/task-work-ledger/` **never decides a
transition**; it marshals messages to the compiled Elm kernel and renders the
kernel's committed projection:

| Host file | Role |
|---|---|
| `elm-bridge.ts` | loads the compiled kernel; sole transition executor |
| `coordinator.ts` | commit engine; persistence + revision sequencing |
| `host-verification.ts` | the **trusted** verification seam: derives the host predicate from the committed condition (`contractForItem`) |
| `ledger-tool.ts` | the model-facing `task_work_ledger` tool surface |
| `session-host.ts` | session binding, completion gate, control-plane observation |
| `control-plane-bound.ts` | CPB policy (the `twl_control_plane_bound_exhausted` stop) |
| `snapshot-store.ts` | durable sidecar persistence |
| `machine-condition-grammar.ts` | the closed reserved grammar (`exists:` / `structure:`) |

---

## 3. Transition inventory (incident-relevant operations only)

| Operation | Source state | Preconditions | Authoritative transition | Result | Failure reason |
|---|---|---|---|---|---|
| `ProposeBreakdown` / `DecomposeItem` | parent open (not disposed), ledger active, revision matches, fanout ≤ bound, specs valid, no cycle | `breakdown` (Transition.elm:686) | parent → `Decomposed` (root stays `InProgress`), children appended, `childItemIds` extended; **active parent's ownership released iff a descendant is `isEligible`** | parent stays **outstanding**, keeps own condition/conditionId/dependencies/blockers/round identities | `ImplicitScopeExpansion`, `BreakdownTooLarge`, `InvalidBreakdown`, `CyclicDependency`, `SelfDependency`, `StaleRevision` |
| `RequestVerification` | item `Pending`/`InProgress`, **or `Decomposed` with all children dispositioned** | `requestVerification` + `mayRequestVerification` (Transition.elm:1358) | state → `AwaitingVerification`, `pendingRequestRevision = revision+1` | item becomes admissible for a host verdict | `ItemNotEligible`, `StaleRevision` |
| `ConsumeVerification` | item `AwaitingVerification`; source = host observation; `payload.conditionId == item.conditionId`; receipt id unreplayed; `requestRevision == pendingRequestRevision` | `consumeVerification` (Transition.elm:1378) | state → `Verified` (or recorded `unverified`/`unavailable`) | **the only path to `Verified`** | `VerificationNotFromHost`, `VerificationWithoutRequest`, `VerificationConditionMismatch`, `DuplicateReceipt`, `VerificationRequestMismatch` |
| `AttestCompletion` | item semantic, policy `semantic_attestation_authorized`, assurance `AllowSemanticAttestation`, evidence-backed | `attestCompletion` | state → `Attested` | semantic settlement (never host-verified) | policy/assurance refusals |
| `WithdrawItem` | item not `Verified`/`Withdrawn`, non-blank reason | `withdrawItem` (Transition.elm:1575) | state → `Withdrawn`, `withdrawalReason` recorded | truthful terminal disposition (**not** success) | `SilentDeletion`, `ItemNotEligible` |
| `BlockItem` | item open, non-empty blockers | `blockItem` (Transition.elm:1226) | state → `Blocked`, blockers appended uniquely, **active ownership cleared** | explicit obstruction recorded | `UnresolvedBlockers`, `ItemNotEligible` |
| `UnblockItem` | item state == `Blocked`; ledger active | `unblockItem` (Transition.elm:1263) | named blockers removed; state → `Pending` only when none remain | **records removed only** — does *not* satisfy a dependency | `ItemNotEligible` |
| `SelectItem` | `eligibilityRefusal` → `Nothing`; no other active item | `selectItem` (Transition.elm:789) | state → `InProgress`, quantum consumed | work-plane ownership | `UnresolvedBlockers` (blocked **or** unresolved dependency), `ItemNotEligible`, `DuplicateActiveExecution` |
| `ObserveProgress` | item open | `observeProgress` (Transition.elm:870) | novel evidence refs appended; **no novel evidence → `NoEffect`, ledger byte-identical** | evidence-bearing activity is progress; identical inspection is not | `ItemNotEligible` |
| `EvaluateCompletion` | ledger active | `evaluateCompletion` (Transition.elm:1646) | `HoldParentCompletion` on awaiting>0, then blocked>0, then semantic-attestation case, then any remaining outstanding item | completion authorized **only** when root is `Verified`/`Attested` | `HoldParentCompletion` (a *hold*, not a refusal) |
| `Cancel` | ledger active | `cancel` (Transition.elm:1617) | ledger → terminal disposition; **every item and its exact disposition preserved** | truthful blocked escape that does **not** pass through the success authority | — |
| `Suspend` / `Resume` | ledger active | `withActive` | `suspended` flag toggled | ledger-wide admission gate | `UninitializedLedger`, `TerminalLedgerFrozen` |

---

## 4. Answers to the ACT's mandated questions (Q1–Q13)

Each answer cites the exact source line that establishes it.

**Q1. Is a decomposed obligation itself terminal, derived-settled, or outstanding?**
**OUTSTANDING.** `isOutstanding item = not (isDispositioned item)`
(`Domain.elm:785-787`); `isDisposed → hasTerminalDisposition →
Verified ∨ Attested ∨ Withdrawn` (`Domain.elm:769-779`), and `Decomposed` is
not in that set. `outstandingItems` therefore still contains a decomposed
parent. The source comment is explicit: *"A decomposed parent stays outstanding:
creating children never satisfies the parent (S4)."* (`Domain.elm:782-784`).
There is **no** derived-settlement state anywhere in the kernel.

**Q2. Can a decomposed obligation be used as a prerequisite?**
**No.** `dependenciesSatisfied` (`Domain.elm:874-885`) requires
`hasTerminalDisposition` for every dependency; `unresolvedDependencies`
(`Domain.elm:888-899`) treats a non-terminal dependency as unresolved.
`Decomposed` is non-terminal, so a decomposed prerequisite is **unresolved**.
The comment states it directly: *"A dependency is satisfied only by host
verification or explicit withdrawal. `Decomposed` is NOT satisfied: children do
not resolve a dependency."* (`Domain.elm:871-872`).

**Q3. If so, how does prerequisite satisfaction propagate?**
**It does not, from children.** There is exactly **one** child→parent channel
in the whole kernel, and it is *not* dependency propagation:
`childrenResolved` (`Domain.elm:1015-1026`) = every direct child has a terminal
disposition. `childrenResolved` is consumed **only** by `mayRequestVerification`
(`Transition.elm:1358-1368`), where it *enables* the parent to issue
`request_verification` **against the parent's own unchanged condition**. The
comment states the boundary: *"This ENABLES parent verification; it never
verifies the parent."* (`Domain.elm:1008-1013`).
Prerequisite satisfaction propagates **only** via the dependency's own state
reaching `Verified`/`Attested`/`Withdrawn`. A decomposed parent can only
satisfy a dependency by itself being host-verified against its own condition.

**Q4. Can the completion condition of a decomposed parent retain independent obligations?**
**Yes — and it must.** `breakdown` (`Transition.elm:686-770`) writes only
`state`, `childItemIds` and `updatedRevision` onto the parent; the parent's
`verificationCondition`, `conditionId`, `dependencies`, `blockers`,
`evidenceRefs`, `assuranceRequirement` and `childItemIds` are untouched. Its
condition identity is stable and immutable by construction
(`conditionIdFor`, `Domain.elm:998-1005`: `"cond:" ++ trimmed condition`).
Hence children can **never** settle the parent: the parent retains its own
independent obligation and must still be host-verified against exactly that
condition.

**Q5. What is captured when an artifact condition is created?**
The condition **string** and its derived **condition identity**. Nothing else.
`conditionIdFor` captures only the trimmed condition text
(`Domain.elm:998-1005`). The **artifact path is not snapshotted** — there is no
existence check, no inode, no mtime, no content hash captured at declaration
time. The path is re-read from the committed condition at verification time by
the host.

**Q6. Can a newly created artifact satisfy a previously declared existence condition?**
**Yes.** Because no snapshot of the artifact is captured (Q5), the host
re-evaluates the condition against the live filesystem at verification time.
`contractForItem` (`host-verification.ts:736`) derives the predicate from the
**committed** condition on every verification attempt. An artifact created
*after* the declaration is therefore observable. This is the incumbent
semantics and it is **not** a defect.

**Q7. Does artifact verification distinguish legitimate creation from stale, missing or unauthorized evidence?**
The host derives the predicate from committed state, never from a
caller-supplied predicate: `contractForItem` (`host-verification.ts:736-757`)
dispatches on `classifyVerificationCondition(item.verificationCondition)`:

| Classification | Contract | Verdict |
|---|---|---|
| `machine_checkable` | `exists:<path>` or `structure:<path>:<markers>` | evaluated against exactly that condition |
| `malformed_machine_condition` | reserved syntax failing the grammar | `unavailable` — never reinterpreted as a semantic claim |
| `semantic_claim` | any other authorized condition | `unavailable` — **never** `verified` |
| `absent` | no authorized condition | `unavailable` |

`parseMachineCheckableCondition` (`host-verification.ts:~765+`) is a **closed
grammar**: compound forms (`exists:A|exists:B`, `exists:A&exists:B`) are
explicitly rejected via `isCompoundMachineCondition`, and an empty path is
rejected (`candidatePath.length === 0 → null`) because `candidateNames("")`
would resolve to the observation *root directory* and admit an unobservable
obligation. Missing → no positive verdict. Stale/mismatched → refused by
`VerificationConditionMismatch` in the kernel (`Transition.elm:1378+`), because
`payload.conditionId /= item.conditionId` is refused outright.

**Q8. Can a blocked item receive a blocker-resolution transition without acquiring work-plane ownership?**
**Yes.** `unblockItem` (`Transition.elm:1263-1300`) requires only
`requireActive model` (the ledger is initialised and not terminally disposed)
plus `requireRevision`. It does **not** require that the target item be the
active/owned item, and it does not grant ownership. Its only state precondition
is `item.state == Blocked`. Note that `blockItem` *does* clear the active
ownership of the blocked item, so a blocked item is typically ownerless — and
the recovery operation therefore does not require ownership to proceed.

**Q9. Does blocker resolution remove a recorded obstruction, satisfy a dependency, or both?**
**Recorded obstruction only.** `unblockItem` filters `item.blockers` and, when
none remain, moves state to `Pending`. Dependencies are evaluated
*independently* from committed item states by `unresolvedDependencies`
(`Domain.elm:888-899`), which consults `hasTerminalDisposition` and never
consults `blockers`. Therefore removing a blocker string **cannot** satisfy an
unsatisfied dependency — which is the correct behaviour under I2. (The
incident's "repeated blocker resolution did not restore eligibility" is
therefore *expected* for a genuinely unsatisfied dependency; see §6.3.)

**Q10. Are replacement obligations supported by explicit semantics, or are they simply additional obligations?**
**Simply additional obligations.** There is **no** supersession, replacement or
retirement protocol in the Elm kernel. The complete transition set is
`Initialize | RestoreSnapshot | ProposeBreakdown | DecomposeItem | SelectItem |
ObserveProgress | CheckpointItem | YieldQuantum | BlockItem | UnblockItem |
RequestVerification | ConsumeVerification | AttestCompletion | WithdrawItem |
RecordRound | Suspend | Resume | EvaluateCompletion | Cancel`
(`Transition.elm:51-101`). `WithdrawItem` is the only retirement-like
operation, and it requires an explicit reason and refuses to withdraw a
`Verified` item (`Transition.elm:1575-1606`).

This is directly corroborated by the incident's own committed ledger (§5): the
five `-v2` replacements **verified** and the originals **remained
outstanding**, exactly as "additional obligations" predicts.

**Q11. What state survives CPB exhaustion and resume?**
The whole committed `Model`: `revision`, `sessionId`, `status`, `items` (with
every state, `dependencies`, `blockers`, `childItemIds`, `conditionId`,
`verificationCondition`, `receipts`, `evidenceRefs`, `checkpoint`, `nextAction`,
`chargedRoundIds`, `assuranceRequirement`, `withdrawalReason`), `activeItemId`,
the quantum/renewal bookkeeping, `completionPolicy` and `suspended`. Every
transition ends in `advance` (`Transition.elm:156-167`), which bumps the
monotonic revision, stamps the deterministic transition identity and predicts
the `PersistSnapshot` effect; the host writes that snapshot through the durable
sidecar (`snapshot-store.ts`) and restores it on attach. `RestoreSnapshot` is
itself a kernel transition (`Transition.elm:63-64`).

**Q12. Does the runtime distinguish bookkeeping transitions from meaningful recovery progress?**
**Yes, in the kernel.** `observeProgress` (`Transition.elm:870-919`) is
explicit: *"Tool ACTIVITY that carries no new evidence reference is NOT
progress: the ledger is left byte-identical and returns `NoEffect`, so repeated
identical inspection remains eligible for stagnation detection (REC-02)."*
Only **novel** evidence references advance the ledger. The host/agent layer
additionally distinguishes *semantic* progress (prerequisite satisfaction, new
valid evidence, legitimate disposition changes, newly available transitions)
from revision churn — see `renewal-policy.ts` and `progress-projection.ts`, and
the `ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01` repair, which landed
*before* the incident HEAD.

**Q13. What existing mechanism can return a blocked task to the operator without claiming success?**
`Cancel` (`Transition.elm:1617+`): *"Cancellation preserves EVERY item and its
exact disposition: nothing is satisfied and nothing is deleted, and the terminal
reason is recorded."* A cancelled ledger is terminally frozen
(`requireActive` → `TerminalLedgerFrozen`), so it can never be mistaken for
successful completion. Separately, `EvaluateCompletion` produces
`HoldParentCompletion` — a *hold* carrying a reason (`awaiting_verification`,
`blocked`, `semantic_attestation_required`, …), which is an actionable blocked
outcome rather than a false success.

---

## 5. The incident's committed ledger, recovered from the archive

`evidence-twl-allocation.jsonl` retains the **committed** ledger accounting at
the incident's final revision. This is authoritative (committed state), not a
model narrative:

```json
"committed": { "ledgerRevision": 240, "ledgerSchemaVersion": 3,
  "coverage": "tracked", "expiries": 13, "renewals": 13, "yields": 0,
  "chargedRounds": 160,
  "breakdown": { "items": [
    { "itemId": "root",                    "state": "blocked",    "chargedRounds": 89, "expiries": 9, "renewals": 9 },
    { "itemId": "mutation-accounting",     "state": "decomposed", "chargedRounds": 63, "expiries": 4, "renewals": 4 },
    { "itemId": "central-telemetry-values-v2",   "state": "verified", "chargedRounds": 1 },
    { "itemId": "cross-subnet-isolation-v2",     "state": "verified", "chargedRounds": 1 },
    { "itemId": "final-report-v2",                "state": "verified", "chargedRounds": 1 },
    { "itemId": "mutation-accounting-v2",         "state": "verified", "chargedRounds": 1 },
    { "itemId": "probe-new-file-existing-dir",    "state": "verified", "chargedRounds": 1 },
    { "itemId": "probe-new-file-new-dir",         "state": "verified", "chargedRounds": 1 },
    { "itemId": "repair-proposal-v2",             "state": "verified", "chargedRounds": 1 },
    { "itemId": "verifier-visibility-probe",      "state": "verified", "chargedRounds": 1 }
  ], "displayed": 10, "omittedItemCount": 4, "totalItems": 14 },
  "successfulCompletion": false }
```

Plus the host-generated terminal telemetry in the same record:

```text
- ledger revision 240 (schema v3), status `initialized` (ledger not terminal)
- completion policy `semantic_attestation_authorized`
- obligations: 14 total — 8 settled (8 verified, 0 attested), 0 withdrawn,
  6 outstanding (1 blocked)
- 160 charged rounds — 89 root / 71 non-root, 55.6% root share
- allocation boundaries: 13 committed quantum expiries, 13 committed same-item renewals
- verification receipts: 15 total — 8 verified, 7 unverified, 0 unavailable, 0 unknown
- note: charged rounds are runtime round charges (scheduling accounting), not
  provider requests, model adherence or useful engineering work
```

`runtimeObservations`: `ownerlessRounds: 55` over window `binding_lifetime`,
with the archive's own caveat: *"ownerless rounds are HOST-SIDE execution
observations over the binding lifetime, not committed ledger accounting: a round
that was charged to an item is never ownerless even when replayed after its
quantum expired."* — i.e. the 55 ownerless observations are **not** additive to
the 160 committed charged rounds, exactly as the ACT requires.

**Observed runtime stops** (`evidence-model-behavior-trace.jsonl`, stop-reason
histogram): `twl_control_plane_bound_exhausted` ×3,
`execution_stagnation_recovery_exhausted` ×2, `operator_cancellation` ×2. The
five runtime-controlled stops named in the ACT are present in the retained
trace.

### 5.1 What the committed ledger establishes — and what it does not

**Establishes (REAL):**

* The original `mutation-accounting` obligation ended **`decomposed`**, with
  63 charged rounds and 4 expiries/renewals.
* The original `root` ended **`blocked`**, with 89 charged rounds and 9
  expiries/renewals.
* Five `-v2` **replacement** obligations and two `probe-*` obligations
  **verified**.
* `successfulCompletion` was `false`; the ledger was `initialized` (not
  terminal); the root was never host-verified.
* 152 of 160 committed charged rounds went to `root` and `mutation-accounting`
  (89 + 63) — **allocation concentration**, not cost attribution.
* 7 of 15 verification receipts were **unverified** — 7 legitimate
  verification attempts did not produce a positive verdict.

**Does NOT establish (the archive cannot answer these):**

* The **4 omitted items** (their ids, states and dependency edges).
* The **actual dependency edges** of the incident graph.
* The **verification condition** of `mutation-accounting` — in particular
  whether it was an `exists:` artifact condition, and whether the artifact it
  named ever existed.
* Whether `mutation-accounting`'s children were all dispositioned at the time
  its dependents were refused.
* The **sequence** of control-plane operations the model attempted.

This is exactly the ACT's §1.6 boundary. The graph shape reported in the
transcript is therefore treated as **reconstruction input**, not as fact.

---

## 6. Candidate causal seams identified by reconnaissance (all HYPOTHESIS_ONLY)

Each candidate below is derived from source semantics, and each is stated as a
*question the executable witness must answer*, not as a finding.

### 6.1 `DECOMPOSITION_SETTLEMENT_DEFECT` — the leading candidate

**Chain (source-derived):** `mutation-accounting` is `Decomposed`
(`Domain.elm:185-196`). Its dependents (`cross-subnet-isolation`,
`central-telemetry-values`, `repair-proposal`, `final-report` per the
transcript) cannot become eligible, because `eligibilityRefusal` →
`RefusedDependency` (`Transition.elm:293-306`) requires
`unresolvedDependencies` to be empty (`Domain.elm:888-899`), and a `Decomposed`
dependency is **never** terminal (`Domain.elm:777-779`, `Domain.elm:871-872`).

**But the incumbent contract provides a lawful route**: once every child is
dispositioned, `childrenResolved` is true (`Domain.elm:1015-1026`), so
`mayRequestVerification` admits the decomposed parent
(`Transition.elm:1358-1368`), and the parent can be host-verified **against its
own unchanged condition** (`conditionId` is stable, `Domain.elm:998-1005`).

**Therefore the question is not "does the kernel support settlement?" — it
does. The question is whether the lawful route is actually *reachable* in the
incident-shaped graph.** Two sub-questions:

* (a) Is the parent's own condition satisfiable at all in the incident (was
  the artifact ever created)? — the archive does not retain the condition.
* (b) Does anything in the production path prevent the model from issuing
  `request_verification` on a decomposed parent, or prevent the host from
  verifying it? — `mayRequestVerification` says no.

**This makes `MODEL_OPERATION_MISUSE` at least as likely as a production
defect**: the incident transcript reports the model created five *replacement*
obligations (`-v2`) and drove them to `verified`, instead of driving
`mutation-accounting`'s own `request_verification` after its children settled.
Under Q10 there is no supersession protocol, so the `-v2` items are additional
obligations that leave the originals outstanding — which is precisely the
observed end state.

**The witness must discriminate these two.** If the decomposed parent can be
verified through the production path in the incident-shaped graph, then the
incident was model operation misuse and **no production change is
authorised**.

### 6.2 `ARTIFACT_CONDITION_LIFECYCLE_DEFECT` — the archive's own hypothesis

The transcript alleges the parent's "original artifact condition" remained
unsatisfied. Per Q5/Q6 there is **no creation-time snapshot** of the artifact
path in the kernel or host: only the condition string and its identity are
captured, and the host re-evaluates the live filesystem at verification time.
So the alleged "creation-time snapshot defect" is **not visible in the current
source** — and the current source is byte-identical to the incident build
(§1.4). The remaining candidates are: the artifact was never created; the
artifact was created outside an authorized root; the artifact was created but
the *condition* named a different path; or the 7 unverified receipts include
the parent's own failed attempts. Only an executable witness can separate
these.

### 6.3 `BLOCKER_RECOVERY_ADMISSION_DEFECT`

Per Q8/Q9 there is **no circular prerequisite**: `unblockItem` needs an active
ledger, not work-plane ownership, and it removes only a recorded obstruction
without touching dependency satisfaction. The incident's "repeated blocker
resolution did not restore eligibility" is therefore **expected** whenever the
underlying dependency was genuinely unsatisfied — i.e. it is a *correct*
refusal, not a defect. This candidate is close to being **refuted on source
grounds**; the witness should confirm it.

### 6.4 `OBLIGATION_RECOVERY_PROTOCOL_DEFECT` (supersession)

Per Q10 there is no supersession protocol. The observed end state (five
verified `-v2` replacements, originals outstanding, root attestation refused) is
the *correct* consequence of "replacements are additional obligations". Under
I3 this is the incumbent contract, not a defect. Adding a supersession protocol
is explicitly a non-goal (§16) unless a reproduced defect *requires* one.

### 6.5 `RECOVERY_PROGRESS_CLASSIFICATION_DEFECT` / `CONTINUATION_ADMISSION_DEFECT`

Per Q12 the kernel already distinguishes evidence-bearing progress from
identical inspection (`observeProgress` → `NoEffect`), and the progress-sensitive
renewal policy landed *before* the incident HEAD. The incident's 13 same-item
renewals and 13 quantum expiries, against 0 yields, are consistent with the
model repeatedly renewing an item whose obstruction did not change — i.e. the
*model* pursued a non-productive route, while the kernel correctly refused to
count it as progress. The witness must confirm that the *runtime* (not the
kernel) declined to escalate this into an unbounded loop, and that the existing
CPB / stagnation protections bounded it (5 runtime-controlled stops observed).

---

## 7. W1 exit condition

* The first potentially defective production seam is **identified**: the
  decomposed-parent → prerequisite-satisfaction chain
  (`Domain.elm:874-899` + `Transition.elm:293-306` + `Transition.elm:1358-1368`),
  with the artefact-lifecycle and blocker-recovery alternatives narrowed to
  specific discriminators.
* The remaining investigation is **bounded**: three discriminators
  (R1 artefact lifecycle, R2 decomposed prerequisite, R3/R4 blocker and
  replacement) plus a recovery-loop witness (R5).
* **No production change is authorised yet.** Per §5 of the ACT: *"If an
  existing supported operation already resolves the motivating graph, do not
  modify settlement semantics merely because the model failed to invoke it."*
  §8–9 below record what the executable witnesses actually showed.

---

## 8. W2 — Incident-shaped executable RED

### 8.0 RESULT: `HALT_RED_NOT_REPRODUCED` — the suspected production defect is **NOT REPRODUCED**

**All seven incident-shaped witnesses PASS against the REAL production seam.**
Every one of the ACT's four defect hypotheses is refuted by executable
evidence. No production change is authorised by this evidence.

| Witness | Asserted contract | Result |
|---|---|---|
| **R1** decomposed parent reaches its OWN verification once children settle | after every child is dispositioned, `request_verification` on the DECOMPOSED parent is ADMITTED and the parent's own condition is host-verified | **PASS** |
| **R3** verifying the decomposed parent restores its dependents' eligibility | once the parent is verified, the dependent becomes SELECTABLE (`in_progress`) | **PASS** |
| **R2** a decomposed parent keeps its dependents ineligible | while decomposed, the dependent is refused (`unresolved_blockers`) and stays `pending` | **PASS** (correct refusal) |
| **R1-artifact** an artifact created AFTER declaration satisfies an `exists:` condition | legitimate late creation is observable — no creation-time snapshot | **PASS** |
| **R1-artifact** an artifact ABSENT at verification time yields no positive verification | verdict `unverified`, item returns to `in_progress`, receipt recorded, obligation stays outstanding | **PASS** |
| **R4** removing a recorded blocker does NOT satisfy an unsatisfied dependency | `unblock` clears the recorded obstruction only; the dependent is still refused | **PASS** (correct refusal) |
| **R6** a verified replacement does NOT settle the original obligation | the original stays `pending`; its dependent stays ineligible | **PASS** (correct behaviour) |

### 8.1 Witnesses built — both exercise the REAL production components

| Witness | File | What it exercises |
|---|---|---|
| Production-seam (TypeScript) | `apps/vscode/src/sdk/__tests__/task-work-ledger.dependency-settlement-recovery01.production-seam.test.ts` | the REAL COMPILED Elm kernel (`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`) through the production bridge (`elm-bridge.ts`), coordinator (`coordinator.ts`), host-verification binding (`host-verification.ts`) and durable sidecar (`snapshot-store.ts`) |
| Elm-native | `apps/vscode/elm/task-work-ledger/tests/DependencySettlementRecovery01Test.elm` | the REAL `Transition.apply` — compiles clean with the vendored Elm 0.19.2 (`Success! Compiled 1 module.`) |

Neither re-implements a transition, and neither declares a test-owned ledger:
the semantic under test is always produced by the kernel.

### 8.2 Execution evidence

```
$ cd apps/vscode && bun x vitest run --config vitest.config.ts \
    src/sdk/__tests__/task-work-ledger.dependency-settlement-recovery01.production-seam.test.ts

 ✓ src/sdk/__tests__/task-work-ledger.dependency-settlement-recovery01.production-seam.test.ts (7 tests) 48ms

 Test Files  1 passed (1)
      Tests  7 passed (7)
```

The Elm-native witness additionally compiles clean:

```
$ apps/vscode/elm/completion-authority/vendor/elm make \
      tests/DependencySettlementRecovery01Test.elm --output=/dev/null
Compiling ... Compiling (1) Success! Compiled 1 module.
```

(`elm-test` is not installed in this environment, so the Elm-native suite is
compiled but not executed; the TypeScript production-seam suite is the
executed witness, and it drives the same compiled kernel.)

### 8.3 The decisive reading

**R1 + R3 together establish that the incumbent contract ALREADY supports the
settlement the incident failed to reach.** The lawful route is:

```text
children settled
  -> childrenResolved (Domain.elm:1015-1026) is true
  -> mayRequestVerification admits the DECOMPOSED parent (Transition.elm:1358-1368)
  -> the parent is host-verified against its OWN UNCHANGED conditionId
  -> its state becomes Verified (a terminal disposition)
  -> dependenciesSatisfied now holds for the dependents
     (Domain.elm:874-885)
  -> the dependent becomes selectable (Transition.elm:293-306, 789-830)
```

That is exactly the chain the incident's model never walked. Instead it created
five `-v2` **replacement** obligations and drove them to `verified`, which —
per Q10, and now confirmed executably by R6 — leaves the originals outstanding
and the root unattested. The incident's observed end state is therefore the
**correct** consequence of the model's operation choice, not of a kernel
defect.

### 8.4 Hypothesis-by-hypothesis disposition

| ACT label | Disposition | Executable basis |
|---|---|---|
| `ARTIFACT_CONDITION_LIFECYCLE_DEFECT` | **REFUTED** | R1-artifact: there is no creation-time snapshot; the host re-evaluates the live filesystem at verification time, so a late-created artifact satisfies the condition |
| `DECOMPOSITION_SETTLEMENT_DEFECT` | **REFUTED** | R1/R3: the decomposed parent reaches its own verification and its dependents become eligible |
| `DEPENDENCY_SATISFACTION_DEFECT` | **REFUTED** | R2: the refusal is correct while decomposed; R3: satisfaction propagates correctly once the parent is verified |
| `BLOCKER_RECOVERY_ADMISSION_DEFECT` | **REFUTED** | R4: `unblock` needs no work-plane ownership (no circular prerequisite) and correctly does not satisfy a dependency |
| `OBLIGATION_RECOVERY_PROTOCOL_DEFECT` | **REFUTED** | R6: replacements are additional obligations by incumbent contract, exactly as the incident shows |
| `MODEL_OPERATION_MISUSE` | **CONSISTENT WITH ALL EXECUTABLE EVIDENCE** | R1+R3+R6 together: the lawful route existed and worked; the model chose the duplicate route instead |
| `RECOVERY_PROGRESS_CLASSIFICATION_DEFECT` | not established | the kernel already distinguishes novel evidence from identical inspection (`observeProgress` → `NoEffect`); the 13 renewals/13 expiries are the model's route, not a kernel misclassification |
| `CONTINUATION_ADMISSION_DEFECT` | not established | the 5 runtime-controlled stops are the **existing** CPB/stagnation protections working; nothing in the witnesses shows an unbounded loop |
