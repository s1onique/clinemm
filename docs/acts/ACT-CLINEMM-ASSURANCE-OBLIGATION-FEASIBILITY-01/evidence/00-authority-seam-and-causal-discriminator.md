# AOF-01 — authority seam and causal discriminator

**ACT:** ACT-CLINEMM-ASSURANCE-OBLIGATION-FEASIBILITY-01 · **Short ID:** AOF-01
**Mode:** BOUNDED_RECON_REPRODUCTION_AND_CONDITIONAL_REPAIR
**Evidence class:** `REAL_PRODUCTION_SEAM` (real compiled Elm kernel + real
`TaskWorkLedgerCoordinator` + real model-facing `task_work_ledger` tool), plus
`STRUCTURAL` for the source-bound contract claims.

---

## 1. Identity

```
REPOSITORY=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
BRANCH=main
ENTRY_HEAD=07f41f227a85c6622e8c4a546c8026a11faa62f9
PROTECTED_STASH=stash@{1} "SEP01-baseline-vscode" (untouched)
WORKTREE_AT_ENTRY=CLEAN
ELM_ENTRY_SOURCE=apps/vscode/elm/task-work-ledger/src/{Main,Domain,Transition,Codec}.elm
CANONICAL_KERNEL_PRODUCER=apps/vscode/elm/task-work-ledger/scripts/build-elm.sh (elm 0.19.2)
COMPILED_KERNEL_PATH=apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js
COMPILED_KERNEL_SHA256_AT_ENTRY=5af24ffa32d46ec05053b951897b2bb051fcfa9f449d7e7289a36b701e8bc1b9
```

Source/bundle freshness was **verified by digest**, not by mtime: every
`src/*.elm` file's sha256 matched its `.sha256` sidecar, and the bundle sidecar
matched `vendor/task-work-ledger.js` at entry.

Incident anchors were used only as history: `ESR_R01_REFERENCE=e670fc5f…`,
`INCIDENT_RUNTIME_SOURCE_HEAD=0a6401444` (`4.1.26-0a6401444`). The incident
archives were read from `~/Downloads`
(`clinemm-incident-manual-incident-mxlfa9lo-2-2s699t.zip`,
`…-mxlf8q5b-1-bhemq6.zip`); both report
`completionPolicy=semantic_attestation_authorized` and a `root` item that ends

## 2. Source-bound assurance contract

| Boundary | File / symbol | Authority | Input | State / result |
|---|---|---|---|---|
| Condition classification | `host-verification.ts:classifyVerificationCondition` | host | `verificationCondition` | `machine_checkable` \| `malformed_machine_condition` \| `semantic_claim` \| `absent` |
| Completion contract | `host-verification.ts:contractForItem` | host | committed item | `absent` ⇒ `semantic_claim` with claim text `no authorized completion condition for <id>` |
| Assurance derivation | `host-verification.ts:deriveEffectiveAssurance` | host | contract + policy | non-`semantic_claim` ⇒ `host_verification`; `semantic_claim` + `semantic_attestation_authorized` ⇒ `semantic_attestation` (a model request may only STRENGTHEN) |
| Request admission | `Transition.elm:requestVerification` / `mayRequestVerification` | kernel | item state | `pending`/`in_progress`, or `decomposed` with children resolved ⇒ `awaiting_verification`, `pendingRequestRevision = rev+1`, active slot cleared |
| Result application | `Transition.elm:consumeVerification` | kernel | host receipt | `verified`⇒`Verified` (request cleared); `unverified`⇒`InProgress` (request cleared); `unavailable`⇒`AwaitingVerification` (**request preserved**) |
| Attestation admission | `Transition.elm:attestCompletion` | kernel | policy, assurance, state, conditionId, evidence, account, request identity | ⇒ `Attested`; requires `completionPolicy=SemanticAttestationAuthorized` **and** `assurance=AllowSemanticAttestation` **and** `state == AwaitingVerification` **and** ≥1 resolved / 0 unresolved evidence refs **and** non-empty account **and** `payload.requestRevision == pendingRequestRevision` |
| Settlement composition | `ledger-tool.ts` `case "attest_completion"` | host adapter | one model intent | opens a request **only when `pendingRequestRevision === null`**, then attests |
| Completion authority | `Transition.elm:evaluateCompletion` | kernel | committed ledger | `verified` and `attested` both count as settled; any outstanding mandatory item holds completion |

### Direct answers to W0.3

