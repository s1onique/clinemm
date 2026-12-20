# ACT-CLINEMM-VE-BRQ-03 → BRQ-04 work order

## 1. Production-ready interfaces delivered (owner: host evidence boundary)

Module: `apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation.ts`

- `extractBunJunitObservation({ xml, selection }) -> BroStructuredExtraction`
  bounded (8 MiB / 20k elements / depth 16 / 2k cases / attribute 16 KiB) structural tree
  parser; structural case association; canonical case key; bounded failure signatures.
- `BroPairedEvidenceAuthority` (created and held by the HOST; a capped in-process capability):
  - `captureObservation({ expectation, manifestPath }) -> BroObservationAdmission` — the host
    reads manifest + artifact bytes itself, records an anchor, validates shape/identities/
    conservation/artifacts/report/terminal corroboration and produces a `BroObservationBinding`;
  - `establishBaseline({ observations })` / `replaceBaseline({ observations })` — explicit,
    monotonic epoch, complete required inventory from the baseline observation, clears the
    current comparison;
  - `authorizeComparison({ candidateCommitOid, candidateTreeOid, candidateInvocationId,
    admitsNewCases?, requiredAssurance? })` — mints a fresh evaluation occurrence BEFORE the
    candidate runs; supersedes the previous authorization;
  - `admitPairedEvidence({ baseline, candidate, authorizationRevision, evaluationId }) ->
    BroPairedAdmission` — one coherent snapshot, revalidation of both anchors, exact ordered
    comparison, inventory policy, typed refusal reason;
  - `snapshot()` — current trusted state (epoch, baseline observation id, required inventory,
    current authorization/evaluation, superseded evaluations, event sequence).
- `corroborateBroTerminalObservation(...)` — the bounded terminal rule;
- `broFailureEquivalence(...)` — known_equal / known_different / unknown / not_applicable.

Handoff: `BroPairedEvidenceHandoff` (`kind: "admitted_pair_evidence"`) carries epoch, revision,
`evaluationId`, both observation ids, both bindings (with anchors and terminal facts), the
required inventory, the inventory policy, the ordered admitted case keys, per-case outcomes and
signature equivalence, stability, admission event sequence, assurance class and explicit limits.
`absoluteCredit: "not_issued"`, `settlement: "not_performed"`.

## 2. Real selected caller / consumer path for BRQ-04

- Producer: `runCommittedSubjectQualification` (committed-subject route) — unchanged.
- Evidence capture: `BroPairedEvidenceAuthority.captureObservation` (this ACT).
- Decision correspondence (BRQ-04): pure TS relation over `BroPairedEvidenceHandoff` reproducing
  the corrected C1 model (`Comparable`, `InventoryConserved`, `MatchesScopeAuth`,
  `TerminalConsistent`, `AdmitRelative` over `AuthAuthority(ctx)`).
- Ledger/consumer side: `obligation-verification-binding.ts` (`bindObligationVerification`) and
  `obligation-verification-settlement.ts` (`settleObligationFromExecutableEvidence`), plus
  `local-qualification-authority.ts` (local route) — none of these were modified here.
- Gate registration point: BRQ-04 owns canonical composition qualification; no new mandatory
  packaging gate or verification-pack predicate was introduced by BRQ-03 (success criterion
  vocabulary stays `exit_status_zero` for absolute verification; the relative path must NEVER
  emit an absolute pass receipt).

## 3. Obligations carried forward to BRQ-04

1. **Fresh candidate invocation per comparison revision.** `authorizeComparison` mints a new
   `evaluationId` and supersedes the previous one; BRQ-04 must revalidate the CURRENT revision and
   evaluation at settlement, never a cached paired receipt.
2. **Same-epoch supersession.** A successor authorization invalidates the previous one; an old
   candidate observation cannot settle the successor.
3. **Current state revalidation at settlement.** The authority is in-process and run-scoped: trust
   is lost on restart. Settlement must read current state (`snapshot()` + anchor revalidation via
   `admitPairedEvidence`) inside the same host process, or establish a durable host authority.
4. **Persistence / atomicity / currentness (UNRESOLVED).** Nothing here proves durable
   cross-restart integrity, effect-time linearization, or concurrent-caller safety. To establish
   them, BRQ-04 would need an incumbent durable host store (e.g. `StateManager`-backed record) plus
   an explicit concurrency/linearization argument; this ACT does NOT claim it.
5. **Non-interference with absolute credit.** The relative path must not alter the absolute
   validator or grant absolute credit; a completed failure stays non-pass under the existing
   contract. BRQ-04 must keep that boundary and add negative controls at the settlement seam.
6. **Bound the assurance honestly.** Every handoff records `reportProvenance`, `osIsolation`,
   `continuousIntegrity`, `durableCrossRestartIntegrity` as `NOT_ESTABLISHED`. Production
   settlement must not read a paired admission as an attested execution.
7. **Compatibility.** Selection/check/runner/policy must match the authorization; an oracle or
   environment change is a distinct authorized identity, not a mutable caller option. BRQ-04 must
   decide how a changed test/oracle definition is authorized as a new baseline epoch.
8. **Obligation binding.** v1 carries task identity only; BRQ-04 must bind the real
   task/session/item/request (C1 `ObligationBinding`) before any settlement use.

## 4. Limitations of the delivered scope (explicit)

- One bounded family: pinned Bun junit reporter over one host-selected committed-subject test
  selection. Not a general JUnit library, not a runner abstraction.
- Terminal rule is a bounded Bun-family policy, not a universal runner law.
- Failure equivalence is bounded to (failure `type`, normalized `message`); unknown stays unknown.
- Retry/repeat ambiguity: no retry-until-green policy; duplicate logical keys refuse the report.
- Report provenance is NOT authenticated (the report is produced while workload code runs).
