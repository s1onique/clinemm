# ACT-CLINEMM-VE-BRQ-04-C3-C2 — Settlement boundary, owned authority, ordering invariant and limits

## Owned authority (actual owners, unchanged by C3-C2)

| Concern | Production owner |
| --- | --- |
| Paired evidence authority (baseline epoch, canonical anchors, comparison authorization, candidate occurrence, paired admission, owned settlement evidence) | `apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation.ts` (`BroPairedEvidenceAuthority`, `resolveSettlementEvidence`) |
| Frozen pure decision relation (PASS / BASELINE_PRESERVED / REGRESSION / INDETERMINATE, `admitBroCredit`) | `apps/vscode/src/sdk/task-work-ledger/baseline-relative-decision.ts` — SHA-256 `cc4496babf2824dafa4e1b2a2c53982b6b318a2f67a34cd8ba03f963d3a2367e` (frozen, unmodified) |
| Host-owned settlement mapping + assurance policy + bounded repeat consistency | `apps/vscode/src/sdk/task-work-ledger/baseline-relative-settlement.ts` (`decideBroRelativeSettlement`, `BRO_BOUNDED_REPEAT_MIN_OBSERVATIONS=2`, `BRO_REQUIRED_ASSURANCE_LEVELS={host_verification:1}`, `BRO_PROVIDED_ASSURANCE_LEVELS={LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION:1}`) |
| Host admission + settlement route + serialized consuming effect | `apps/vscode/src/sdk/task-work-ledger/coordinator.ts` (`admitBaselineRelativeObligation`, `settleBaselineRelativeObligation`, `runBaselineRelativeConsume`) |
| Activation policy + registry | `apps/vscode/src/sdk/task-work-ledger/activation-policy.ts` (`resolveBaselineRelativeAdmissionMandate`) and `apps/vscode/src/sdk/dogfood-feature-profile.ts` (`twl-baseline-relative-admission`) |
| Typed v4 relative receipt / durable state | compiled Elm kernel `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js` (`consume_verification`) + `SidecarTWLSnapshotStore` |

## Ordering invariant and the exercised consuming boundary

INVARIANT: **a committed relative receipt represents an eligible authority state at the defined consuming event; a refused settlement has no committed verification effect.**

The consuming event is the serialized `consume_verification` transition in `runBaselineRelativeConsume` (`coordinator.ts:967-1064`). Inside that serialized `run(...)` pre-check, against the exact snapshot the transition applies to, the guard:

1. re-checks the effective activation mandate (`relative_settlement_disabled`);
2. requires the live item to be the same `baseline_relative` item in `awaiting_verification` with identical conditionId / pendingRequestRevision / taskId / sessionId (`relative_settlement_request_stale`);
3. **re-resolves** the authority-owned evidence (`resolveSettlementEvidence`) and requires the authority's current epoch / baseline / authorization revision / evaluation identity to equal the admitted handoff and that evaluation not superseded (`relative_settlement_authority_stale` / `relative_settlement_authority_unresolved`);
4. **re-derives** the canonical decision (`decideBroRelativeSettlement`) and requires `eligible`, the same `relativeResult`, and `sameRelativeBinding(derived, expected)` and `sameRelativeBinding(derived, carried)` (`relative_settlement_decision_stale`).

Only when the guard returns `null` does the kernel transition commit the typed relative receipt.

### Executed ordering witnesses (not a claim of commit-time linearization by the pre-check alone)

- **S05 (C3-C1)**: a legitimate fresh comparison authorization is queued AFTER the canonical decision was derived and BEFORE the serialized consuming effect; the effect-time re-resolution refuses with `relative_settlement_authority_stale:<eval>` (resolution calls == 2) and ZERO committed state (state unchanged, 0 receipts, revision unchanged), while the adjacent valid control through the same wrapper shape commits a typed relative pass receipt (resolution calls == 2). `task-work-ledger.brq04c3c1.settlement-authority.test.ts` — GREEN on the final subject.
- **Q09 (C3)**: supersession and operator disable between decision and effect each refuse with zero effect; preserved distinctly.
- **S04 (C3-C1)**: the obligation association is bound BEFORE the candidate evaluation; settlement VALIDATES the stored association against the consuming request and never fills it from the destination ledger; an obsolete association refuses (`relative_settlement_binding_stale`) with zero effect and a fresh legitimate successor settles.
- **S03 (C3-C2, new)**: at-most-one committed relative receipt for the authorized pending request; duplicate consumption refused (`verification_request_required:rel-1`) with unchanged revision; a separate valid request (rel-2) remains eligible and commits; durable readback conserves one receipt per item.

### Boundary limits (recorded, never claimed stronger)

- The guarantee is **bounded, in-process, local, host-owned committed-subject qualification**. The Elm formal proof is bounded and does not prove runtime I/O or concurrency.
- Agreeing independent repeats are **bounded empirical stability evidence** within the approved family, not a universal flakiness/determinism proof.
- The owned environment identity `bro-owned-environment:<policyRevision>:<executableDigest>:<checkDefinitionDigest>` is a **bounded compatibility identity**, not proof of OS isolation or environmental equivalence.
- Report provenance, OS isolation, continuous integrity and durable cross-restart BRQ evidence authority remain **NOT_ESTABLISHED**; durable historical receipt readback is not durable evidence authority.
- No crash-atomicity, global transaction service, or distributed exactly-once guarantee is claimed or implied.
- Absolute verification remains independent: a relative PASS / BASELINE_PRESERVED is never an absolute pass, and the absolute validator still refuses completed failing manifests (S01/Q02).
