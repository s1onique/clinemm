# ACT-CLINEMM-VTK-CQ-06-C2 — TERMINAL REPORT

ACT_ID=ACT-CLINEMM-VTK-CQ-06-C2-HOSTED-RUNNER-BOOTSTRAP-AND-OPERATIONAL-CLOSURE

TERMINAL_DISPOSITION=D2 CQ06_C2_BOOTSTRAP_OR_HOSTED_WITNESS_PARTIAL — bounded ACT-owned
bootstrap source + local validation delivered; the hosted admission run, activation and the
A08a/A08b hosted witnesses are absent because the sandbox cannot authenticate to
`s1onique/clinemm` (SSH key load `Operation not permitted` then publickey denied; `gh` token
invalid). Per the ACT the operator handoff (operator-handoff.md) carries the hosted
observation in; activation stays OFF.

ENTRY_HEAD/TREE=21fab800c70c4ed986f344ef9302ef634bf16847 / 02f4db6e689074e0e16f8846964acb7a7ea63474
SUBJECT_HEAD/TREE=the commit introducing this evidence root and the workflow/bootstrap source
(cannot self-embed its own SHA); tree and gates recorded in w4/gates-subject.txt
FINAL_HEAD/TREE=reported at attestation (commit(s) carrying this report + gate receipts)

C1_EVIDENCE_AND_PROTECTED_CUSTODY=CQ-06-C1 D4 and its evidence root admitted by actual committed
identities; protected stash `stash@{0}` and two prunable foreign worktrees preserved; accepted
index entry ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-17d47d868d6e + receipt e52baf38… byte-unchanged.
OPERATOR_CONNECTIVITY_OBSERVED/SANDBOX_CONNECTIVITY=operator-reported (authenticated alexclear, clean
main 21fab800c) / sandbox UNAVAILABLE (remote auth refused — no credential touched or created).

