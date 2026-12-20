# ACT-CLINEMM-VE-BRQ-03-C1 — BRQ-04 Work-Order Update (concise)

This delta narrows and strengthens the predecessor `BRQ03-BRQ04-WORK-ORDER.md`; it does
not authorize BRQ-04 (HOLD until separately issued) and issues no verdict, credit or
settlement.

## 1. Changed production interface facts BRQ-04 must consume

- `captureObservation` now admits ONLY baseline observations. A subject observation is
  produced exclusively by `BroPairedEvidenceAuthority.launchAuthorizedCandidate` (the
  host-only orchestration adapter around the incumbent producer) and is bound to an
  owned evaluation occurrence (evaluation id + authorization revision + epoch + actual
  `CommandJobManager` job id + launch/capture event sequences).
- `authorizeComparison` is still the explicit pre-launch authorization. It mints a fresh
  revision + evaluation id and supersedes the previous authorization. A successor
  authorization (even same epoch, same source, same invocation string) has NO occurrence
  until it launches one; old observations cannot settle it.
- `admitPairedEvidence` resolves both supplied bindings against host-owned canonical
  records (exact complete binding equality), revalidates the retained manifest AND
  structured artifact bytes against the capture anchor, checks the accepted baseline
  anchor ids / observation identity, and requires the current evaluation's captured
  occurrence to match anchor, observation id, job id, terminal facts and the strict order
  authorization < launch < capture.
- Returned snapshots, inventories, authorizations, launch views and handoffs are copies
  or deep-frozen values; mutating a returned view cannot change authority state.

## 2. Obligations BRQ-04 inherits (updated)

1. Revalidate CURRENT revision/evaluation/occurrence at settlement; never a cached pair.
2. Same-epoch supersession invalidates prior candidate evidence; a successor must launch
   its own occurrence.
3. In-process/run-scoped authority only: durability, restart survival and settlement-time
   linearization remain UNRESOLVED and must be addressed by BRQ-04 if needed.
4. Real launch chronology is host-observed event order + job correlation, not
   cryptographic launch attestation; do not upgrade it to attested execution.
5. Preserve absolute non-interference (clean receipt valid; completed failures non-pass).
6. Every handoff still records `reportProvenance`, `osIsolation`, `continuousIntegrity`,
   `durableCrossRestartIntegrity` as `NOT_ESTABLISHED`.
7. Check/runner/selection/policy compatibility and authorized inventory policy stay
   authority-owned; a changed oracle/test definition requires an explicit new baseline.
8. Obligation binding remains v1 (task identity only); BRQ-04 must bind task/session/
   item/request before settlement use.
9. New for C1: a relative decision path must not rely on `captureObservation` for a
   candidate; it must use an authorized launch occurrence. A missing/foreign occurrence
   refuses (`evaluation_occurrence_unbound` / `evaluation_occurrence_mismatch`).

## 3. Exact reopen condition for BRQ-04

BRQ-04 may be separately authorized only after D1 is accepted for this ACT: the bounded
host authority admits a candidate only from its own authorized launch occurrence, the
selected witness suite / incumbent CSQ02A / formal gate / hygiene / typecheck are green
on the committed subject, and no new P0 is open.
