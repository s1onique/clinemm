# W3 — Formal producer, executed model oracle and production correspondence

## Frozen predecessor identity (byte-preserved, verified by the producer)

| Model | SHA-256 | Status |
| --- | --- | --- |
| `tools/formal-verification/verification/aa0502.scoped-integrity-authority.dfy` | `2c22a2101b8f0675756c911ef8d876844de14b8ddae0aa58e571da1c32033b03` | unchanged (matches historical observation) |
| `tools/formal-verification/verification/aa02c5.baseline-relative-conservation.dfy` | `e43285864217f9fc80a04c566cb33ab6c0b3caeba13dc3c48d63d9e771f37e14` | unchanged |

## Successor model (added, additive)

`tools/formal-verification/verification/aa0502c2.protection-binding.dfy`
SHA-256 `61fc9d9f7291b82bae0bf0a36b7b43925c28c14bd9f78674d2a44f261c82515f`.
It `include`s the frozen AA-05-02 parent model byte-unchanged and adds ONLY the
protection-evidence binding relation:

- `ProtectionSource { workspaceTrusted, backendDiscoverable, independentEnforcementInForce, operationClassMatches }`
- `ProtectionEstablished(s) = independentEnforcementInForce && operationClassMatches`
  (workspace trust and backend discoverability are NOT inputs)
- `BoundAuthority` = the repaired adapter: `protectionInForce = TrustPrerequisiteSatisfied(s) && ProtectionEstablished(s)`
- `BrokenTrustBoundAuthority` = the reviewed defective binding (`workspaceTrusted`)
- `BindingState { Established | Missing | Unknown | Stale | Invalidated }` + `StateAuthority`
- Obligations: `B1_TrustAloneCannotEstablishProtection`, `B1_TrustAloneRefusesAllMembers`,
  `B2_BackendDiscoverabilityAloneCannotEstablishProtection`,
  `B3_WrongOperationClassCannotEstablishProtection`,
  `B4_AdmissionRequiresIndependentProtection`,
  `B5_NonEstablishedBindingConfersNoAuthority`,
  `B6_LostProtectionRefusesRatherThanDowngrades`,
  `B7_RepairedBindingConservesAuthorizedLifecycle`
- Proof-sensitivity control: `Mutant_TrustConflationIsDetected` proves the defective
  binding ADMITS the case the repaired binding refuses.
- Non-vacuity witnesses: `WitnessPermittedAbstractInput`,
  `WitnessMissingProtectionWithTrustedWorkspace`, `WitnessRevokedAuthority`,
  `WitnessTruthfulFailure`, `WitnessLostProtectionAtUse`.

## Verification receipt (`aa0502c2-formal-verify.log` + `aa0502c2-formal-verify-receipt.json`)

- Dafny 4.11.0
- `VERIFY_EXIT=0 VERIFIED=25 ERRORS=0 TIMEOUTS=0`
- `AUDIT_EXIT=0 AUDIT_FINDINGS=0`
- `NO_BYPASS_STATIC_SCAN=CLEAN`
- `LEMMA_COUNT=10 WITNESS_METHODS=5`
- `REQUIRED_ROSTER successor=9 missingSuccessor=0 witnesses=5 missingWitnesses=0 predecessorMismatch=0`
- `AA0502C2_FORMAL_VERIFY=PASS` — receipt bound to subjectHead `64d9bb832061313d904cc81193905a10c3ada790`
- Construction rule observed: no `assume`, no `{:axiom}`, no `{:verify false}`, no
  `expect`, no bodyless declarations; no assumption asserts the desired result; the
  predecessor contract is not altered.

## Executed model oracle

`tools/formal-verification/verification/aa0502c2.correspondence-harness.dfy` is
compiled and EXECUTED (`dafny translate py --include-runtime` → `python3`; build log
`oracle/build.log`, verifier output `4 verified, 0 errors`). It emits 11 `C2_ROW` rows
(`oracle/c2-model-oracle-rows.txt`) for the frozen row set `C2-R1..C2-R11`.

## Production observation producer

`apps/vscode/src/sdk/scoped-integrity-c2-production-observation.test.ts` drives the
real adapter + typed tool and emits the same 11 row keys
(`oracle/c2-production-rows.txt`). No interception, no fabricated counters; fields not
observable at the boundary are printed `unobserved`.

## Comparator (`aa0502c2.correspondence-check.ts`) — canonical run

Entry point:
`bun tools/formal-verification/verification/aa0502c2.correspondence-check.ts --model-rows ... --production-rows ... --model ... --harness ... --receipt ...`

Observed output (`aa0502c2-correspondence.log`, receipt `aa0502c2-correspondence-receipt.json`):

- `REQUIRED_ROWS=11 ROWS_COMPARED=11` (complete coverage, unique ids, 0 missing model rows, 0 missing production rows)
- `FIELDS_COMPARED=88 MISMATCHES=0` (shared fields: status, admitted, verified, mismatch, refused, terminals, replayAdmissions, replayTerminals)
- `UNOBSERVED_FIELDS=22` (published + waits on all 11 rows — reported as an OPEN qualification dimension, never silently equated)
- `SENSITIVITY_CONTROLS planned=5 detected=5 allDetected=true` — protection (2 controls), decision, result, lifecycle
- `UNPERTURBED_AFTER_CONTROLS_MISMATCHES=0`
- `AA0502C2_CORRESPONDENCE=PASS`
- Oracle rows bound to model + harness digests in the receipt identity block.

## Honest limitation

Formal abstraction is NOT a proof of runtime OS enforcement. The implementation
correspondence boundary is `scoped-integrity-host.ts` (adapter) and
`scoped-integrity.ts` (kernel). The comparator's PASS covers the executed typed-boundary
rows only; the composed-lifecycle `published`/`waits` fields remain unobserved, and the
positive composed witnesses remain blocked on the missing native-read protection
contract (see `w2-lifecycle-and-l1-l10.md`).
