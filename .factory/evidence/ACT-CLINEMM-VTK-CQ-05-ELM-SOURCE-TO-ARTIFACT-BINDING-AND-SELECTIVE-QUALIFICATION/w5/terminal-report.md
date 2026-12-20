# ACT-CLINEMM-VTK-CQ-05 — TERMINAL REPORT

ACT_ID=ACT-CLINEMM-VTK-CQ-05-ELM-SOURCE-TO-ARTIFACT-BINDING-AND-SELECTIVE-QUALIFICATION
TERMINAL_DISPOSITION=D2 CQ05_SOURCE_OR_ARTIFACT_QUALIFICATION_PARTIAL
ENTRY_HEAD/TREE=0ef33cc984f6e1d7b9ec3cf78d9a61d5ec92d58d / 661ecfb1bae74ad68074001a6e9218be2d2507de
EXECUTION_SUBJECT_HEAD/TREE=0ef33cc984f6e1d7b9ec3cf78d9a61d5ec92d58d / 661ecfb1bae74ad68074001a6e9218be2d2507de (production subject UNCHANGED; this ACT added ACT-owned evidence only)
FINAL_HEAD/TREE=observed from the commit receipt after this evidence commit (not inserted back into the commit)
CANONICAL_ROOT_AND_TARGET_CUSTODY=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth; origin s1onique/clinemm; branch main; clean tree at entry; protected stash stash@{0} preserved
PREDECESSOR_VTK10_AND_CQ_CUSTODY=VTK-10-01, VTK-10-02 (V3 D1) and CQ-01/02/02-C1/03/03-C1/04 evidence roots present and byte-unchanged
PRODUCTION_AUTHORITY_AND_ACTUAL_BUILD_CONSUMER_SEAM=build: apps/vscode/elm/task-work-ledger/scripts/build-elm.sh (capture-digest -> `elm make src/Main.elm --output=vendor/task-work-ledger.js` -> sidecars -> --expect-digest provenance). consumer: apps/vscode/src/sdk/task-work-ledger/kernel-integrity.ts validateTaskWorkLedgerKernelIntegrity (dev mode: artifactDigest + sidecar + protocolCompatibility + recomputed buildInputDigest) in front of elm-bridge.ts loadTaskWorkLedgerKernel; packaged path runtime-assets/task-work-ledger.js (extension.ts:971)
MEASURED_BUILD_INPUT_CLOSURE/FINGERPRINT=twl-kernel-build-inputs/v1 over elm.json, kernel-protocol.txt, scripts/build-elm.sh, scripts/kernel-build-inputs.mjs, src/{Codec,Domain,Main,Transition}.elm + compiler identity; buildInputDigest=sha256:ec98d3524a5ab98f58b8c6fb9cfd911ee62c464f270f225911d1cad3eee26c2e
MEASURED_PROOF_AND_CONSUMER_CLOSURE/FINGERPRINT=adapter+model+spec+census(+expected tsv)+census-check+l2-witness+L2Witness.elm+adverse; consumer kernel-integrity/elm-bridge/kernel-path/coordinator + the two VTK-10 production-seam test files
PINNED_AND_OBSERVED_BUILD_TOOLCHAIN/DEPENDENCY_IDENTITY=elm 0.19.2 sha256:3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b (repository-tracked); dafny 4.11.0 observed; node v26.0.0 used as NODE_BIN; bun 1.3.14; z3 not on PATH (solver identity from accepted evidence only)
BUILD_RECIPE_AND_ARTIFACT_PATH=apps/vscode/elm/task-work-ledger/scripts/build-elm.sh -> apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js (gitignored)
INDEPENDENT_BUILD_1_EXIT/SIZE/SHA256=0 / 230399 / 3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c
INDEPENDENT_BUILD_2_EXIT/SIZE/SHA256=0 / 230399 / 3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c
RAW_BYTE_REPRODUCIBILITY_AND_ENVIRONMENT_BOUNDARY=two independent clean contexts (/tmp/cq05/b1,b2) materialised from git archive HEAD with separate ELM_HOME copies and no preexisting elm-stuff/vendor JS; `cmp -l` exit 0 (raw bytes identical); build.json byte-identical; both recorded the same buildInputDigest pre/post compile. Single-host (darwin), single-compiler reproducibility only; no cross-platform claim
ARTIFACT_DESCRIPTOR_AND_IMMUTABLE_PROVENANCE=NOT PUBLISHED in this ACT. Reproducibility witness recorded but no committed typed canonical artifact descriptor + accepted-receipt/index entry was created (W3 not implemented)
PRODUCTION_INTEGRITY_AND_EXACT_LOADED_ARTIFACT_WITNESS=consumer-path bundle verified byte-identical to the W1 build product (cmp exit 0, same build.json) immediately before the L3 run; integrity gate exercised through the real coordinator/elm-bridge in the L3 tests
SOURCE_TO_REPRESENTATION_AND_FORMAL_TOOLCHAIN=bounded VTK-10 adapter --check byte-identical (7172 bytes, sha256 ca213b9d21f80963caab1f8baf4f6577bd4b6c5d700fa307aa028b5adab8a693); dafny 4.11.0
THEOREMS_EXPECTED/VERIFIED/FAILED/NOT_EXECUTED=10 (T1-T10) / 10 / 0 / 0 (61 verified declarations, 0 errors)
L1/L2_CORRESPONDENCE_CENSUS=L1 70/70 PASS (CENSUS_MISMATCHES=0, L1_PROBLEMS=0); L2 70/70 PASS (--status OBSERVED, L1_PROBLEMS=0)
L3_EXACT_ARTIFACT_PRODUCTION_CONSUMER_CORRESPONDENCE=5/5 tests passed on the exact W1 build product (2 files; 2 incumbent + 3 ACT-local classes)
ADVERSE_AND_SOURCE_BINDING_CONTROLS=12/12 semantic kills (0 survived, 0 invalid); 5/5 source-binding negative controls rejected; W4_ADVERSE=PASS W4_SOURCE_BINDING=PASS
CANONICAL_COMPILED_SCOPE_AND_LOCAL_ARTIFACT_BOUNDARY=NO canonical compiled scope CURRENT was created. Local artifact at the consumer path is a scoped environment observation only (commitBound=false); no local/installed/executing artifact claim is made
SELECTIVE_ROUTE_AND_STATUS_AUTHORITY_REUSE=NOT IMPLEMENTED (W3). Status authority unchanged; VTK-10 remains UNKNOWN with ARTIFACT_INPUT_UNOBSERVABLE
CASES_EXPECTED/EXECUTED/PASS/FAIL/NOT_EXECUTED=E01-E12 controls: 12 / 0 / 0 / 0 / 12 (not executed — the typed binding/route they control does not exist yet)
INCUMBENT_STATUS/SELECTIVE/CI_REGRESSIONS=NOT RUN as a changed-code regression (no source file changed in this ACT); the status authority was invoked read-only for the measured inventory
INITIAL_STATUS_AND_REASONS=vtk10.elm-obligation-eligibility: UNKNOWN; reason ARTIFACT_INPUT_UNOBSERVABLE (apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js); freshness INCOMPLETE/LEGACY_PARTIAL; toolchain MATCHED; readiness REGISTERED
GENUINE_ROUTE_COMMAND/EXIT/INVOCATIONS=NOT EXECUTED (no supported VTK-10 route registered)
SUCCESSOR_RECEIPT_SHA256/INPUT_FINGERPRINT/ACCEPTANCE_ID=NONE PUBLISHED
PUBLICATION_COMMIT/TREE=this ACT committed ACT-owned evidence only (see delivery receipt); no receipt/index publication
GENUINE_COMMITTED_CURRENT_OBSERVATION_AND_SCOPE=NONE (no compiled-scope CURRENT claimed)
GENUINE_REPEAT_RUN_BUILD/PROOF_INVOCATION_COUNTS/REUSE=NOT EXECUTED
FINAL_CURRENT/STALE/UNKNOWN/NOT_QUALIFIED=2/6/12/1 (unchanged from initial inventory)
HISTORICAL_V3_ASSURANCE_CONSERVED_AND_LIMITATIONS=VTK-10 V3 disposition conserved verbatim; V3 covers the pure eligibility/refusal decision over D-KERNEL for the measured closure; it does NOT establish Elm-compiler correctness or compiler-to-JS refinement; the reproducible-build witness established here is single-host and does not change the V3 claim
ACTUAL_LOCAL_OR_INSTALLED_ARTIFACT_IDENTITY_STATUS=NOT_OBSERVED as a commit-bound claim (local vendor bundle present but gitignored; commitBound=false)
CI_MANDATORY_SCOPE_DELTA=0
GATE_TARGET_SUPPORT_DELTA=0
PRODUCTION_BEHAVIOR_DELTA=0
DEFAULT_GATE_SEMANTIC_DELTA=0
NEW_RUNTIME_AUTHORITIES=0
NEW_RUNTIME_DEPENDENCIES=0
NEW_VERIFICATION_FRAMEWORKS=0
GENERAL_TRANSLATOR_DEVELOPMENT=0
HISTORICAL_EVIDENCE_MUTATIONS=0
GATES=repository-hygiene and extension-typecheck on the committed evidence subject (logs w5/gate-*.log)
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-VTK-CQ-05-ELM-SOURCE-TO-ARTIFACT-BINDING-AND-SELECTIVE-QUALIFICATION
PROTECTED_CUSTODY=protected stash, predecessor evidence, historical ACT directories and production files untouched; adverse/source-binding mutations in mkdtemp copies only
WORK_LEDGER_OUTSTANDING=settled via TWL attest_completion on the ACT root (D2)
NEXT_ACT_RECOMMENDATION=successor ACT implementing the typed canonical-compiled-artifact binding + selective route (W3) and the E01-E12 controls + genuine committed CURRENT/REUSE witness (W4)
EXACT_REOPEN_CONDITION=(1) implement the typed `canonical-compiled-artifact` binding in registrations.ts/freshness-status.ts with the committed descriptor, status evaluation, supported route and candidate validation; (2) run the genuine selective route at the subject's actual UNKNOWN state using the W1 two-build witness and the W2 campaign, commit, observe the committed CURRENT for the exact canonical scope, and repeat for REUSE with zero build/proof invocations; (3) run the E01-E12 controls and the incumbent status/selective/CI regressions. If any pinned source pin, adapter/model/spec/census artefact, compiler identity or bundle digest changes: re-run the adapter --check, `dafny verify` x3, L1/L2 census checks, L3 production-seam vitest and the adverse campaign before reusing any part of this evidence.
