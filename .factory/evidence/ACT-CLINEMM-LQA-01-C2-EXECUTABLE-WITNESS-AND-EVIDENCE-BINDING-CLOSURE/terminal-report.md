ACT_ID=ACT-CLINEMM-LQA-01-C2
TERMINAL_DISPOSITION=D2 LQA01_C2_PACKAGE_OR_CORRESPONDENCE_PARTIAL
CLASSIFICATION=BOUNDED_QUALIFICATION_FIX_FORWARD
ENTRY_HEAD=53da75add7d3e3ba12a2a9b97abd8ad4f851ffd5
ENTRY_TREE=2d658b76e0e4b7259852a210ff35bd35bfcee524
PREDECESSOR_CUSTODY=CONSERVED — C1 evidence root (13 entries) unchanged; C1 subject acbf191c reachable in history only; LQA-01 dossier present in this checkout (C1's local-absence limitation preserved, not rewritten); HAA-03-05 and ALS-05 evidence roots untouched; no stash/worktree operations.
F1_SAFE_EXECUTION_CONTRACT=CLOSED AS CONTRACT — incumbent launcher facts mapped (--disable-extensions, --disable-workspace-trust, --no-sandbox, --disable-gpu-sandbox, temp user-data-dir, updates/welcome/cached-data suppressed); these are configuration mappings only and do not establish filesystem containment, credential absence, network isolation or personal-profile isolation; a separate checkout/temp profile is NOT a boundary (C1 statement superseded); replacement run sheet refuses to authorize execution and requires independent operator/environment approval. Gate A holds: no approved isolated environment exists for this session.
OPERATOR_REVIEW_AND_RUN_SHEET=operator-review-run-sheet.md (supersedes C1 sheet; C1 sheet preserved unchanged in the C1 root)
F2_CANONICAL_TEST_COMPILE=OPEN — executed genuinely at the committed subject: `bun run compile-tests` EXIT=1 (tsc status 2), 6 distinct TS1343 diagnostics (import.meta under CommonJS) in 5 pre-existing production SDK modules. TS2307 class eliminated by 4 @cline/core/internal/* dist path mappings added to tsconfig.test.json (incumbent @cline/shared/* / @cline/core/cloud pattern). Failure is pre-existing repo-wide: identical diagnostic set reproduced with both LQA files excluded, none of the 9 modules touched by LQA-01-C1, and .factory/acts/ACT-CLINEMM-DEV-02A-C1.md §3 already records it.
SELECTED_RUNNER_AND_WITNESS_ARTIFACT_CORRESPONDENCE=STRUCTURAL/DERIVED — @vscode/test-cli glob over the real .vscode-test.mjs config selects out/src/hosts/vscode/code-intelligence-extension-host-witness.test.js (24 matched files, witness unique); emitted runtime require closure 19 modules, no substituted provider, none of the 5 TS1343 modules; --dry-run is not wired in the shipped CLI, so runner-executed selection and loaded-artifact identity are OPEN.
F3_INDEPENDENT_EVIDENCE_BINDING=CLOSED (controls executed) — assessment rewritten to three inputs (independently reviewed expectation / observation / runnerTerminal); strongest disposition LOCAL_BINDING_AGREEMENT, no PASS value; observed digests compared for equality against approved identities; terminal must be the named selected test and correlated by runId to the same execution; reviewed expectation must itself agree with frozen scenario/fixture/request/oracle/provider.
ACTUAL_OBSERVATION_AND_TERMINAL_PROVENANCE_LIMIT=No host-signed receipt channel exists in this route; terminal evidence is operator-supplied runner output; module digests are require.resolve identities (resolved files, not proof of loaded artifacts). Always reported in every assessment result.
WC01_WC06_RESULTS=WC01 SATISFIED(contract); WC02 NOT SATISFIED; WC03 PARTIAL; WC04 SATISFIED; WC05 SATISFIED; WC06 SATISFIED (see wc-matrix.json)
SCENARIO_ORACLE_AND_PRODUCTION_ROUTE_CONSERVATION=CONSERVED — witness test unchanged (sha256 dc66d48bb6bbacc337fb098043ab7fe39e556b174cf78b2b76a8c8b4812252e1), fixture 221 bytes sha256 f0b9fffd…, oracle line 2 cols 17-30, route tool -> host adapter -> editor-host boundary -> built-in TS/JS provider, real session read authority, real workspace trust.
PACKAGE_QUALIFICATION=NOT QUALIFIED (D2) — Gate B not met (canonical selected compile does not succeed); Gate A not met (no approved isolated environment).
REAL_PROVIDER_EXECUTION=NOT_EXECUTED
REAL_ENVIRONMENT_READINESS=NOT_READY (no approved isolated Extension Development Host provisioned to this session; editor provider version unobserved)
HAA03_05_SB01_REOPEN_DISPOSITION=NOT_REOPENED
ALS05_S08_REUSE_DISPOSITION=NOT_REOPENED — nothing reused; the package remains a carrier only for the precise matching obligation
FIRST_UNESTABLISHED_OBLIGATION=A production-scope decision on the 5 ESM-only SDK modules that use import.meta.url under the CommonJS mocha compile (or an authorized module-format migration of the mocha test compile); clearing it is the precondition for the canonical compile-tests to succeed, after which the operator-owned single witness execution can be considered.
PRODUCTION_BEHAVIOUR_AND_AUTHORITY_DELTA=NONE
TEST_INFRASTRUCTURE_DELTA=3 files: apps/vscode/src/test/lqa01c1/witness-evidence-assessment.ts (three-input binding contract), apps/vscode/src/sdk/__tests__/lqa01c1.witness-evidence-assessment.test.ts (14 SYNTHETIC controls), apps/vscode/tsconfig.test.json (4 @cline/core/internal/* dist path mappings)
TEST_EXECUTION=SYNTHETIC/STRUCTURAL controls EXECUTED 14 pass / 0 fail EXIT=0; canonical compile EXECUTED FAIL EXIT=1; real extension-host witness NOT_EXECUTED
SUBJECT_HEAD=75d2b1c4717dda8fb346d60981bd9195443036b8
SUBJECT_TREE=bcafbd1844fd5025830570c579c8a7451eef6d97
RUNTIME_ARTIFACT_CORRESPONDENCE=OPEN (resolved identities only; loaded-artifact identity unobservable without the host)
REPOSITORY_HYGIENE=PASS (22464 tracked paths, 0 ephemeral root fixtures, EXIT=0) at SUBJECT_HEAD
EXTENSION_TYPECHECK=PASS (bun x tsc --noEmit, EXIT=0) at SUBJECT_HEAD
OTHER_AFFECTED_GATES=biome lint on the 3 reviewed files EXIT=0; canonical compile-tests EXIT=1 (see F2); runner selection derivation structural only
WORK_LEDGER=root semantically attested; children repository-hygiene and extension-typecheck requested for host verification
NEW_FORMAL_VERIFICATION_EXECUTION=NOT_EXECUTED
HOST_SERVICE_OR_PERMISSION_CHANGE=NONE
LIVE_MODEL_QUALIFICATION=NOT_EXECUTED
VSIX_INSTALL=NOT_PERFORMED
FINAL_HEAD=EVIDENCE_COMMIT_CHILD_OF_SUBJECT_75d2b1c4 (see git log)
FINAL_TREE=TREE_OF_EVIDENCE_COMMIT_CHILD_OF_SUBJECT_75d2b1c4 (see git log)
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-LQA-01-C2-EXECUTABLE-WITNESS-AND-EVIDENCE-BINDING-CLOSURE/
EVIDENCE_MANIFEST_STATUS=SEALED (sorted self-excluded SHA256SUMS; verified)
PUSH=NOT_PERFORMED
OPERATOR_HANDOFF_OR_SINGLE_SUCCESSOR=SINGLE NEXT ACTION: obtain an authorized decision (production change to the 5 import.meta.url SDK modules or an authorized module-format migration of the mocha test compile) so that `bun run compile-tests` succeeds at the reviewed subject; until then no operator execution is offered.

- F1 closed as a contract only: the incumbent launcher's protections are configuration-mapped, not a containment boundary; the replacement run sheet refuses to authorize execution and requires independent environment approval.
- F2 executed and genuinely failed: `bun run compile-tests` EXIT=1 with 6 TS1343 diagnostics in 5 pre-existing production modules; the TS2307 subpath class was eliminated by 4 test-tsconfig dist mappings; 815 files (incl. the witness, sha256 906178da…, 14139 bytes) were emitted from the reviewed subject.
- F3 closed: the assessment now takes independently reviewed expectation + observation + runner terminal, returns at most LOCAL_BINDING_AGREEMENT, compares digests for equality and requires runId-correlated named-test terminal evidence; 14 SYNTHETIC/STRUCTURAL controls pass.
- Strongest invariant and claim ceiling: no incomplete, mismatched, unbound, non-correlated or non-success package can reach binding agreement, and binding agreement is explicitly not a real-execution PASS or a receipt.
- Gates/custody: hygiene PASS, extension typecheck PASS, biome PASS, controls PASS at SUBJECT_HEAD 75d2b1c4; test-infrastructure commit and evidence commit separated; SHA256SUMS sealed; no production edit, no push, no VSIX, no Electron probe.
