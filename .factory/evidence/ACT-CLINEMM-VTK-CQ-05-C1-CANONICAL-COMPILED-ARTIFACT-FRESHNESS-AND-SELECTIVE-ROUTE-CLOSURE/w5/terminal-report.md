# ACT-CLINEMM-VTK-CQ-05-C1 — TERMINAL REPORT

ACT_ID=ACT-CLINEMM-VTK-CQ-05-C1-CANONICAL-COMPILED-ARTIFACT-FRESHNESS-AND-SELECTIVE-ROUTE-CLOSURE
TERMINAL_DISPOSITION=D2 CQ05_C1_CANONICAL_BINDING_OR_ROUTE_PARTIAL
ENTRY_HEAD/TREE=455fb95cc3813430fecfe50dea4879d2a79eb3e4 / c1828b0a5e88ebca0cfc0ed68295e40d53d80e26
EXECUTION_SUBJECT_HEAD/TREE=029a0a5a6ac991ffa1669e044d6fe0b2552937d4 / 8974a3f2811769859de24e4b8993d6ead0d77d74 (canonical descriptor bound to this committed subject)
PUBLICATION_COMMIT/TREE=70e780abfa8c02a66cb8efe4fac9aaeebbf56d41 / 1d058c7a20e80cee5233299993df6efeac1d03c9
FINAL_HEAD/TREE=see git commit receipt after this evidence commit (not predicted)
PREDECESSOR_AND_PROTECTED_CUSTODY=CQ-05 w0/w1/w2/w3/w5 and VTK-10-01/02 evidence untouched; protected stash stash@{0} preserved; historical MANIFEST/terminal-report/verification.log byte-unchanged (required closure checks them).
CANONICAL_SUBJECT/SCOPE_AND_HISTORICAL_V3_BOUNDARY=subject vtk10.elm-obligation-eligibility PRESERVED; declaredScope NARROWED to VTK10_CANONICAL_COMPILED_ARTIFACT_QUALIFICATION; historical V3 scope VTK10_ELM_OBLIGATION_ELIGIBILITY_V3_QUALIFIED conserved verbatim; legacy sha256-manifest/uncommitted-artifact semantics preserved for other registrations (explicit fixture in freshness-status.test.ts). No silent widening of V3.
BUILD_CLOSURE/FINGERPRINT_AND_EXTERNAL_DEPENDENCY_BINDING=twl-kernel-build-inputs/v1 buildInputDigest sha256:ec98d3524a5ab98f58b8c6fb9cfd911ee62c464f270f225911d1cad3eee26c2e; committed build closure whole-file pinned (35-input unified closure); compiler elm 0.19.2 sha256:3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b (repository-tracked). External Elm package content identities NOT separately content-hashed in this ACT (limitation).
PROOF_CONSUMER_CLOSURE/FINGERPRINT=committed proof+consumer closure whole-file pinned (adapter/model/spec/census/expected/census-check/l2-witness/L2Witness/adverse/campaign + package.json/package-lock + kernel-integrity/elm-bridge/kernel-path/coordinator + 2 production-seam tests).
EFFECTIVE_ELM/DAFNY/Z3/NODE/BUN_AND_ENVIRONMENT=elm 0.19.2 (tracked binary); dafny 4.11.0 (/nix/store/hjbzcay8rlj69la10j51x1yz37cipgnv-Dafny-4.11.0); z3 4.16.0 pinned via Dafny wrapper PATH (/nix/store/3zr28jvx0x53785am0q4v7xj6y09rprj-z3-4.16.0/bin/z3; solver-absent discriminator exit 131); node v26.0.0; bun 1.4.4; darwin-arm64; single-host boundary.
TYPED_ARTIFACT_BINDING_AND_STATUS_AUTHORITY_REUSE=canonical-compiled-artifact binding + parseCanonicalArtifactReceipt + evaluateStatus; CURRENT requires accepted index entry + complete closure + matching toolchain; local artifact NOT_OBSERVED (commitBound=false).
SELECTIVE_ENTRYPOINT_AND_EXECUTION_BOUND=one allowlisted VTK-10 route (vtk10.canonical-artifact.campaign.ts --emit-descriptor), one attempt, no retry/fallback.
CASES_EXPECTED/EXECUTED/PASS/FAIL/NOT_EXECUTED=E01-E12 dedicated controls: 12 / 0 / 0 / 0 / 12 (NOT implemented/executed in this ACT). Partial coverage only via genuine campaign (two byte-identical builds; L3 5/5 on exact artifact) and incumbent 71-test suite.
INCUMBENT_STATUS/SELECTIVE/CI_REGRESSIONS=71/71 PASS (freshness-status.test.ts, selective-requalify.test.ts, ci-qualification.test.ts).
GENUINE_PRIOR_STATUS_AND_REASONS=vtk10.elm-obligation-eligibility UNKNOWN, freshness INCOMPLETE/NONE (descriptor missing), readiness REGISTERED.
GENUINE_ROUTE_COMMAND/EXIT/INVOCATIONS=bun tools/formal-verification/status/selective-requalify.ts --execute --select vtk10.elm-obligation-eligibility --receipt-dir <EV>/w3 ; exit 0 ; CANDIDATE_PREPARED ; invocations=1.
BUILD_1/2_EXIT/SIZE/SHA256_AND_BYTE_EQUALITY=0,0; 230399,230399; 3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c, same; byteEqual=true; metadataEqual=true.
THEOREMS/L1/L2/L3/ADVERSE/SOURCE_BINDING_RESULTS=theorems 10/10 (61 verified declarations, 0 errors); L1 70/70; L2 70/70; L3 5/5; adverse 12/12 kills, 0 survived; source-binding 5/5 rejected.
EXACT_ARTIFACT_LOADER_CORRESPONDENCE=L3 5/5 on exact built bytes at consumer path (sha256 3df8edf8...); integrity-gated loader.
SUCCESSOR_RECEIPT_SHA256/INPUT_FINGERPRINT/ACCEPTANCE_ID=receipt sha256 1ef6fbc1df512fe6b271ec98ecdcd7dd2dc0ac5c127a0764258cab03f2efb23d; inputFingerprint efd788ab02bec0be119ace72692adc7ee02994feb5f33edc3c9d49df4ca8f9d7; ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-32618eefc79b.
GENUINE_COMMITTED_CURRENT_OBSERVATION_AND_SCOPE=vtk10.elm-obligation-eligibility | QUALIFIED | MATCHED/COMPLETE_WHOLE_FILE | REGISTERED | CURRENT | REUSE; scope VTK10_CANONICAL_COMPILED_ARTIFACT_QUALIFICATION.
GENUINE_TRANSITION=UNKNOWN_TO_CURRENT.
GENUINE_REPEAT_BUILD/PROOF_INVOCATIONS/REUSE/CONSERVATION=REUSE_CURRENT; invocations=0; changes=0; receipt and index sha256 byte-unchanged.
FINAL_CURRENT/STALE/UNKNOWN/NOT_QUALIFIED=3/6/11/1.
LOCAL_OR_INSTALLED_ARTIFACT_IDENTITY_STATUS=NOT_OBSERVED as commit-bound claim (canonical derivation only).
CI_MANDATORY_SCOPE_DELTA=0 GATE_TARGET_SUPPORT_DELTA=0 DEFAULT_GATE_SEMANTIC_DELTA=0 PRODUCTION_BEHAVIOR_DELTA=0
NEW_RUNTIME_AUTHORITIES/DEPENDENCIES/VERIFICATION_FRAMEWORKS=0/0/0 GENERAL_TRANSLATOR_DEVELOPMENT=0 HISTORICAL_EVIDENCE_MUTATIONS=0
GATES=repository-hygiene PASS (exit 0); extension-typecheck PASS (exit 0).
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-VTK-CQ-05-C1-CANONICAL-COMPILED-ARTIFACT-FRESHNESS-AND-SELECTIVE-ROUTE-CLOSURE
WORK_LEDGER_OUTSTANDING=child host-verified gates pending; root semantic attestation pending.
NEXT_ACT_RECOMMENDATION=implement and execute the dedicated E01-E12 controls; content-hash external Elm packages; only then reconsider D1 / scoped CI activation.
EXACT_REOPEN_CONDITION=author and run E01-E12 controls against the incumbent authority on the committed subject; add external Elm package content identities to the descriptor; rerun 71-test suite and gates; if all pass, promote to D1.
