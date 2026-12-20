# ACT-CLINEMM-AA-02-C2-C1 — W3 formal model qualification

## Subject and toolchain
- model: `tools/formal-verification/verification/aa02c2.authority-conservation.dfy`
  MODEL_SHA256 = `b0ce034b9f5dcb1ede412656b80bef68f6f572e0c82ca557e6e99a179099f859`
  (parent model bytes `c36406a3...` untouched in the preserved parent evidence root)
- producer: `tools/formal-verification/verification/aa02c2.formal-verify.ts` (reused; hash
  binding + F1..F7 roster updated for the identity/delegation split)
- verifier: Dafny 4.11.0; Boogie + effective SMT solver
- no `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, no bodyless declaration
  (mechanical no-bypass scan CLEAN)

## Executed commands + exits (raw/01-formal-verify.log; 02-harness-translate-run.log)
- `dafny verify aa02c2.authority-conservation.dfy` -> VERIFY_EXIT=0, VERIFIED=22, ERRORS=0,
  TIMEOUTS=0
- `dafny audit aa02c2.authority-conservation.dfy` -> AUDIT_EXIT=0, AUDIT_FINDINGS=0
- `bun tools/formal-verification/verification/aa02c2.formal-verify.ts` -> AA02C2_FORMAL_VERIFY=PASS,
  LEMMA_COUNT=15 WITNESS_METHODS=7, REQUIRED_ROSTER lemmas=15 missing=0 witnesses=7 missingWitnesses=0
- `dafny translate js --include-runtime aa02c2c1.correspondence-harness.dfy` -> TRANSLATE_EXIT=0,
  "Dafny program verifier finished with 1 verified, 0 errors" (verification ENABLED)
- executed JS artifact under bun -> RUN_EXIT=0, 14 AA02C2C1_ROW rows

## Model change (scope of edited definitions)
- `Ctx` no longer carries `taskValid`; it is the POLICY-SEAM context (production `evaluateOne`
  inputs): mode, denyRule, repr, ruleMatched, pathBearing, evidenceBound.
- Added `Identity` (IdentityBound | IdentityInvalid), `Delegation` (DelegationGranted |
  DelegationNone), `EffectiveMode(i, d, base)`, and `ComposedCtx(...)` = the explicit
  composition boundary.
- `Decide` precedence unchanged except that identity is not consulted at the policy seam (as
  in production): deny -> opaque ASK -> rule-matched realpath gate -> mode-ALL ALLOW -> Ask.
- F6 is now the precise production contract (five lemmas); the parent `F6_TaskBinding`
  (!taskValid => Deny) is retired because it asserted a fictional hard-DENY outcome that the
  production boundary never produces.

## F1..F7 dispositions (all PROVED)
- F1 Authority non-expansion — `F1_AuthorityNonExpansion` (Rank(Decide(AsOpaque(c))) >=
  Rank(Decide(c))) + `F1_OpaqueNeverAutoAdmits`. PROVED.
- F2 Explicit refusal conservation — `F2_HardDenyAbsorbing` + `F2_HardDenyAllModes`. PROVED.
- F3 Unknown-authority safety — `F3_UnknownAuthoritySafety`. PROVED.
- F4 Valid-grant preservation — `F4_ValidGrantPreserved`: fully composed positive control
  (IdentityBound + DelegationGranted + base Manual, determinate no-rule) => Allow; rule-matched
  composed control => Allow; safe-only rule-matched control => Allow. PROVED.
- F5 Admission safety — `F5_AdmissionSafety` (Ask => !MayDispatch(false); Deny => !MayDispatch
  any; Allow => MayDispatch(false)). PROVED.
- F6 Task/delegation binding — PROVED as the precise mapped contract:
  * `F6_InvalidIdentityDelegationNotApplied`: invalid identity => `EffectiveMode == base` and
    `Decide(ComposedCtx(...)) == Decide(Ctx(base, ...))` for ANY claimed delegation;
  * `F6_AbsentDelegationBaseAuthority`: valid identity + no delegation => base authority;
  * `F6_ValidDelegationApplies`: bound identity + granted delegation => `EffectiveMode == All`;
  * `F6_InvalidIdentityNoAutomaticAdmission`: invalid identity, non-ALL base, no rule match =>
    Ask and `!MayDispatch(c, false)` (automatic admission bound; explicit operator approval is
    the separate F5 authority event);
  * `F6_IdentityAndDelegationAreDistinct`: invalid+granted -> base Manual; bound+none -> base
    Manual; bound+granted -> All (identity validity and delegation applicability are
    independently load-bearing).
- F7 Decision congruence — `F7_DecisionCongruence` over the six governed policy-seam facts.
  Bounded to equality of established modeled facts; NOT a general parser/equivalence theorem.
  PROVED.

## Discriminators + witnesses (non-vacuous)
- `Discriminator_LegacyOpaqueExpansion` (legacy opaque expansion vs corrected ASK). PROVED.
- `Discriminator_DeterminateGrantConserved`. PROVED.
- Witness methods (7): WitnessDeterminateInWorkspace (Allow), WitnessOpaqueDegradesToAsk
  (Ask), WitnessHardDenyRefused (Deny), WitnessValidTaskDelegationApplies (Allow),
  WitnessAbsentDelegationBasePolicy (Ask), WitnessInvalidIdentityNotApplied (Ask,
  !MayDispatch(false)), WitnessExplicitApprovalResolvesAsk (Ask resolves only with explicit
  approval).

## Separate claims (honest classification)
- MODEL THEOREM: Dafny proofs above over the bounded model.
- EXECUTABLE ORACLE: `dafny translate js --include-runtime` artefact exercised for the
  correspondence rows (translation, not an independently handwritten function).
- PRODUCTION CORRESPONDENCE: executed vitest equality over 14 inert fixtures.
- OS CONTAINMENT / LIVE: NOT claimed (NOT_EXECUTED).
