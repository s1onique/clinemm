ACT_ID=ACT-CLINEMM-LQA-01-C1
TERMINAL_DISPOSITION=D2 LQA01_C1_WITNESS_PACKAGE_PREPARED_REAL_EXECUTION_OPEN
CLASSIFICATION=TEST_ONLY_QUALIFICATION_WITNESS
ENTRY_HEAD=041fe86065f612fb22ab9065831e9894cf4cd7c2
ENTRY_TREE=95c2ff5ab6897fa5810019df06539cbcaac1fa0d
PREDECESSOR_CUSTODY=LQA-01 evidence root/dossier ABSENT from this checkout (no LQA-01 evidence dir, ACT, ledger item or git log hit); historical anchors accepted as supplied, not reconstructable here. HAA-03-05 evidence root present (SB01 NOT_EXECUTED/ENVIRONMENT_BLOCKED); ALS-05 evidence root present (S08 NOT_EXECUTED). Conserved.
SELECTED_PRODUCTION_SEAM=apps/vscode/src/sdk/code-intelligence-tool.ts createCodeIntelligenceTool -> apps/vscode/src/sdk/code-intelligence-vscode-host.ts createVscodeCodeIntelligenceHost (real vscode module) -> apps/vscode/src/hosts/vscode/code-intelligence-editor-host.ts dispatchCodeIntelligenceProviderCommand -> vscode.executeDefinitionProvider (built-in TS/JS provider); real read authority createSessionCodeIntelligenceReadAuthority(cwd); trust = real vscode.workspace.isTrusted.
SCENARIO_AND_FIXED_ORACLE=LQA01-C1-SC01 v1; fixture definition-witness.ts 221 bytes sha256 f0b9fffd283f1669f5f51c5eb807bd6152daf1704dc5ddf66247dd61a125c7dd (ASCII, 1 declaration + 1 call); request {operation:definition, path:definition-witness.ts, line:7, column:9}; oracle {path:definition-witness.ts, range:{startLine:2,startColumn:17,endLine:2,endColumn:30}} derived from the checked-in fixture and reconciled with shipped provider source + production normalizer, not from any provider response.
TEST_PACKAGE_REVIEW_AND_OPERATOR_RUN_SHEET=apps/vscode/src/hosts/vscode/code-intelligence-extension-host-witness.test.ts (mocha witness) + apps/vscode/src/test/lqa01c1/witness-evidence-assessment.ts (test-only assessment) + apps/vscode/src/sdk/__tests__/lqa01c1.witness-evidence-assessment.test.ts (SYNTHETIC controls); review sheet .factory/evidence/ACT-CLINEMM-LQA-01-C1-DETERMINISTIC-EXTENSION-HOST-QUALIFICATION-WITNESS/operator-run-sheet.md; manifest scenario-oracle-manifest.json; contract evidence-contract.json.
AUTHORIZED_ENVIRONMENT=NONE provisioned to this agent session for the real witness. Real execution requires an operator-authorized isolated Extension Development Host via the repository @vscode/test-cli/@vscode/test-electron route (launch args include --disable-workspace-trust/--disable-extensions) with bun + node>=22 on PATH.
HISTORICAL_READINESS_BLOCKER_CONSERVED=YES — Electron/extension-host unavailable to the agent (historical SIGSEGV class; not re-probed). Additionally this shell has no node on PATH, so compile-tests (scripts/build-tests.js) could not execute locally.
REVIEWED_ARTIFACT_AND_LOADED_ARTIFACT_CORRESPONDENCE=OPEN — runner/resolution route mapped from current files; witness captures runtime sha256 of its loaded test module and of the four production modules via require.resolve at execution; loaded correspondence unobserved because the real test did not run; mocha compile NOT_EXECUTED locally (no node).
EW01_EW06_RESULTS=EW01 ESTABLISHED(preparation); EW02 OPEN(loaded correspondence unobserved); EW03 NOT_EXECUTED; EW04 NOT_EXECUTED; EW05 ESTABLISHED(SYNTHETIC/STRUCTURAL controls, 11/11 pass); EW06 ESTABLISHED(preparation)
REAL_PROVIDER_EXECUTION=NOT_EXECUTED
ACTUAL_OBSERVED_ORACLE_COMPARISON=NOT_EXECUTED (no real observation; the fixed test asserts the oracle itself — no manual screen interpretation)
ACTUAL_TERMINAL_RESULT_AND_EXECUTION_CORRELATION=NOT_EXECUTED (no runner terminal result exists; witness emits runId + pid + timestamps at execution)
EVIDENCE_ASSESSMENT_CONTROLS=11 bun:test SYNTHETIC controls PASS (EXIT=0): complete matching record -> PASS; not_executed -> PREPARED; missing result/range mismatch/non-ok status/request-oracle mismatch/missing binding/missing provider/missing artifact digest/scenario mismatch/wrong schema/missing or non-success terminal -> never PASS; executed failed terminal -> FAIL; timed_out/cancelled/environment_unavailable propagated
HAA03_05_SB01_REOPEN_DISPOSITION=NOT_REOPENED — no real witness evidence; SB01 remains NOT_EXECUTED and is reopened only by a matching operator-executed PASS package
ALS05_S08_REUSE_DISPOSITION=NOT_EXECUTED — I reused nothing; the package is a reusable carrier for the precise matching real-provider obligation in S08
FIRST_UNESTABLISHED_OBLIGATION=One operator-authorized isolated Extension Development Host execution of LQA01-C1-SC01 on SUBJECT_HEAD 8025b537f9894139fbb629769b083ae982331048 producing the observation record and runner terminal result (EW03/EW04)
PRODUCTION_DELTA=NONE
TEST_ONLY_DELTA=3 new committed files (witness test, assessment module, bun:test controls); no harness/production edit
TEST_EXECUTION=SYNTHETIC controls EXECUTED (11/11); real extension-host witness NOT_EXECUTED
SUBJECT_HEAD=8025b537f9894139fbb629769b083ae982331048
SUBJECT_TREE=cfd32853c0ddc5ea1193084748ccec0f6de51c24
RUNTIME_ARTIFACT_CORRESPONDENCE=OPEN (see REVIEWED_ARTIFACT_AND_LOADED_ARTIFACT_CORRESPONDENCE)
REPOSITORY_HYGIENE=PASS (22387 tracked paths, 0 ephemeral root fixtures, EXIT=0) at SUBJECT_HEAD
EXTENSION_TYPECHECK=PASS (bun x tsc --noEmit, EXIT=0) at SUBJECT_HEAD
OTHER_AFFECTED_GATES=biome lint on 3 new files PASS; mocha compile-tests NOT_EXECUTABLE locally (no node); targeted commonjs probe informational only (10 pre-existing transitive errors, none in new file)
WORK_LEDGER=root semantically attested; children repository-hygiene and extension-typecheck settled through attestation/host verification
NEW_FORMAL_VERIFICATION_EXECUTION=NOT_EXECUTED
HOST_SERVICE_OR_PERMISSION_CHANGE=NONE
LIVE_MODEL_QUALIFICATION=NOT_EXECUTED
VSIX_INSTALL=NOT_PERFORMED
FINAL_HEAD=EVIDENCE_COMMIT_ON_SUBJECT_HEAD_8025b537 (see git log)
FINAL_TREE=EVIDENCE_COMMIT_TREE_OF_SUBJECT_HEAD_8025b537
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-LQA-01-C1-DETERMINISTIC-EXTENSION-HOST-QUALIFICATION-WITNESS/
EVIDENCE_MANIFEST_STATUS=SEALED (sorted self-excluded SHA256SUMS; verified)
PUSH=NOT_PERFORMED
OPERATOR_HANDOFF_OR_SINGLE_SUCCESSOR=Operator runs operator-run-sheet.md once in an authorized isolated Extension Development Host and returns lqa01c1-observation.json + runner.log (+ environment facts). On matching PASS, LQA-02 advances on qualification adjudication and receipt-admission correspondence and HAA-03-05 SB01 may reopen; otherwise preserve evidence and stop.

- Fixed package: one mocha witness (real tool -> real host adapter -> editor-host boundary -> built-in TS/JS provider), frozen ASCII fixture (sha256 f0b9fffd...) and a frozen independent oracle (line 2, cols 17-30), plus a test-only assessment with 11 SYNTHETIC controls.
- Real route / gap: the chain is source-mapped to current production factories and host inputs; the real execution gap is exactly one operator-run Extension Development Host execution — the agent environment cannot launch Electron (and has no node for compile-tests).
- Strongest established invariant: the semantic test asserts the exact oracle itself (fixed, fixture-derived, provider-source-reconciled), and no incomplete/mismatched/missing-result/non-success record can be classified PASS by the assessment (11/11 synthetic controls).
- Gates/custody: repository hygiene PASS, extension typecheck PASS, biome lint PASS, synthetic controls PASS at SUBJECT_HEAD 8025b537...; test-only delta committed separately from this evidence root; SHA-256SUMS sealed; no production edit, no push, no VSIX.
- Single next action: operator executes the reviewed package once in an authorized isolated extension-test environment per `operator-run-sheet.md` and returns the observation + terminal result for LQA-02 assessment.
