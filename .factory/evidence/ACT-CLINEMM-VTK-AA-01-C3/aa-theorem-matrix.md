# AA01–AA10 theorem matrix (corrected model, C3 W0.2)

Model: `tools/formal-verification/verification/aa01.auto-approval-authority.dfy` sha256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`.
Dafny 4.11.0: **106 verified, 0 errors, 0 timeouts**; `dafny audit`: 0 findings; static no-bypass scan CLEAN; 75 lemmas; 18 witness methods; required roster 73 lemmas + 18 witnesses, missing 0.

| Family | C3 refinement |
| --- | --- |
| AA01 | context/composition/evidence identity unchanged (Compose conserves roots/cwd/evidence/rule-class/deny/independent); ordinary evidence lemmas (AA01_EvidenceNotBoundNeverGrants, AA01_EvidenceSubstitutionRejected, AA01_NoEvidenceFabrication) scoped to the no-independent-veto domain |
| AA02 | **strengthened**: AA02_IndependentRequirementBlocked now has NO eligibility/path/temp preconditions (combined-constraint inputs not excluded); new AA02_IndependentRequirementNotShadowed (∀ctx: !denyRule && independentRequirement ⇒ BlockedAsk, never OrdinaryAsk/AutoGrant); new AA02_CombinedConstraintOrdinaryYesNeverDispatches (admit→ordinary YES→dispatch inert; re-admission no-op; never projected; stale switch no dispatch; Valid preserved); AA02_SeparateAuthoritySatisfiesBlocked now governed by residual ordinary decision; ResidualDecisionIsOrdinaryOrAuto |
| AA03 | ordinary manual pending unchanged; manual approval dispatch unchanged |
| AA04 | admission guards/duplicate admission unchanged |
| AA05 | dispatch requires valid grant unchanged |
| AA06 | response binding/settlement/revival unchanged |
| AA07 | dispatch cardinality, same-text distinctness, key substitution unchanged |
| AA08 | revocation/switch unchanged |
| AA09 | projection/publication unchanged |
| AA10 | conditional progress unchanged |
| Trace | Step/StepPreservesValid updated for ESatisfy(o, rev); TracePreservesValid, TraceFromInitialSatisfiesValid, trace conservation lemmas unchanged in shape |
| Witnesses | 16 predecessor witnesses preserved + WitnessSeparateAuthorityResidualOrdinaryNeedsApproval + WitnessCombinedConstraintBlocked |

C3 (this session) additions are recorded in `w0-red-green.md`; production correspondence for the strengthened abstract claims (A2, A7, separate authority) is NOT established — see `assumption-scope.md`.