1. **Authorizes a semantic obligation?** The HOST-established `completionPolicy=semantic_attestation_authorized` plus a `semantic_claim` contract; the model can grant itself neither.
2. **Completion condition identity?** `conditionId` from the immutable `verificationCondition`.
3. **Request mandatory before attestation?** Yes — `state == AwaitingVerification` **and** a matching `pendingRequestRevision` are admission guards.
4. **Mechanical verification required / optional / inappropriate?** Inappropriate: the host has no authority over prose and answers `unavailable` **by design**; the semantic route is the authorized one.
5. **What is an open request?** `pendingRequestRevision ≠ null` while `state == AwaitingVerification`.
6. **Which transition consumes it?** A verdict (`consumeVerification`), an attestation (`attestCompletion`) — and, after this ACT, any transition that leaves the awaiting window.
7. **Can a legitimate attestation follow `unavailable`?** **Yes, directly** (witness A). `unavailable` does NOT consume the request.
8. **What stops a machine requirement using that route?** `assuranceRequirement ≠ AllowSemanticAttestation` ⇒ `HostVerificationRequired`.
9. **Result application owner?** The kernel (`consumeVerification`); the coordinator derives the contract and dispatches.
10. **Final settlement owner?** The kernel alone.
11. **Does model-facing instruction match?** It did **not** in the stranded state: it prescribed “Resend attest_completion … the host opens the request”, which was impossible (§4).
## 3. Executed orderings (real production seam)

Semantic root, prose condition, `semantic_attestation_authorized`, evidence file
inside the observation authority. Every verdict below is produced by production code.

| # | Sequence | Observed result |
|---|---|---|
| **A** | `request_verification` → `attest_completion` | receipt `unavailable`; state `awaiting_verification`; **attestation COMMITTED** ⇒ `attested` |
| **C** | `attest_completion` alone (composed) | request + `unavailable` + attestation inside one call ⇒ **COMMITTED** `attested` |
| **D** | machine condition `exists:<missing>` → `request_verification` → `attest_completion` | receipt **`unverified`** (a decidable fact, *not* `unavailable`); assurance `host_verification`; attestation **refused** (`attestation_not_admissible`) |
| **B** | `request_verification` (`unavailable`) → **`select`** → `attest_completion` | **REFUSED `attestation_without_request:root`** — permanently |

Both A and C succeed, so the historic "success after a fresh request" was **not**
the only legal order. The differentiator is not verdict ordering; it is **a state
transition that leaves the awaiting window**.

## 4. Isolated causal mechanism (W2)

After an `unavailable` verdict the committed item is:

```
state=awaiting_verification   pendingRequestRevision=2   activeItemId=null
```

`select root` — an ordinary resumption, admitted by `eligibilityRefusal` because
`AwaitingVerification` is an open state — commits:

```
state=in_progress             pendingRequestRevision=2   ← STALE IDENTITY SURVIVES
```

That pair is **jointly unsatisfiable**:

* the composed adapter opens a fresh request **only if** `pendingRequestRevision === null` → it does not;
* the kernel admits an attestation **only if** `state == AwaitingVerification` → it does not.

Neither side can move, so the refusal repeats forever, and its `nextStep`
("Resend attest_completion … the host opens the request") is **false** — exactly
the incident's repeated verification/attestation cycle. Recovery happens only by
issuing an explicit fresh `request_verification`, verbatim what the final incident
report describes.

Reachability was confirmed on the block path too: `report_blocker` →
`state=blocked, pendingRequestRevision=2`; `resolve_blocker` →
`state=pending, pendingRequestRevision=2` → the same permanent refusal.

### Durability consequence (second symptom, one cause)

The stranded snapshot **fails the host's own invariant**:
`contracts.ts:snapshotValid` requires `active.pendingRequestRevision === null`,
and the observed snapshot had `active=root` with a live request. Reopening the
session threw `durable ledger snapshot does not satisfy the snapshot invariants`
— the kernel could commit a state its own host refuses to restore.

### Necessity

| Variant | Compiled kernel SHA256 | C02 / C02b / C02c |
|---|---|---|
| Incumbent (entry) | `5af24ffa…` | RED — strand reproduced |
| Repair only | `64fb3fc3…` | **GREEN** |
| Repair removed again | `923d4c36…` | RED — strand returns |
| Repair restored | `64fb3fc3…` | **GREEN** |

Only the repair changed; every authority-conservation witness (C04 / C08 / C09 /
C11 / C14) passed in **both** states.

## 5. Corrections to the incident hypothesis

* "The unavailable result consumed the verification request" — **FALSE** at the
  kernel: `consumeVerification` preserves `pendingRequestRevision` for
  `unavailable`. The real mechanism was a stale identity surviving a state change.
* The ESR-01 blocked root additionally **lacked an authorized completion
  condition** (claim text `no authorized completion condition for root`). That is
  a truthful independent classification, not the settlement defect: such an
  obligation is still `semantic_claim` and attestation-eligible once it holds
  evidence.
* `unavailable` ≠ `verified`, ≠ failed, and ≠ newly authorized — unchanged.
