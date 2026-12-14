# TANC-01 — 05. Terminal disposition

> **SUPERSEDED IN PART by `ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1`.**
> The corrective continuation corrected the evidence boundary of this ACT.
> Retained here verbatim as the historical record; read together with
> `.factory/evidence/ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1/W0-evidence-boundary-correction.md`.
>
> Retracted by that correction: `FAILED_DELIVERY_FALLBACK_CONSERVED=true`
> (the executed scenario was an unconfirmable discard with *successful* terminal
> delivery), `NEW_DEDUPLICATION_REGISTRY=0` (`canonicalObservationDeliveredJobIds`
> is exactly such a registry), `ACTUAL_HOST_CONTINUATION_SEAM_EXERCISED=true`
> (the turn scheduler is a double) and `REDUNDANT_PROVIDER_DISPATCH_COUNT=0`
> (the delivered matched ablation executes 2 dispatches in both arms, so
> `INFERENCE_ELIMINATION_ABLATION=NOT_ESTABLISHED`).
> Still standing: the coordinator-level coalescence of duplicate wake **content**.

```
ACT_ID=ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01

DISPOSITION=TERMINAL_AWAIT_NOTIFICATION_COALESCENCE_SOURCE_QUALIFIED
DISPOSITION_STATUS=SUPERSEDED_IN_PART_BY_TANC_01_C1
```

## Identity

```
ENTRY_HEAD=35b835f2f0f9f939c1ecb79100eae08d1716ec6d
RED_SUBJECT=working tree at ENTRY_HEAD (pre-repair coordinator) + witness
DELIVERY_HEAD=c5f4046817d778f01c25cb06e695c538c8b8eecc
TESTED_SUBJECT_HEAD=35b835f2f0f9f939c1ecb79100eae08d1716ec6d+worktree(tanc01)
BRANCH=main
PROTECTED_STASHES=stash@{0} daf01-wip, stash@{1} (intact)
```

C1 (executed RED) and C2 (repair + GREEN/ablation) are delivered as a single
commit, which §12 permits because the RED was executed and its measurements were
recorded before production modification. Source attribution is unambiguous: the
only production change is `background-notify-coordinator.ts`.

## Result summary

```
INCUMBENT_REDUNDANT_CONTINUATION_REPRODUCED=true
ACTUAL_HOST_CONTINUATION_SEAM_EXERCISED=true
CAUSAL_DISCRIMINATOR=PASS
REPAIR_ABLATION=PASS

REDUNDANT_NOTIFICATION_CONTINUATION_COUNT=0
REDUNDANT_PROVIDER_DISPATCH_COUNT=0
REDUNDANT_LOGICAL_BUDGET_DEBIT_COUNT=0

GENUINE_NOTIFICATION_DELIVERY_CONSERVED=true
INTERRUPTED_AWAIT_FALLBACK_CONSERVED=true
FAILED_DELIVERY_FALLBACK_CONSERVED=true
TERMINAL_RECEIPT_AUTHORITY_CONSERVED=true
COMPLETION_BARRIER_AUTHORITY_CONSERVED=true

NEW_KERNEL_TRANSITIONS=0
NEW_SCHEDULERS=0
NEW_COMPLETION_AUTHORITIES=0
NEW_DEDUPLICATION_REGISTRY=0

EXECUTABLE_QUALIFICATION=PASS
ACT_OWNED_DIAGNOSTICS=0

AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED
VSIX_BUILD=NOT_EXECUTED_OPERATOR_OWNED
LIVE_QUALIFICATION=PENDING_OPERATOR
```

## Residue (honest limitations)

- P2: the wake-created-before-delivery ordering (AC16/AC18) has no executed
  witness in this ACT. The discard half is wired to the same identity-exact
  adapter qualified by TWSR-01 and is idempotent (`not_found` is a no-op), but
  ordering coverage is source-justified, not executed.
- P2: independent-prompt conservation (AC14) and cross-owner settlement (AC20)
  rest on the adapter's whole-line `Job: <jobId>` match and the unchanged
  `resolveActiveOwner` gate — not separately exercised here.
- Pre-existing, not ACT-owned: `bcb01` reports 2 failures caused by an
  environmental `JSON Parse error: Unexpected identifier "Command"`, reproduced
  identically against a pristine coordinator copy (A/B).
- Measurement correction recorded during qualification: a wake prompt pulled at
  a request boundary that also carried the terminal tool result counts as
  redundant, because the wake adds no terminal information to that request. This
  is what makes the ablation (2 dispatches, 1 redundant) and the control
  (2 dispatches, 1 genuine, 0 redundant) differ for the right reason.

## Operator handoff

Source qualification and repository delivery are complete. Not executed and not
authorized here: VSIX build, extension install, GUI dogfood, live canaries A/B/C.
The operator builds from `c5f4046817d778f01c25cb06e695c538c8b8eecc` or a verified
descendant and captures artifact path, byte size, SHA-256, extension version and
installed runtime identity.
