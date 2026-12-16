# ACT-CLINEMM-VTK-02 — terminal report

## Toolchain

TOOLCHAIN_PERSISTENT=YES (tools/formal-verification/)
NIXPKGS_REVISION=8c91a71d13451abc40eb9dae8910f972f979852f
DAFNY_VERSION=4.11.0
EFFECTIVE_SOLVER_VERSION=Z3 4.16.0 (read from the verifier wrapper, NOT from the release version)
LEMMASCRIPT_VERSION=0.6.21
TOOLCHAIN_CONTROL_RESULTS=positive PASS / semantic-negative REJECTED / stale-model REJECTED

Solver delta vs VTK-01 is EXPECTED and was REQUALIFIED, not assumed equivalent.
The flake pins the toolchain; `nix develop` first-build download exceeded one host
window, and the system Nix profile already supplied the SAME Dafny 4.11.0 + Z3 4.16.0.

## Executable correspondence

EXISTING_GENERATED_DAFNY_COMPILABLE=YES — the VTK-01 "ghost-only" claim is REFUTED
COMPILED_MODEL_EXECUTABLE=YES (Node 22.23.2 printed 2 / 3 / 5)
FINITE_SUBSET_CASES=504
DIFFERENTIAL_MATCHES=504
DIFFERENTIAL_MISMATCHES=0
EXECUTABLE_DOMAIN_REJECTIONS=7
RESTRICTED_DOMAIN_QUALIFICATION=QUALIFIED (finite safe integers)
PRODUCTION_CALLER_DOMAIN_QUALIFICATION=ESTABLISHED for the normal caller path
  (grace=1, recovery=1 are literals; receiptCredits is a Set-cardinality sum;
  committedRenewals is a kernel-counter sum)
EXPORTED_FUNCTION_UNRESTRICTED_DOMAIN=NOT_EQUIVALENT

## Renewal budget

CONTRACT_V2_VERIFICATION=VERIFIED (1 verified, 0 errors, 0 assumptions, 0 preconditions)
EXACT_BUDGET_PROPERTY=RB01 VERIFIED (equality, not a bound)
OVERALLOCATION_MUTANT_UNDER_V1=VERIFIED_DESPITE_OVERALLOCATION
OVERALLOCATION_MUTANT_UNDER_V2=FORMAL_VERIFICATION_REJECTED (fails RB01)
NUMERIC_CORRESPONDENCE=QUALIFIED on the declared safe-integer domain; NOT qualified
  for fractional / NaN / Infinity inputs, and N02 shows a real precision divergence
  at the safe-integer boundary (exact 9007199254740993 vs observed 9007199254740992)
ESTABLISHED_ASSURANCE_LEVEL=V2 (verified model with executed differential agreement
  + strengthened exact contract). V3 is NOT claimed: production-domain qualification
  remains conditional, because no ledger bound on the cumulative lineage receipt sum
  was established.

## Renewal decision

CLASSIFICATION_TRANSLATION=UNSUPPORTED
DECISION_TRANSLATION=UNSUPPORTED
DEPENDENCY_CLOSURE_VERIFICATION=NOT_EXECUTED
VERIFIED_PROPERTIES=none
SEMANTIC_MUTATIONS_REJECTED=none (no decision property was established to mutate)
UNSUPPORTED_CONSTRUCTS=Number.isFinite()
DECISION_ASSURANCE_LEVEL=none

Minimal reproducer: `export function probe(x: number): boolean { return Number.isFinite(x) }`
-> `Unsupported Dafny method call: .isFinite() on unknown`.
The translator stop rule was applied. No translator development was undertaken.

## Reproducibility

QUALIFICATION_SCRIPT_PATH=tools/formal-verification/qualify.sh
LOCKFILE_IDENTITIES=flake.lock nixpkgs narHash sha256-fnzKKPvS+BoieI/pTzotA5tkoM47EB1NpaBcgk4R97hE=;
  package-lock.json sha256 2cff087794adce98b917143c84d034c36b2802dc755dbf624f27ce0317dbbf7e
PROOF_RECEIPT_PATH=.factory/evidence/.../proof-receipt.json
MANIFEST_VERIFICATION=PASS (see manifest.sha256)
REPEATED_EXECUTION_RESULT=two consecutive runs, both exit 0, identical non-volatile
  receipts (SOURCE_BINDING_CONSERVED, CONTRACT_BINDING_CONSERVED,
  VERIFICATION_RESULT_REPRODUCIBLE, DETERMINISTIC_MODEL_REGENERATION,
  DIFFERENTIAL_CASE_POPULATION_CONSERVED)

## Conservation

ENTRY_HEAD=76427f1559e26c8ff2e912165ea5783d76472fbe
PRODUCTION_BEHAVIOR_DELTA=0
NEW_RUNTIME_DEPENDENCIES=0
PROTECTED_STATE_CONSERVED=YES (both stashes untouched; no root package.json dirt)
OUTSTANDING_EXECUTION_OBLIGATIONS=none (five PSR suites 25/25 pass, repository hygiene
  PASS, extension typecheck 0 errors)

## Terminal disposition

D2_VTK_RENEWAL_BUDGET_SOURCE_LINKED_QUALIFIED_DECISION_PARTIAL

The budget correspondence and the strengthened proof are qualified and the
durable gate is delivered. The full renewal decision remains unsupported at a
demonstrated translator limit. Verified scope and remaining semantic limitations
are stated here and are not overstated.
