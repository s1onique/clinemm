# ACT-CLINEMM-VTK-10-02 — TERMINAL REPORT

ACT_ID=ACT-CLINEMM-VTK-10-02-ELM-OBLIGATION-ELIGIBILITY-FORMAL-QUALIFICATION
TERMINAL_DISPOSITION=D1 VTK10_ELM_OBLIGATION_ELIGIBILITY_V3_QUALIFIED
ENTRY_HEAD/TREE=d187174d4a0748acb611f7fca5b1a79ec887cbd2 / cdecf5018ae14c2438714c6077a2e0ba40396bee
SUBJECT_HEAD/TREE=d187174d4a0748acb611f7fca5b1a79ec887cbd2 / cdecf5018ae14c2438714c6077a2e0ba40396bee (production subject UNCHANGED; only ACT-owned development-only artifacts, one ACT-local test and evidence were added)
FINAL_HEAD/TREE=observed from the commit receipt after this evidence commit (see delivery message; not inserted back into the commit)
PREDECESSOR_CUSTODY=.factory/evidence/ACT-CLINEMM-VTK-10-01-... preserved verbatim; MANIFEST 10/10 hashes OK; all 5 frozen source pins MATCH. P2 documentary note only: the prompt's historical VTK10_01_FINAL_HEAD=3c004c33… is absent from this object store; predecessor ACT commit here is eee2aaa0c33688e09ce40703d1d46c2716b2c853 (empty diff to ENTRY_HEAD for evidence/source scope).
AUTHORITY_DECLARATION_CLOSURE=measured closure of roots eligibilityRefusal, isEligible = [applicabilityApplies, eligibilityRefusal, findItem, hasTerminalDisposition, isEligible, isOpen, unresolvedDependencies]; sibling dependenciesSatisfied NOT reachable; observed fields = projected fields only; consumers selectItem / breakdown handoff / Codec.violationLabel kept at the boundary.
SOURCE_TO_REPRESENTATION_BINDING=whole-file SHA-256 pins + per-declaration span hashes + mechanical closure and projection checks, all inside the bounded ACT-local adapter (pins are not claimed as proof of semantic equivalence).
VERIFICATION_TOOLCHAIN=Dafny 4.11.0 (pinned; Z3 4.16.0); `dafny verify`: model 3 verified / spec 53 verified / census 5 verified, all 0 errors, exit 0.
D_KERNEL_DOMAIN=every (Model, WorkItem) pair; duplicate item ids allowed with declared FIRST-MATCH lookup; missing dependency references allowed; candidate need not occur in items.
D_ADMITTED_DOMAIN=stated only (UniqueItemIds, ReferenceValid, DAdmitted); no theorem relies on it; a missing-reference committed model is NOT claimed admissible.
THEOREMS_EXPECTED/VERIFIED/FAILED/NOT_EXECUTED=10 (T1–T10) / 10 (all VERIFIED, with 22 named supporting lemmas verified) / 0 / 0
APPLICABILITY_PROOF=T9_Terminal_inapplicable_unresolved + T9_Applicability_change_breaks_eligibility verified; exercised at L1 (D.*.NotApplicable, T.two.*_inapplicable) and L3 (L3-B CONTROL/STALE).
EXACT_REFUSAL_PRECEDENCE_PROOF=T10_Refusal_exact (full ordered relation incl. Nothing) + five precedence/blocker lemmas verified; overlapping-condition witnesses present.
L1_FORMAL_EXECUTABLE_CORRESPONDENCE=PASS 70/70 (every row MATCH; executable vs independent spec incl. internal refusal constructor; CENSUS_MISMATCHES=0)
L2_ELM_PURE_DECISION_CORRESPONDENCE=PASS 70/70 (actual source-bound Elm declarations, isolated scratch, Elm 0.19.2; internal constructor observed)
L3_PRODUCTION_CONSUMER_CORRESPONDENCE=PASS 5/5 tests (2 predecessor incumbent + 3 ACT-local L3-A/B/C) through the real compiled kernel; coarse labels only — internal constructor correspondence NOT observable at L3.
SOURCE_TO_COMPILED_ARTIFACT_BINDING=source pins MATCH; checked-in vendor/task-work-ledger.js sha256 3df8edf8… equals the frozen pin; build metadata present; NOT a reproducible-build byte-equality claim.
CASE_CENSUS_EXPECTED/EXECUTED/PASS/FAIL/NOT_EXECUTED=70 / 70 (L1) + 70 (L2) / 70 + 70 / 0 / 0
ADVERSE_EXPECTED/EXECUTED/SEMANTIC_KILLED/SURVIVED/INVALID/NOT_EXECUTED=12 (A1,A2,A3,A4a,A4b,A5,A6,A7,A8,A9,A10,A11) / 12 / 12 / 0 / 0 / 0
SOURCE_BINDING_NEGATIVE_CONTROLS=5 (S1 pin mismatch → SOURCE_PIN_MISMATCH; S2 unsupported form → UNSUPPORTED_ELM_FORM; S3 closure drift; S4 projection drift; S5 re-pinned semantic source change → regenerated model fails verify) — 5/5 REJECTED
ASSURANCE_LEVEL_EARNED=V3 — source-bound formal qualification: mechanically generated source-bound representation, independent specification, T1–T10 verified, L1+L2 executable correspondence (70/70 each), L3 production-seam correspondence (5/5), 12/12 adverse semantic kills, 5/5 source-binding negative controls.
ASSURANCE_BOUNDARY=V3 covers the pure eligibility/refusal decision over D-KERNEL for the measured closure. NOT claimed: Elm-compiler semantic correctness; refinement from Elm to compiled JS; breakdown-handoff composed consumer behaviour; internal refusal reasons at L3; D-ADMITTED admission for missing-reference snapshots; production-source mutation correspondence beyond the isolated S5 control; scheduling liveness, selection ordering, execution permission, caller provenance, terminal completion correctness.
PRODUCTION_BEHAVIOR_DELTA=0
NEW_RUNTIME_AUTHORITIES=0
NEW_RUNTIME_DEPENDENCIES=0
NEW_VERIFICATION_FRAMEWORKS=0
GENERAL_TRANSLATOR_DEVELOPMENT=0
DEFAULT_GATE_IMPLEMENTATION_DELTA=0
GATES=repository-hygiene PASS (exit 0; w5/gate-repository-hygiene.log; 21697 tracked paths, 0 ephemeral root fixtures) · extension-typecheck PASS (exit 0; w5/gate-extension-typecheck.log; bun run check-types) · production-seam vitest PASS (5/5; w3/l3-production-seam.log) · formal: dafny verify ×3 PASS (w2/verification.log) · incumbent TypeScript-only VTK qualification gate NOT_EXECUTED (no Elm kernel registered there; no gate delta made, by design)
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-VTK-10-02-ELM-OBLIGATION-ELIGIBILITY-FORMAL-QUALIFICATION
PROTECTED_CUSTODY=predecessor evidence, protected stashes and unrelated work untouched; all adverse/source-binding mutations performed in disposable mkdtemp copies only.
WORK_LEDGER_OUTSTANDING=settled via TWL (attest_completion on the ACT root).
NEXT_ACT_RECOMMENDATION=(optional, conditional) VTK-10-03 could compose the breakdown-handoff consumer or a reproducible source→artifact build witness; NOT opened by this ACT.
EXACT_REOPEN_CONDITION=if any pinned source file (Transition.elm, Domain.elm, Codec.elm, Main.elm, vendor/task-work-ledger.js) changes, or the adapter/spec/census artifacts change, or a listed gate regresses: re-run the adapter, `dafny verify` ×3, L1 census check, L2 witness check and L3 vitest against the new subject before reusing this disposition.

## Honest evidence-class notes

- L1 compares executable and specification outputs within one Dafny program; a
  finite census is not equated with the universal proof.
- The L1/L2 expectation table was transcribed from the contract-derived
  expectation held in the work record and compared in a later run; no row was
  edited to match observed output.
- L1/L2 exercise D-KERNEL defensive rows (missing references); production
  admission of such snapshots is neither claimed nor exercised.
- All L3 classes use local deterministic fixtures; no live dogfood claim.

