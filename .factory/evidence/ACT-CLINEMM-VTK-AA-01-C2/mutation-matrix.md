# ACT-CLINEMM-VTK-AA-01-C2 — M01–M20 proof-mutant matrix

Model sha256 `640f8623567b8a34be184ee3518e093420a1b24f9d36602497d216a62eb8a9d9`; baseline verified=99 errors=0; restoration sha256=640f8623567b8a34be184ee3518e093420a1b24f9d36602497d216a62eb8a9d9 ok=True; killed=21/21.
Dafny: 4.11.0. Fresh receipt: `aa01-proof-mutants-receipt.json`; log: `aa01-mutants.log`.
Each mutant applied ONE textual mutation to a disposable copy; the filtered lemma failed with exit 4 and a recognized proof failure (never parse/resolution/timeout).

| ID | Adversarial property | Expected discriminator | Result | Observed |
| --- | --- | --- | --- | --- |
| M01 | authority-context conservation (ALL composition) | AA01_CompositionConserves | KILLED | proof_failed expectedLemma=AA01_CompositionConserves errors=3 status=4 |
| M02 | hard-veto absorption | AA02_HardDenyAbsorbing | KILLED | proof_failed expectedLemma=AA02_HardDenyAbsorbing errors=1 status=4 |
| M03 | independent operator requirement preserved under ALL | AA02_IndependentRequirementBlocked | KILLED | proof_failed expectedLemma=AA02_IndependentRequirementBlocked errors=1 status=4 |
| M04 | response owner/task/epoch binding | AA06_StaleBindingInert | KILLED | proof_failed expectedLemma=AA06_StaleBindingInert errors=1 status=4 |
| M05 | at most one dispatch event per occurrence | AA07_AtMostOneDispatch | KILLED | proof_failed expectedLemma=AA07_AtMostOneDispatch errors=1 status=4 |
| M06 | pre-dispatch revocation blocks the invalid grant | AA08_PreDispatchRevokeBlocks | KILLED | proof_failed expectedLemma=AA08_PreDispatchRevokeBlocks errors=5 status=4 |
| M07 | auto-grant never manufactures own pending | AA04_AutoGrantNoOwnPending | KILLED | proof_failed expectedLemma=AA04_AutoGrantNoOwnPending errors=1 status=4 |
| M08 | independent pending survives unrelated auto-dispatch | AA09_IndependentPendingSurvivesAutoDispatch | KILLED | proof_failed expectedLemma=AA09_IndependentPendingSurvivesAutoDispatch errors=1 status=4 |
| M09 | distinct same-text occurrences are never coalesced | AA07_DistinctSameTextNotCoalesced | KILLED | proof_failed expectedLemma=AA07_DistinctSameTextNotCoalesced errors=2 status=4 |
| M10 | substituted/unbound mandatory evidence never becomes a grant | AA01_EvidenceSubstitutionRejected | KILLED | proof_failed expectedLemma=AA01_EvidenceSubstitutionRejected errors=1 status=4 |
| M11 | matching rejection settles the pending obligation | AA06_MatchingRejectionSettles | KILLED | proof_failed expectedLemma=AA06_MatchingRejectionSettles errors=1 status=4 |
| M12 | terminal rejection cannot be revived by a later matching YES | AA06_RejectionNotRevivedByLaterApproval | KILLED | proof_failed expectedLemma=AA06_RejectionNotRevivedByLaterApproval errors=1 status=4 |
| M13 | requirement-blocked obligation cannot be satisfied by an ordinary manual YES | AA02_IndependentRequirementBlocked | KILLED | proof_failed expectedLemma=AA02_IndependentRequirementBlocked errors=1 status=4 |
| M14 | admission guard rejects a stale/foreign occurrence | AA04_StaleAdmissionRefused | KILLED | proof_failed expectedLemma=AA04_StaleAdmissionRefused errors=1 status=4 |
| M15 | duplicate/revoked/settled occurrence cannot be re-admitted | AA04_DuplicateAdmissionNoAuthority | KILLED | proof_failed expectedLemma=AA04_DuplicateAdmissionNoAuthority errors=1 status=4 |
| M16 | stable origin key cannot be substituted with a differing fingerprint | AA07_KeySubstitutionRefused | KILLED | proof_failed expectedLemma=AA07_KeySubstitutionRefused errors=1 status=4 |
| M17 | task/epoch switch invalidates stale responses and stale grants | AA08_SwitchIdentityBlocksStalePending | KILLED | proof_failed expectedLemma=AA08_SwitchIdentityBlocksStalePending errors=1 status=4 |
| M18 | root/evidence identity conserved while presence bits remain true | AA01_EvidenceSubstitutionRejected | KILLED | proof_failed expectedLemma=AA01_EvidenceSubstitutionRejected errors=1 status=4 |
| M19 | stale publication cannot supersede the authoritative current state | AA09_StalePublicationIgnored | KILLED | proof_failed expectedLemma=AA09_StalePublicationIgnored errors=1 status=4 |
| M20 | a foreign negative response cannot cancel another owner's pending occurrence | AA06_ForeignOccurrenceInert | KILLED | proof_failed expectedLemma=AA06_ForeignOccurrenceInert errors=1 status=4 |
| M20b | a legitimately fresh occurrence after rejection is still authorized | WitnessFreshOccurrenceAfterRejection | KILLED | proof_failed expectedLemma=WitnessFreshOccurrenceAfterRejection errors=1 status=4 |

## Predecessor M-CAUSAL conservation

C1 M-CAUSAL production reversion receipt preserved at `.factory/evidence/ACT-CLINEMM-VTK-AA-01/` and `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C1/aa01-causal-reversion-receipt.json` (C1 receipt sha256 76d2a56c956c7ce2b35bae19c606010d3781a1ab18874d53c27464b422bb74cb).
The repaired production source is byte-conserved at this subject: `apps/vscode/src/sdk/sdk-tool-policies.ts` sha256 60f5a3656545ac4d47bc5bdb39b723cb4ab8e7e247a31d1b12617a568b284656 (identical to the C1 subject).
No fresh production kill is claimed in C2 (production source untouched; controller-to-effect production mutations are C3).
