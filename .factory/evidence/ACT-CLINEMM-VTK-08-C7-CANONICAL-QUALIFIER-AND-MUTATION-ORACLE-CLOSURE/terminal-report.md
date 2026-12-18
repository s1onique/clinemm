# ACT-CLINEMM-VTK-08-C7 — terminal report

ACT_ID=ACT-CLINEMM-VTK-08-C7-CANONICAL-QUALIFIER-AND-MUTATION-ORACLE-CLOSURE
TERMINAL_DISPOSITION=D2 VTK08_BOUNDED_FORMAL_QUALIFICATION_PARTIAL
PARENT_VTK08_DISPOSITION=D2 (unchanged)
ENTRY_HEAD_TREE=6b94854ec15172f8fa9af138a4e59a9d6dbbac54 / e85bf0f94fd3c0e2646d6f82dc89f34ef7a2c4be (C6 lineage rewritten by rebase; blobs byte-equivalent, C6 evidence root unchanged)
QUALIFICATION_SUBJECT_HEAD_TREE=b9506f5a350ad69f9d6e6d9ae7f47f4dc814ecd2 / 3f771fd6cbd0872a853a77019fedccafdb9f77ea
EVIDENCE_CLOSURE_HEAD_TREE=(evidence-only commit; see final response and git log)
PROTECTED_STASHES_CONSERVED=yes (stash@{0} 2419b000f533af247bce3457bbfa29118e96eb35 untouched)
C6_CUSTODY_APPLICABILITY=C6 evidence root and C6 manifest unchanged; C6 witness roster 29 cases conserved and extended additively (CP10c, CP04b)
PRODUCTION_RUNTIME_SOURCE_DELTA=0
PRODUCTION_SEMANTIC_DELTA=0
QUALIFIER_TOOLING_DELTA=AUTHORIZED_BOUNDED (see source-delta.md)
EXISTING_TARGET_DEFAULT_REGRESSION=PASS (gate suite 71/71; unknown target => MANIFEST)
CANONICAL_FIRST_REGISTRATION_MILESTONE=ACHIEVED — `--target vtk-08-completion-admission` recognized; real producers ran (model identity, no-bypass scan, dafny audit, dafny verify 67/0, witness-correspondence exit 0 with 29/29 then 31-case roster, model-mutation exit 0 with 9/9 KILLED); qualification REFUSED with VTK08_REQUIRED_GATE_MISSING for the absent production-mutation layer (logs/g08-canonical-target-model-layer.log)
MODEL_SHA256_DAFNY_RESULT=d620d6ab5bfc2f29e916d746e0976a895352b13dc740ae8102721c94e243e0c6 / 4.11.0 / exit 0 / 67 verified / 0 errors
T01_T08=PROVED (immutable C5 model)
CP01_CP12=PARTIAL — CP02/CP03/CP04/CP05/CP06/CP07/CP08/CP09/CP10/CP12 established; CP11 partial (per-job guard not independently isolated; Elm failure path not exercised); CP01 conserved from C4/C6
B01_B04_ACTUAL_MAPPING=CONSERVED FROM C6 (no new contradiction)
M06_PROMOTED_ROW_ORACLE=KILLED (CP10c; logs/g07-m06-production-mapping-mutant.log)
M02_REAL_AUTHORITY_VARIANT=KILLED (CP04b; logs/g07-m02-production-mapping-mutant.log)
MODEL_MUTATION_CLASSIFIER_CONTROLS=PASS (13 controls incl. real malformed mutant rejection, logs/g03-classifier-suite.log)
M01_M08_MODEL_VARIANTS=9/9 KILLED, baseline/restored PASS
M01_M08_PRODUCTION_MAPPING_VARIANTS=PARTIAL — M06 and M02 killed under C7; M01/M03/M04/M05/M07/M08 killed in C6 (not re-executed under a committed runner); NO committed gate-invocable production-mapping runner yet
K01_K08=PARTIAL (registration, receipt K-controls, absent producer, nonzero child, missing receipt, forged roster, stale digest, unknown-target conservation covered by 12 tests; full positive K07 impossible while the production-mutation layer is absent)
CANONICAL_TARGET_COMMAND_EXIT_VERDICT=NONZERO / FAIL (VTK08_REQUIRED_GATE_MISSING: production-mutation)
G01=PENDING (ledger host obligation) G02=PENDING (ledger host obligation extension-typecheck) G03=PASS (30/30 witness roster at eb976f54; 13/13 C6 suite at b9506f5a; gate 71/71; classifier 13/13) G04=PASS(bounded) G05=PASS G06=PARTIAL G07=PARTIAL G08=PARTIAL G09=PARTIAL
CANONICAL_EXECUTABLE_RECEIPTS=gate/producer receipts only (not host-verified)
HOST_VERIFIED_RECEIPTS=none claimed
SEMANTIC_ATTESTATIONS=g08-canonical-target, g07-model-mutation-classifier, g07-m06-promoted-row, g07-m02-authority-variant, g05-t01-t08-model, g03-predecessor-regression (work ledger)
MANDATORY_OUTSTANDING=root, repository-hygiene, extension-typecheck, g06-cp-residuals, g09-evidence-custody
MANIFEST_VERIFIED_AFTER_COMMIT=yes (sha256sum -c after the evidence-only commit)
ASSURANCE_LEVEL=bounded offline real-production-seam correspondence + formal model proof
EVIDENCE_CLASS=SYNTHETIC_REAL/REAL_PRODUCTION_SEAM + FORMAL/STRUCTURAL
GLOBAL_CARDINALITY=NOT_ESTABLISHED_BY_THIS_ACT
IMMEDIATE_PATH_WIDE_QUALIFICATION=NOT_ESTABLISHED_BY_THIS_ACT
LIVE_QUALIFICATION=NOT_EXECUTED
DOGFOOD=INDEPENDENT
FIRST_UNESTABLISHED_BOUNDARY=no committed gate-invocable production-mapping mutation producer (vtk08c7.production-mutants.ts), so the registered canonical target cannot establish its required `production-mutation` layer; then CP11 residual (per-job isolation, Elm failure path); then g09 exact-subject canonical PASS
REOPEN_CONDITION=implement tools/formal-verification/verification/vtk08c7.production-mutants.ts (all M01-M08 variants, clean restore), close CP11 residuals, then run qualify.sh --target vtk-08-completion-admission on a clean committed subject and reconcile the ledger
CODING_STATUS=OPEN (bounded partial)

