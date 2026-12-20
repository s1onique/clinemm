# Terminal report — ACT-CLINEMM-VTK-CQ-03-C1

ACT_ID=ACT-CLINEMM-VTK-CQ-03-C1-SELECTIVE-REQUALIFICATION-PUBLICATION-INTEGRITY
TERMINAL_DISPOSITION=D1 CQ03_C1_SINGLE_SUBJECT_PUBLICATION_AND_GENUINE_REUSE_QUALIFIED

ENTRY_HEAD/TREE=8f4280051b2a35c756cc394767cb11ff8a94721b / df36230585289d772f4b1063abc7fb550a5b5dac
EXECUTION_SUBJECT_HEAD/TREE=b0108faa9bb9615b846db095f4d13f70e23db74e / 4388c5a50d54e464a9cd28f6a796d29199cb7b0a
FINAL_HEAD/TREE=recorded in the operator-facing summary after the last commit (self-referential SHAs are never predicted here; see `git log` for the ACT-CLINEMM-VTK-CQ-03-C1 commits).

CANONICAL_ROOT_AND_TARGET_CUSTODY=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth, origin s1onique/clinemm, branch main; ENTRY clean (0 tracked dirt, 0 untracked); no active git operation.

PREDECESSOR_CQ03_D2_CUSTODY=CQ-03 D2 (CQ03_SELECTIVE_REQUALIFICATION_PARTIAL) retained unchanged. Historical final commit d50fc5835c96a101d1ac633e9b3b2f2eb3c7619d (tree 2d8e9b3c727a3c02a83e6a7048d3e1457579243b) present; ENTRY is its rebased equivalent (CQ-03 subject paths blob-identical; wider diff = newer base commits only).

F1_EXECUTION_SUBJECT_CONSERVATION=CLOSED. Post-run conservation probe (POST_RUN_CONTEXT_DRIFT, real gitContextConservationProbe: HEAD/tree/clean + receipt recorded inputs vs committed blobs) runs after the gate and before acceptance; refusal conserves the raw run. Custody assumption recorded: two endpoint observations over a clean tracked worktree; NOT a claim of continuous isolation.

F2_SUCCESSOR_IDENTITY_AND_PUBLICATION_CONSERVATION=CLOSED. Evidence-derived identity (successorEvidenceIdentity, token-based acceptance id and receipt path), ACT-evidence-root confinement, no-clobber receipt write (identical bytes reused, different bytes conflicted), index custody recheck, PUBLICATION_WRITE_FAILED typing, distinct levels (candidateValidated / candidateFilesPrepared / published / acceptanceStage); ACCEPTED only when the index was published; lineage via supersedesAcceptanceId; incumbent index schema and status parser unchanged; all other entries and historical receipts byte-preserved.

F3_CLI_RESULT_SEMANTICS=CLOSED. Exit codes 0 (PLAN_ONLY / REUSE_CURRENT / CANDIDATE_PREPARED only), 1 qualification/publication failure, 2 invalid arguments, 3 blocked. Blocked selection no longer exits 0; candidate preparation reports committedAcceptance=false.

F4_SINGLE_SUBJECT_CONTAINMENT=CLOSED BY TESTS. Execute mode rejects >1 selection and --limit != 1 before any invocation (exit 2, zero runs, zero writes); read-only roster plan retained. Batch publication NOT SUPPORTED.

CASES_EXPECTED/EXECUTED/PASS/FAIL/NOT_EXECUTED=Q1–Q9 (9 planned controls) + incumbent suites. Selective suite 17 executed / 17 pass / 0 fail. Status suite 40 executed / 40 pass / 0 fail. 0 not executed. (Full VTK suite deliberately NOT executed — out of scope.)

INCUMBENT_STATUS_AND_SELECTIVE_TEST_RESULTS=freshness-status.test.ts 40 pass / 0 fail (285 expect); selective-requalify.test.ts 17 pass / 0 fail (190 expect). Five legacy-family incumbent controls (Q05, C01, C02, C07, IT1) were adjusted to evaluate the same live snapshot with the new successor entry removed from the evaluated index in memory — documented in w2/controls-census.md; no assertion weakened.

