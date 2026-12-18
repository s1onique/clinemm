# Proof-mutant matrix (C3 W0.2, corrected model)

Model sha256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`; runner `tools/formal-verification/verification/aa01.mutants.ts`
(`AA01_MUTANTS_RECEIPT` unset in this session — the command output is the receipt: baseline `verified=106 errors=0`, restoration `sha256=31a00ddc… verified=106 errors=0`, `AA01_PROOF_MUTANTS=PASS killed=22/22`).

| Mutant | Expected lemma | Result |
| --- | --- | --- |
| M01 | AA01_CompositionConserves | KILLED (status=4, proof failure) |
| M02 | AA02_HardDenyAbsorbing | KILLED |
| M03 | AA02_IndependentRequirementBlocked | KILLED |
| M04 | AA06_StaleBindingInert | KILLED |
| M05 | AA07_AtMostOneDispatch | KILLED |
| M06 | AA08_PreDispatchRevokeBlocks | KILLED |
| M07 | AA04_AutoGrantNoOwnPending | KILLED |
| M08 | AA09_IndependentPendingSurvivesAutoDispatch | KILLED |
| M09 | AA07_DistinctSameTextNotCoalesced | KILLED |
| M10 | AA01_EvidenceSubstitutionRejected | KILLED |
| M11 | AA06_MatchingRejectionSettles | KILLED |
| M12 | AA06_RejectionNotRevivedByLaterApproval | KILLED |
| M13 | AA02_IndependentRequirementBlocked | KILLED |
| M14 | AA04_StaleAdmissionRefused | KILLED |
| M15 | AA04_DuplicateAdmissionNoAuthority | KILLED |
| M16 | AA07_KeySubstitutionRefused | KILLED |
| M17 | AA08_SwitchIdentityBlocksStalePending | KILLED |
| M18 | AA01_EvidenceSubstitutionRejected | KILLED |
| M19 | AA09_StalePublicationIgnored | KILLED |
| M20 | AA06_ForeignOccurrenceInert | KILLED |
| M20b | WitnessFreshOccurrenceAfterRejection | KILLED |
| **M21 (new)** | **AA02_IndependentRequirementNotShadowed** | **KILLED** — `Decide` moves the independent requirement BELOW the waivable eligibility/path ASK conditions (re-introduces the C2 combined-constraint shadowing) |

Baseline PASS; restoration PASS; model sha unchanged. Production-layer mutation campaign (W2) was NOT executed.