## SUPERSEDING FIELD UPDATE (C7-W3, subject 850cf38181156f6d0879ccbefaf52bb46f2bcb53 / tree e19c43a6757b5d1e2972ea1e4a7ebb2ab0baef85)

CP01_CP12=CP01-CP12 subcases established on the committed subject by 33 registered real-seam witness cases (witness-correspondence producer exit 0, all case lines PASS) with prior source-justified exclusions for LIVE; CP11 per-job isolation (CP11e) and the Elm authority failure path (CP11f) now CLOSED; g06-cp-residuals attested in the work ledger
QUALIFICATION_SUBJECT_HEAD_TREE=850cf38181156f6d0879ccbefaf52bb46f2bcb53 / e19c43a6757b5d1e2972ea1e4a7ebb2ab0baef85
WITNESS_ROSTER=33 required case IDs across 4 suites (C2 4, C3 3, C4 11, C6 15); C7 additions CP04b, CP10c, CP11e, CP11f
SEMANTIC_ATTESTATIONS=g08-canonical-target, g07-model-mutation-classifier, g07-m06-promoted-row, g07-m02-authority-variant, g05-t01-t08-model, g03-predecessor-regression, g06-cp01-cp12-closure-c7 (work ledger)
MANDATORY_OUTSTANDING=root, repository-hygiene, extension-typecheck, g09-evidence-custody
FIRST_UNESTABLISHED_BOUNDARY=no committed gate-invocable production-mapping mutation producer (tools/formal-verification/verification/vtk08c7.production-mutants.ts), so the registered canonical target still refuses with VTK08_REQUIRED_GATE_MISSING for its required `production-mutation` layer and cannot reach a complete K07 positive; also outstanding: host-verification ledger obligations repository-hygiene and extension-typecheck
REOPEN_CONDITION=implement tools/formal-verification/verification/vtk08c7.production-mutants.ts (M01-M08 variants with designated-case kills and clean restored positive), then run the canonical target on a clean committed subject, reconcile the ledger, and re-verify the evidence manifest after the evidence-only closure commit
CODING_STATUS=OPEN (bounded partial, D2)