INITIAL_CURRENT/STALE/UNKNOWN/NOT_QUALIFIED=1 / 6 / 13 / 1 (recomputed at ENTRY)

GENUINE_SELECTED_SUBJECT_AND_SCOPE=vtk-kernel.renewal-budget, declared scope RENEWAL_BUDGET_PROOF_RECEIPT, required scopes BASE_PROOF_QUALIFICATION + EXECUTABLE_QUALIFICATION + FINAL_COMPOSED_QUALIFICATION, route `tools/formal-verification/qualify.sh --kernel renewal-budget`.

GENUINE_PRIOR_STATUS_AND_REASONS=UNKNOWN with LEGACY_UNRECORDED_REQUIRED_INPUTS + TOOLCHAIN_IDENTITY_INCOMPLETE (readiness REGISTERED). No genuine supported STALE subject existed (all six STALE subjects are unsupported gate targets).

PINNED_AND_EFFECTIVE_ENVIRONMENT=dafny 4.11.0, z3 4.16.0, node v22.22.3 (major 22), bun 1.3.14, lemmascript 0.6.21, flake.lock nixpkgs 8c91a71d13451abc40eb9dae8910f972f979852f. No repin. Host nix fetcher cache is read-only, so XDG_CACHE_HOME is redirected to a writable temp dir (offline, path: input already in store; documented in w0/preflight-environment.txt).

GENUINE_RUN_COMMAND_AND_EXIT=`bun tools/formal-verification/status/selective-requalify.ts --execute --select vtk-kernel.renewal-budget --receipt-dir <ACT evidence root>/w3` → CLI exit 0 (stage CANDIDATE_PREPARED); gate `qualify.sh --kernel renewal-budget` exit 0, no signal, no timeout; 1 invocation; no retry.

GENUINE_REQUIRED_GATE_RESULTS_AND_EXCLUSIONS=receipt verdict PASS for schema vtk-gate-receipt-v2 with all three required scopes present (BASE_PROOF_QUALIFICATION, EXECUTABLE_QUALIFICATION, FINAL_COMPOSED_QUALIFICATION). Composed/adversarial assurance beyond the gate's own scope is NOT claimed.

POST_RUN_AND_PRE_PUBLICATION_CONSERVATION=postRunConservation {ok:true, reasons:[]}; index custody probe passed immediately before publication.

SUCCESSOR_RECEIPT_SHA256/INPUT_FINGERPRINT/ACCEPTANCE_ID=4c6c5b12563394ddcc2fdf051508936e64d0134ae71d8cffa2f6b2128c1cdb64 / aac51d2a01a1faf227148141b883c0523403582737005164a5564a1a1bfe533c / ACC-CQ03-RENEWAL-BUDGET-4c934ed61388

PUBLICATION_COMMIT_AND_TREE=e7bd8c7007ca04590a2b7176ee069149d9d118b1 / e43b5357302a8ceb6700d020e0c94722b499b167

COMMITTED_CURRENT_STATUS_OBSERVATION=vtk-kernel.renewal-budget CURRENT (`RENEWAL_BUDGET_PROOF_RECEIPT`), no reasons, selected from ACCEPTED_INDEX_ENTRY ACC-CQ03-RENEWAL-BUDGET-4c934ed61388, re-evaluated over the committed snapshot e7bd8c70.

GENUINE_TRANSITION=UNKNOWN_TO_CURRENT

GENUINE_REPEAT_RUN_INVOCATIONS/REUSE/INDEX_AND_RECEIPT_CONSERVATION=0 invocations, stage REUSE_CURRENT, exit 0; receipt and index SHA-256 identical before/after (REPEAT_BYTES_UNCHANGED=YES).

