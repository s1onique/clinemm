# TANC-01-C1 — W0. Evidence-boundary correction

ACT: `ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1`
PARENT_ACT: `ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01`
PURPOSE: `DELIVERY_AUTHORITY_AND_CONTINUATION_QUALIFICATION`

This document corrects the evidence boundary of the parent ACT. It does not
withdraw the parent repair and it does not remove the parent witness. It
reclassifies five distinct measurement classes that the parent ACT collapsed into
a single "redundant inference removed" claim.

## Entry identity

```
ENTRY_HEAD=9c4f55127869927e724af95a08beba2dfd5a3f4a
ENTRY_HEAD_EQUALS_REVIEWED_EVIDENCE_HEAD=true
REVIEWED_REPAIR_HEAD=c5f4046817d778f01c25cb06e695c538c8b8eecc
REVIEWED_REPAIR_HEAD_IS_ENTRY_HEAD_MINUS_1=true
BRANCH=main
ENTRY_WORKTREE=clean (git status --porcelain=v1 empty)
PROTECTED_STASHES=stash@{0} daf01-wip, stash@{1} WIP on b2bf0c6c1 — preserved, not touched
```

Predecessor ancestry is linear and intact:
`9c4f55127 (evidence) -> c5f404681 (TANC-01 repair) -> 35b835f2f (HOBA-01-C1)
-> 60e6b1777 (HOBA-01 disposition)`.

## The five classes must not be conflated

The parent ACT reported a single outcome (`REDUNDANT_PROVIDER_DISPATCH_COUNT=0`)
and backed it with a matched ablation. Reading the delivered assertions shows the
ablation does not measure the same quantity as the claim.

| Class | Meaning | Parent ACT state |
| --- | --- | --- |
| `DUPLICATE_WAKE_CONTENT_COUNT` | wake prompts whose content duplicates terminal information already present in the same request | measured: ablation 1, repaired 0 |
| `NOTIFICATION_ATTRIBUTED_REQUEST_COUNT` | provider requests that carry a notification wake | measured: ablation 1, repaired 0 |
| `NOTIFICATION_CAUSED_ADDITIONAL_DISPATCH_COUNT` | provider dispatches that exist **only because** the notification was admitted | **not measured** |
| `NOTIFICATION_CAUSED_ADDITIONAL_LOGICAL_DEBIT_COUNT` | logical budget debits that exist **only because** the notification was admitted | **not measured** |
| `HOST_COMPLETION_COMMIT_COUNT` | completion commits by the real host completion authority | **not measured** (parent observed `AgentRuntime.status === "completed"` only) |

`DUPLICATE_TERMINAL_INFORMATION != DUPLICATE_CONTINUATION_AUTHORIZATION !=
ADDITIONAL_PROVIDER_DISPATCH != ADDITIONAL_LOGICAL_BUDGET_DEBIT`.

A wake pulled at a request boundary that already carried the terminal tool result
is duplicate **content**. That is a real and useful property, and it is what the
parent ablation actually establishes. It is not the elimination of a request.

## Corrected ablation record

The delivered ablation asserts:

```
ablation:  redundantNotificationRequests >= 1
           notificationAttributedRequests = 1
           providerDispatches = 2
repaired:  providerDispatches = 2
           admittedLogicalDebits = 2
```

Both arms execute two provider dispatches. The ablation therefore restores
duplicate wake **content** and does not restore a third dispatch.

```
ABLATION_PROVIDER_DISPATCHES=2
REPAIRED_PROVIDER_DISPATCHES=2
ABLATION_DUPLICATE_WAKE_CONTENT=1
REPAIRED_DUPLICATE_WAKE_CONTENT=0

INFERENCE_ELIMINATION_ABLATION=NOT_ESTABLISHED
```

The parent record of `incumbent.provider_dispatches = 3` and
`redundant_provider_dispatches = 1` is retained as a **historical RED
observation** and is not withdrawn. It is not, however, reproduced by the matched
ablation delivered alongside it, so it cannot carry the causal claim on its own.

## What remains established by the parent witness

```
COORDINATOR_LEVEL_COALESCENCE=QUALIFIED
DUPLICATE_WAKE_CONTENT_ELIMINATED=true
GENUINE_NOTIFICATION_DELIVERY_CONSERVED=true
INTERRUPTED_AWAIT_FALLBACK_CONSERVED=true
TERMINAL_RECEIPT_AUTHORITY_CONSERVED=true
PRODUCTION_ARCHITECTURE=ACCEPTED
```

The parent witness `terminal-await-notification-coalescence01.tanc01.red.test.ts`
is preserved unmodified. It is a valid content-level coalescence witness.

## What this document retracts

```
FAILED_DELIVERY_FALLBACK_CONSERVED=true   ->  RETRACTED (not tested)
REDUNDANT_PROVIDER_DISPATCH_COUNT=0       ->  UNQUALIFIED (class not measured)
NEW_DEDUPLICATION_REGISTRY=0              ->  RETRACTED (canonicalObservationDeliveredJobIds is such a registry)
ACTUAL_HOST_CONTINUATION_SEAM_EXERCISED=true -> RETRACTED (scheduler is a double; see W2)
```

`TANC-CONSERVATION-02` configured the discard adapter to return
`{ kind: "not_found" }` while terminal delivery **succeeded**. That is an
unconfirmable-discard case, not a failed-delivery case. It was promoted to
`FAILED_DELIVERY_FALLBACK_CONSERVED=true`, which the executed scenario does not
support. W1 supplies the actual negative control.

## Next actions owned by this correction

- W1: establish `CANONICAL_OBSERVATION_COMMITTED_DELIVERY_EQUIVALENCE`.
- W2: measure `NOTIFICATION_CAUSED_ADDITIONAL_DISPATCH_COUNT` and
  `NOTIFICATION_CAUSED_ADDITIONAL_LOGICAL_DEBIT_COUNT` on the production host
  continuation seam.
- W3: bound or eliminate `canonicalObservationDeliveredJobIds`.
- W4: re-execute and deliver.
