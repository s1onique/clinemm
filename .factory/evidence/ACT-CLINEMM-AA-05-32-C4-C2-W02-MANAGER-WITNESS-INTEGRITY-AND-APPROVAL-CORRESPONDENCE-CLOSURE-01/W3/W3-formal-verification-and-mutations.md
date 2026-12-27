# W3 — Dafny verification, audit and one-site semantic mutations

New additive files (no parent byte edited):

- `tools/formal-verification/verification/aa0532c4c2.w02-residual-composition.dfy` (residual model, MODEL_ONLY)
- `tools/formal-verification/verification/aa0532c4c2.correspondence-harness.dfy` (compiled executable oracle)
- `W3/mutation-campaign.py`, `W3/mutation-rows.txt` (this campaign's script and raw rows)

Frozen parent artefacts unchanged (W0 confirmed their manifest digests): C4 model
`aa0532c4.w02-exact-output-retention.dfy` `33b3ca84…` and C4 harness
`aa0532c4.w02-correspondence-harness.dfy` `d1005f0f…`. They were re-verified and re-audited
FRESH on this subject, not assumed from the parent run.

## 1. Fresh verification + audit receipts (dafny 4.11.0, `/run/current-system/sw/bin/dafny`)

| File | `dafny verify` | `dafny audit` |
| --- | --- | --- |
| C4 model (frozen) | exit 0 — `28 verified, 0 errors` | `0 findings` |
| C4 harness (frozen) | exit 0 — `1 verified, 0 errors` | `0 findings` |
| residual model (new) | exit 0 — `54 verified, 0 errors` | `0 findings` |
| residual harness (new, executable) | exit 0 — `1 verified, 0 errors` | `0 findings` |

`dafny run --target:py tools/formal-verification/verification/aa0532c4c2.correspondence-harness.dfy`
→ `Dafny program verifier finished with 1 verified, 0 errors` plus 7 oracle rows (see W4).

No-bypass scan: the residual model and harness contain no `assume`, `axiom`, `extern` or
`{:verify false}`. Zero timeouts, zero unexplained audit findings, no vacuous preconditions
(each theorem family carries non-vacuity witnesses: `PositiveRefusalWitnessExists`,
`PositiveApprovedDispatchWitnessExists`, `PositiveExactArtifactWitnessExists`,
`NegativeExactArtifactWitnessesExist`, `F2_LawfulReceiptPathIsReachable`).

Honest tooling note: the `dafny verify` invocations that report `0 errors` also carry the host
diagnostic `outcome=CONTAINMENT_UNAVAILABLE … readiness=UNKNOWN`. The reported verifier result
is an ordinary executable observation; it is not host-certified containment.

## 2. Coverage map (required theorem families F1–F6)

| Family | Modelled relation | Theorems |
| --- | --- | --- |
| F1 owner identity | `ResolveOwner` (provenance, never backfilled), `SameOwner`, `Observe`, `ReceiptOwnerOf` | `F1_AbsentReceiptIsNotFound`, `F1_ForeignWithPresentReceiptIsRefused`, `F1_MatchingOwnerReachesReceipt`, `F1_AbsentProvenanceIsNotBackfilled`, `F1_RecordedProvenanceIsCarried` |
| F2 bounded eviction | `DropOldest`, `BoundedAppend`, `RetainedStdout`, `EvictedObservationPayload` | `F2_CapOneEvictsOnlyTheOldest`, `F2_PreEvictionContentIsObservable`, `F2_EvictedReceiptClaimsNoRetainedOutput`, `F2_LawfulReceiptPathIsReachable` |
| F3 status/readback conservation | `ObserveEffect`, `ObserveTwice` | `F3_StatusNeverDispatchesOrStarts`, `F3_StatusNeverFabricatesPayload`, `F3_RefusedReadConsumesNothing`, `F3_ConsumptionIsNotALaunch`, `F3_RepeatedRetainedObservationIsConserved` |
| F4 approval ordering/identity | `Response`, `MayDispatch`, `DispatchEffect` | `F4_PendingCannotDispatch`, `F4_DeniedCannotDispatch`, `F4_ForeignApprovalCannotAuthorize`, `F4_ConsumedApprovalCannotDispatchAgain`, `F4_MatchedApprovalRequiresReceivingPrerequisites`, `F4_MatchedApprovalWithPrerequisitesDispatchesExactlyOnce`, `F4_BlockedDispatchIsNotAStart` |
| F5 artifact composition | `LaunchEffect`, `ResidualAfter`, `ArtifactEvidence`, `ClaimExact` | `F5_PreLaunchRefusalCreatesNothing`, `F5_PostStartFailureMayLeaveResidual`, `F5_StartedLaunchHasOneStart`, `F5_ClaimRequiresIndependentByteEquality`, `F5_TextDigestExistenceAreInsufficient`, `F5_ClaimRequiresSameInvocationJoin`, `F5_DigestCoincidenceIsNotByteEquality` |
| F6 authority/evidence framing | `Authority`, `FromReadAndTaskAll`, `CiteReceipt` | `F6_ReadAuthorityGrantsNoWriteOrRevert`, `F6_CitingAReceiptAddsNoAuthority`, `F6_VerdictPhasesAreDistinct` |

Scope framing kept explicit: OS/native containment, filesystem/hash truth and independent
observation provenance are EXTERNAL PREMISES and are not proved by this model. Abstract
decisions, dispatch attempts, starts, effects, retained bytes/text, compact-receipt existence
and ownership are separate fields — no idealized feature absent from the real seam is asserted.

## 3. One-site semantic mutant campaign (new residual campaign, roster frozen before execution)

Command: `python3 …/W3/mutation-campaign.py` → raw rows `W3/mutation-rows.txt`.
Method: each arm applies EXACTLY ONE replacement (site occurrence count asserted `== 1`) to a
byte copy of the residual model inside an isolated `mkdtemp` directory, runs `dafny verify` on
that copy, and records the raw exit plus the failing lemma (line→lemma attribution). Parse
errors, crashes and tooling failures are NOT counted as kills. The baseline bytes were never
modified; the baseline digest was recomputed identical after the campaign and re-verified GREEN.

Baseline: `RESTORED bytes_identical=True verify_exit=0 zero_errors=True`.
Result: **TOTAL arms=17 killed=17 survivors=0** (all 17 exits `verify_exit=4`, `parse_error=False`).

| Arm | Fault | Designated lemma (killed) |
| --- | --- | --- |
| K01 | missing owner accepted or backfilled | `F1_AbsentProvenanceIsNotBackfilled` |
| K02 | foreign owner allowed with existing receipt | `F1_ForeignWithPresentReceiptIsRefused` |
| K03 | absent receipt equated with present foreign receipt | `F1_AbsentReceiptIsNotFound` |
| K04 | evicted receipt claims retained output | `F2_EvictedReceiptClaimsNoRetainedOutput` |
| K05 | nonempty pre-eviction payload collapsed to empty | `F2_PreEvictionContentIsObservable` |
| K06 | status/readback increments the dispatch counter | `F3_StatusNeverDispatchesOrStarts` |
| K07 | receipt consumption fabricates a payload | `F3_StatusNeverFabricatesPayload` |
| K08 | pending response permits dispatch | `F4_PendingCannotDispatch` |
| K09 | denied response permits dispatch | `F4_DeniedCannotDispatch` |
| K10 | stale/foreign approval authorizes another request | `F4_ForeignApprovalCannotAuthorize` |
| K11 | duplicate response permits extra dispatch | `F4_ConsumedApprovalCannotDispatchAgain` |
| K12 | matched approval bypasses receiving prerequisites | `F4_MatchedApprovalRequiresReceivingPrerequisites` (+ `F4_BlockedDispatchIsNotAStart`) |
| K13 | attempt/refusal treated as start | `F5_PreLaunchRefusalCreatesNothing` (+ `PositiveRefusalWitnessExists`) |
| K14 | text/digest substitutes for byte equality | `F5_ClaimRequiresIndependentByteEquality` |
| K15 | artifact claimed without same-invocation join | `F5_ClaimRequiresSameInvocationJoin` |
| K16 | read/reference grants write/revert authority | `F6_ReadAuthorityGrantsNoWriteOrRevert` |
| K17 | post-start failure implies zero residual | `F5_PostStartFailureMayLeaveResidual` |

The inherited C4 17/17 campaign and the C4-C1 comparator controls are historical and do NOT
discharge this roster; this table is the new residual campaign executed on this subject.
