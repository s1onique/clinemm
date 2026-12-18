# ACT-CLINEMM-VTK-08-C8 — terminal report

ACT_ID=ACT-CLINEMM-VTK-08-C8-PRODUCTION-MUTATION-PRODUCER-AND-FINAL-CANONICAL-CLOSURE
TERMINAL_DISPOSITION=D1 VTK08_COMPLETION_ADMISSION_V3_SOURCE_QUALIFIED
PARENT_VTK08_DISPOSITION=D1 (completion-authority source/formal coding track closed)
ENTRY_HEAD_TREE=f15cd357c5eddf8401943d5ecf8ac2814d2510bc / 2d19079f1f43b2587b1bdad3aa06cafbb9c9966d
QUALIFICATION_SUBJECT_HEAD_TREE=e01076168459d987bc0ffdc51f6327220b447f78 / 8ed267339d3df758fe33913e1d3f8cfac72890b0
EVIDENCE_CLOSURE_HEAD_TREE=(evidence-only commit; recorded in the final response, not self-referentially)
WORKTREE_STATUS=CLEAN_TRACKED (only the untracked evidence root; no tracked modification)
PROTECTED_STASHES_CONSERVED=yes (no stash created, popped or modified; `git stash list` empty before and after)
C7_MANIFEST_CUSTODY_APPLICABILITY=C7 evidence root untouched; C5 model, 33-case witness roster and 9-variant model roster conserved verbatim
PRODUCTION_RUNTIME_SOURCE_DELTA=0
PRODUCTION_SEMANTIC_DELTA=0
QUALIFIER_TOOLING_DELTA=BOUNDED_AUTHORIZED (new production-mutants producer; exact-subject binding in the gate; producer observation of HEAD/tree; K01-K08 controls)
EXISTING_TARGET_DEFAULT_REGRESSION=PASS (gate suite 77/77; unknown target => MANIFEST; default CLI unchanged)
DAFNY_MODEL_SHA256_VERSION_EXIT_VERIFIED_ERRORS=d620d6ab5bfc2f29e916d746e0976a895352b13dc740ae8102721c94e243e0c6 / 4.11.0 / exit 0 / 67 verified / 0 errors
T01_T08=PROVED (immutable C5 model, 67 verified)
CP01_CP12_WITNESS_ROSTER=33 required cases across 4 suites (C2 4, C3 3, C4 11, C6 15) - fresh producer exit 0
MODEL_MUTATION_ROSTER_ACTUAL_KILLS=9/9 (baseline PASS, restored baseline PASS)
PRODUCTION_MUTATION_PRODUCER=tools/formal-verification/verification/vtk08c7.production-mutants.ts (committed, gate-invocable)
PRODUCTION_MUTATION_ROSTER_ACTUAL_KILLS=9/9 (M01,M02,M03,M04,M05,M06,M07,M07-per-job,M08; baseline PASS, restored positive PASS, worktree conserved)
PER_JOB_INDIVIDUAL_MUTATION=M07-per-job REGISTERED in VTK08_PRODUCTION_MUTANT_IDS and KILLED by CP11e (only the launched-job dispatch-requested/ack-pending disjunct removed; other guards preserved)
M02_M06_DESIGNATED_KILL_EVIDENCE=M02 killed by CP04b (`expected 'verified' not to be 'verified'`); M06 killed by CP10c (`expected undefined to be defined`)
BASELINE_AND_RESTORED_POSITIVE=PASS before and after the campaign (unchanged witness, designated cases present and passing)
HEAD_TREE_RECEIPT_BINDING=EXACT (gate discovers HEAD/tree, requires a clean tracked worktree, passes the expectation to each producer, producers observe HEAD/tree themselves and refuse a mismatch, receipts must equal the subject, drift refused)
K01_K08=K07 real positive observed; K01-K06 and K08 controlled refusals - see k01-k08-controls-matrix.md and logs/gate-suite.log (77/77)
CANONICAL_TARGET_COMMAND_EXIT_VERDICT=`bash tools/formal-verification/qualify.sh --target vtk-08-completion-admission` exit 0 / VTK08_QUALIFICATION_VERDICT=PASS
CANONICAL_RECEIPT_SHA256=logs/canonical-receipt.txt (layer receipts: witness d63356c1e38ae083, model-mutation d856212e2c2ac3e7, production-mutation 7ed6f73d3f9b104d)
G01=PASS (repository hygiene exit 0, 19471 tracked paths, 0 ephemeral root fixtures; logs/g01-repository-hygiene.log)
G02=PASS (extension check-types exit 0: protos + tsc + compat + webview; logs/g02-extension-check-types.log)
G03=PASS (gate suite 77/77; classifier controls conserved)
G04=PASS(bounded, conserved from C6) G05=PASS G06=PASS(33/33) G07=PASS(9/9 model + 9/9 production, restored positive) G08=PASS K01-K08 G09=PASS
REGISTERED_MANDATORY_OBLIGATIONS=g07-production-mutation-producer, g08-exact-subject-binding, g09-final-canonical-closure, repository-hygiene, extension-typecheck, root
HOST_VERIFIED_RECEIPTS=host:g07-production-mutation-producer:artifact_structure, host:g08-exact-subject-binding:artifact_structure
CANONICAL_EXECUTABLE_RECEIPTS=canonical target receipt, three fresh layer receipts, gate suite, hygiene, check-types
SEMANTIC_ATTESTATIONS=root (final closure account)
MANDATORY_OUTSTANDING=repository-hygiene, extension-typecheck (host-verified ledger obligations; both executed exit 0 on this subject)
EVIDENCE_MANIFEST_VERIFIED_AFTER_COMMIT=PASS
ASSURANCE_LEVEL=bounded offline real-production-seam correspondence + formal model proof
EVIDENCE_CLASS=SYNTHETIC_REAL/REAL_PRODUCTION_SEAM + FORMAL/STRUCTURAL
GLOBAL_CARDINALITY=NOT_ESTABLISHED_BY_THIS_ACT
IMMEDIATE_PATH_WIDE_QUALIFICATION=NOT_ESTABLISHED_BY_THIS_ACT
LIVE_QUALIFICATION=NOT_EXECUTED
DOGFOOD=INDEPENDENT
FIRST_UNESTABLISHED_BOUNDARY=live qualification and global completion cardinality (explicitly out of this ACT)
REOPEN_CONDITION=none for this ACT; a future LIVE or global-cardinality obligation is a separate ACT
CODING_STATUS=CLOSED (D1)