ENTRY_SELECTED_STATUS/REASONS=vtk10.elm-obligation-eligibility = UNKNOWN at entry (not C1's STALE):
baseline REFUSED CANONICAL_BINDING_ACCEPTANCE_NOT_INDEXED + RECEIPT_MISSING; sourceFreshness
INCOMPLETE, INPUT_CHANGED (Codec.elm, Domain.elm, Main.elm, Transition.elm) +
LEGACY_UNRECORDED_REQUIRED_INPUTS(37) + TOOLCHAIN_IDENTITY_INCOMPLETE; action ACQUIRE_EVIDENCE.
CI enrolled check: FAILED, SELECTION_DIAGNOSE_UNKNOWN, CANONICAL_NODE_UNAVAILABLE (no node on PATH),
CI_ENROLLED_NOT_CURRENT (w0-ci-check-enrolled.json). Counts recomputed, not forced.
EXACT_ENROLLED_SUBJECT/SCOPE=vtk10.elm-obligation-eligibility / VTK10_CANONICAL_COMPILED_ARTIFACT_QUALIFICATION

BOOTSTRAP_WORKFLOW_AND_SETUP_IDENTITY=.github/workflows/vtk-qualification-freshness.yml job
`runner-admission` (workflow_dispatch, mode=runner-admission, expected_head guard, macos-15, 55 min,
contents: read, NOT activation-gated, NOT a required check) + ci-runner-bootstrap.sh (pins read from
registrations.ts; tracked Elm 0.19.2 verified by elm.version+elm.sha256; official nix + pinned flake
flake.lock 28f6276b…; npm ci + bun install --frozen-lockfile; disposable ELM_HOME warm-up) +
ci-admitted-command.sh + ci-runner-admission.ts. Enrolled candidate uses the SAME runner + bootstrap.
HOSTED_ADMISSION_RUN_ID/ATTEMPT/COMMIT/TREE=NOT_EXECUTED — no hosted run (operator dispatch pending)
RUNNER_IMAGE/OS/ARCH/EFFECTIVE_TOOLCHAIN/PACKAGE_BINDING=NOT ADMITTED. GitHub-hosted reference only:
macos-15 = arm64 macOS 15.8.3 image 20261207.0585.1, Node 22.23.5, no nix/elm/dafny/z3/bun → nix
provides the pinned toolchain. LOCAL observation: darwin-arm64, dafny 4.11.0, z3 4.16.0, node
v22.22.3, bun 1.4.4, Elm 0.19.2 (sha256 3e65ac3e…), flake.lock 28f6276b…, bun.lock/package-lock bound.
REAL_BUILD_LOADER_PREFLIGHT/CONSERVATION=LOCAL ONLY (w1-local-admission-probe.json): admitted=true,
reasons=[], preflight.ok=true, disposable clean build ok sha256
79e2529c7e7def8160a84cf65e819a0c300a72c6e9cbe7bf50374f1f8c7b14cf (256124 B, the exact digest of C1's
genuine campaign), loader admitted 10 methods, tampered copy refused, canonical vendor/node_modules
conserved. NOT hosted.
A01_A07_CONSERVATION_AND_IMPACTED_REGRESSIONS=CQ-06 fixture suite 7/7 pass; new C2/A01–A04 4/4 pass;
A05/A06 controls untouched (no publication/route code changed). C1 baseline 94 pass / 3 pre-existing
(C03, C05, IT3) not weakened; no broad formal campaign repeated (no proof contract change).
OPERATOR_APPROVED_PUBLICATION_POLICY_AND_IDENTITY=NOT_OBTAINED / NOT_OBSERVED (no remote).
ACTIVATION_VARIABLE_OBSERVED_STATE=NOT SET / NOT OBSERVABLE from sandbox; activation remains OFF.
A08A_HOSTED_AUTOMATIC_EVENT/RUN_ID/ATTEMPT/COMMIT/TREE=NOT_EXECUTED
PRIOR_STATUS/INVOCATION_COUNT/QUALIFICATION_RESULTS=NOT_EXECUTED
SUCCESSOR_RECEIPT_SHA256/INPUT_FINGERPRINT/ACCEPTANCE_ID=NONE (no hosted publication)
REMOTE_PUBLICATION_COMMIT/TREE/ALLOWED_CHANGE_SET=NONE
REMOTE_COMMITTED_CURRENT_SCOPE_AND_OBSERVATION=NOT_OBSERVED
A08B_HOSTED_AUTOMATIC_EVENT/RUN_ID/ATTEMPT/COMMIT/TREE=NOT_EXECUTED
REUSE_RESULT/INVOCATION_COUNT/PUBLICATION_COUNT=NOT_EXECUTED
HISTORICAL_RECEIPT_AND_INDEX_CONSERVATION=conserved byte-unchanged (local check)
BOT_EVENT_AND_LOOP_GUARD=NOT_EXECUTED (no hosted publication); evidence-only control unchanged
ONE_TIME_OPERATOR_ACTIONS/PER_REVISION_MANUAL_INTERVENTION_COUNT=pending: push source, dispatch
runner-admission (see operator-handoff.md), then (after admission) activate; per-revision manual
intervention NOT reduced to 0 yet.
AUTOMATIC_FRESHNESS/REQUALIFICATION/PUBLICATION=source/bootstrap ready; hosted automation NOT established.
FULL_INVENTORY_CURRENT/STALE/UNKNOWN/NOT_QUALIFIED=0 / 9 / 11 / 1 (21 subjects at entry HEAD 21fab800c)
LOCAL_INSTALLED_EXECUTING_ARTIFACT_IDENTITY=NOT_OBSERVED
PRODUCTION/DEFAULT_GATE/CI_SCOPE/HISTORICAL_EVIDENCE_DELTA=production source 0; default gate 0; runtime 0;
historical receipts/index 0. Changed: one workflow file + 4 new status/ source/test files (ACT-owned) +
this evidence root. No proof model, registration, receipt or index byte modified.
GATES_AND_HOST_RECEIPTS=repository-hygiene and extension-typecheck executed on the committed subject
(see w4/).
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-VTK-CQ-06-C2-HOSTED-RUNNER-BOOTSTRAP-AND-OPERATIONAL-CLOSURE/
WORK_LEDGER_OUTSTANDING=root settled by attestation (D2); children repository-hygiene and
extension-typecheck settled by host verification of the committed gate receipts.
OPERATOR_ACTION_IF_REQUIRED=1) push the committed source to main (ordinary push); 2) dispatch
`gh workflow run vtk-qualification-freshness.yml --ref main -f mode=runner-admission -f expected_head=$(git rev-parse HEAD)`;
3) retrieve cq06-runner-admission-<run_id>.json + run ID/attempt/event/headSha; 4) only after admission:
set CQ06_UNATTENDED_ACTIVATION=authorized (explicit approval) and let the next trusted relevant push
give A08a and a later unrelated revision give A08b.
EXACT_REOPEN_CONDITION=A hosted runner-admission run exists (run ID/attempt/commit/tree + artifact);
or the enrolled subject/closure/route changes; or the admitted runner/setup identity changes; or
activation/publication policy is decided.
