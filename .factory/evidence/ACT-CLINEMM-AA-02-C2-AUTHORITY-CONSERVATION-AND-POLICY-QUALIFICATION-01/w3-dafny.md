# ACT-CLINEMM-AA-02-C2 — W3 Dafny qualification

## Dafny applicability
APPLICABLE. The seam (`evaluateOne`) admits a pure decision abstraction over trusted facts:
mode, deny, task validity, representation (opaque/determinate), rule match, path-bearing class,
evidence binding. Modeled as a bounded decision contract — NOT a shell parser/filesystem/executor/
OS sandbox.

## Subject and trust boundary
- model: `tools/formal-verification/verification/aa02c2.authority-conservation.dfy`
  - MODEL_SHA256 = `c36406a317d8f9254863daaece2028cfe4f777ee4c41bf54288d40ed1874475f`
- producer: `tools/formal-verification/verification/aa02c2.formal-verify.ts`
- verifier: Dafny 4.11.0 (`dafny --version` = 4.11.0); Boogie + effective SMT solver.
- no `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, no bodyless declaration
  (mechanical no-bypass scan CLEAN).

## Verification commands + exits (see raw/03-dafny-formal-verify.log)
- `dafny verify aa02c2.authority-conservation.dfy` -> VERIFY_EXIT=0, VERIFIED=16, ERRORS=0,
  TIMEOUTS=0.
- `dafny audit aa02c2.authority-conservation.dfy` -> AUDIT_EXIT=0, AUDIT_FINDINGS=0.
- `bun tools/formal-verification/verification/aa02c2.formal-verify.ts` -> AA02C2_FORMAL_VERIFY=PASS,
  LEMMA_COUNT=11 WITNESS_METHODS=5, roster complete (missing 0/0).

## F1..F7 dispositions (all proved)
- F1 Authority non-expansion — `F1_AuthorityNonExpansion` (Rank(Decide(AsOpaque(c))) >=
  Rank(Decide(c))) + `F1_OpaqueNeverAutoAdmits` (opaque != Allow). PROVED.
- F2 Explicit refusal conservation — `F2_HardDenyAbsorbing` (deny => Deny, no dispatch) +
  `F2_HardDenyAllModes` (deny under every Mode). PROVED.
- F3 Unknown-authority safety — `F3_UnknownAuthoritySafety` (opaque OR path-bearing-with-unbound
  evidence != Allow). PROVED.
- F4 Valid-grant preservation — `F4_ValidGrantPreserved` (determinate in-scope ALLOW; not vacuous
  all-deny). PROVED.
- F5 Admission safety — `F5_AdmissionSafety` (Ask => !MayDispatch(false); Deny => !MayDispatch any;
  Allow => MayDispatch(false)); explicit approval is a separate event resolving only Ask, never Deny
  (`MayDispatch`/`AdmissionClass`). PROVED.
- F6 Task/policy binding — `F6_TaskBinding` (!taskValid => Deny, no dispatch). PROVED.
- F7 Decision congruence — `F7_DecisionCongruence` (equal GovernedView => equal Decide /
  AdmissionClass). PROVED. No claim of semantic equivalence for arbitrary unparsed requests.

## Discriminators (non-vacuous; defect is modeled, not assumed away)
- `Discriminator_LegacyOpaqueExpansion`: legacy fall-through is MORE permissive on the C1
  differential (Legacy(opaque)=Allow, corrected(opaque)=Ask; Legacy(det)=Ask, corrected(det)=Ask;
  Rank(Legacy(opq)) < Rank(Legacy(det)) while corrected Rank(opq) >= Rank(det)). PROVED.
- `Discriminator_DeterminateGrantConserved`: determinate in-scope grant Allowed before and after.
  PROVED.

## Non-vacuity witnesses (methods)
WitnessDeterminateInWorkspace (Allow), WitnessOpaqueDegradesToAsk (Ask), WitnessHardDenyRefused
(Deny), WitnessWrongTaskRefused (Deny), WitnessExplicitApprovalResolvesAsk (Ask: dispatch false
without approval, true with).

## Formal-to-production correspondence
`apps/vscode/src/sdk/__tests__/act-clinemm-aa-02-c2.authority-conservation.test.ts` maps
fabricated production fixtures (real seam: buildPathAuthorityEvidence -> getCommandHostAuthorization
-> resolveSessionHostAuthorization -> stripRequiresApproval -> applySeatbeltAuthorityEnvelope ->
evaluateCommandToolApprovalWithPlan) to the model's governed facts via `modelDecide` (executable
image of Dafny `Decide`) and asserts production `decision.kind` equals the model outcome for
F1/F2/F3/F4/F6. Verified positive + negative states, incl. the previously problematic opaque class
abstractly. Non-authorizing decisions surface `approved=false` in the observed non-executing seam.

## Separate claims (honest classification)
- MODEL THEOREM: Dafny proofs above (F1..F7) over the bounded decision contract.
- PRODUCTION CORRESPONDENCE: executable vitest mapping production outcomes to model outcomes.
- RUNTIME CONTAINMENT: NOT claimed (OS_CONTAINMENT_QUALIFICATION=NOT_EXECUTED;
  LIVE_QUALIFICATION=NOT_EXECUTED). Seatbelt is a separate executor defense, not inferred here.

## Unmodeled mechanisms
- OS executor / Seatbelt kernel; V2 structured-parser promotion path; R5 catastrophic hard floor;
  aggregate multi-command source-relabeling (source<->kind); model `requires_approval` hint;
  exact shell operand extraction for opaque commands (out of scope — hence conservative ASK).