C1_EDITOR_AUTO_APPROVAL_CONTROL=ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001 (receipt SHA-256 b66afb3e…4d43ef) remains CURRENT from its unchanged receipt path; its index entry byte-preserved; no legitimately changed input observed.

FINAL_CURRENT/STALE/UNKNOWN/NOT_QUALIFIED=2 / 6 / 12 / 1 (only vtk-kernel.renewal-budget changed)

GATE_TARGET_AND_VTK10_SUPPORT_STATUS=UNCHANGED and NOT SUPPORTED by this ACT. Six gate targets remain STALE and unsupported (receipt text binding never records load-bearing toolchain identity). VTK-10 source qualification stays historically V3; its compiled-scope freshness stays UNKNOWN / ARTIFACT_INPUT_UNOBSERVABLE.

AUTOMATIC_REQUALIFICATION=EXPLICIT_SINGLE_SUBJECT_ONLY
BATCH_EXECUTION=NOT_SUPPORTED
CI_INTEGRATION=NOT_ACTIVATED
PRODUCTION_BEHAVIOR_DELTA=0
DEFAULT_GATE_SEMANTIC_DELTA=0
NEW_RUNTIME_AUTHORITIES=0
NEW_RUNTIME_DEPENDENCIES=0
NEW_VERIFICATION_FRAMEWORKS=0
HISTORICAL_EVIDENCE_MUTATIONS=0

GATES=repository-hygiene PASS (exit 0, "repository-root hygiene gate PASS: 22059 tracked paths, 0 ephemeral root fixtures"); extension-typecheck PASS (exit 0, `bun -F clinemm check-types`: protos + tsc + compat + webview). Recorded in w4/gate-repository-hygiene.txt and w4/gate-extension-typecheck.txt.

EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-VTK-CQ-03-C1-SELECTIVE-REQUALIFICATION-PUBLICATION-INTEGRITY/

PROTECTED_CUSTODY=stash@{0} (SEP01-baseline-vscode) untouched; foreign worktrees acos-base-0f9 and wt-bjcc04c1 untouched; no historical receipt or qualification evidence modified. One untracked gate scratch directory `tools/formal-verification/verification/harness_vtk05_correspondence-py/` was produced by the genuine Dafny gate run; it is left in place (untracked, outside every qualification input) and was not cleaned or committed.

WORK_LEDGER_OUTSTANDING=none after this attestation (children repository-hygiene and extension-typecheck settled by their gate runs; root attested).

CQ04_ADMISSION=MAY PROCEED ONLY for the precisely qualified single-subject explicit route. CI policy must be fail-closed: a non-CURRENT subject must not be treated as passing, and no gate-target or VTK-10 compiled-scope coverage may be claimed.

NEXT_ACT_RECOMMENDATION=ACT-CLINEMM-VTK-CQ-04 (fail-closed CI enforcement design for the qualified single-subject route only), NOT opened automatically.

EXACT_REOPEN_CONDITION=If a future change alters the required-input closure, the status authority policy, the accepted-index schema, or the pin set, re-run the genuine single-subject qualification before extending any CI claim. A genuine supported STALE → CURRENT transition remains unexecuted; it can be supplied later by a naturally STALE supported subject without reopening this source work.

## Limitations (honest)

1. GENUINE_TRANSITION is UNKNOWN → CURRENT. No STALE → CURRENT was executed (no supported STALE subject exists).
2. Two endpoint conservation probes (pre-run and post-run) bound the interval; they do not prove continuous isolation against an out-of-band mutator.
3. Publication atomicity is "receipt first, index last" plus index-custody recheck; there is no transactional multi-file commit service, and a crash between the two writes leaves the receipt present but unreferenced (the last committed acceptance stays valid).
4. A separate pre-repair RED log was not archived; the defect confirmation is structural (ENTRY source) and the GREEN evidence is the executed control suite.
5. `bun run -F clinemm check-types` runs `biome format --write` and reported "Fixed 1 file" with no net working-tree change (git diff empty after the run).
6. Gate-target receipts and VTK-10 compiled artifacts are out of scope and unchanged.
