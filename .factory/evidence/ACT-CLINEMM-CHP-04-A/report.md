# ACT-CLINEMM-CHP-04-A — terminal report

ACT_ID=ACT-CLINEMM-CHP-04-A
TERMINAL_DISPOSITION=D1 CHP04A_INCREMENTAL_COMPARISON_EPOCH_SOURCE_CLOSED
ENTRY_HEAD/TREE=2767b0f3797b2278df961dd3edd9eeefcbe8f62c / 1709f3ccda1f3d06c13c1dfe2dce2ecab3a4b71a
SUBJECT_HEAD/TREE=c9c56d69f9d5bcbbd8b2189f0bf79027fbd9c81c / b498ad94affbeccc1a39d6b962d8a6d02d3a9c17
FINAL_HEAD/TREE=the evidence-only commit containing this evidence tree (actual hash reported in terminal answer)
PARENT_CUSTODY_AND_MANIFEST_VERIFICATION=clean checkout at ENTRY on main; origin git@github.com:s1onique/clinemm.git; no active git operation; two protected stashes untouched (daf01-wip, DURABLE-JOB-OBSERVATION-01-CORRECTION-02); C8 evidence SHA256SUMS 20/20 OK; C8 commit objects 21fab800/124ae681/d2c293e2 and trees 02f4db6e/a1ae1314/914c884a resolve; C8 evidence bytes unchanged.
HISTORICAL_CHP01_AND_CHP02_EPOCH_CONSERVATION=HISTORICAL_CHP01_PIN_CONSERVED; prior snapshot keys clinemm/clinemm-current/opencode-v2.6.6/opencode-dev and their leaf manifests preserved append-only; superseded epoch mapping now records clinemm-current under its own key; old capabilities/coverage/pins/inventory/projections recoverable from committed objects.
PREVIOUS_COMPARISON_PINS_AND_CATALOGUE_IDENTITY=clinemm-current 20a7e05108e92839a271618815cb31de9ea8c14a/05bc7738ff8c6b71ece1c7a8e082e0e54c1d1da9; clinemm historical b7898382/a6d30518; opencode v2.6.6 bd15a6c20/2ecf21f6; prior catalogue blob 5dbb4191 (HEAD-vintage) / c1155c3f (C8 subject); baseline 97 UNQUALIFIED 1 PARTIAL_OVERLAP 80 CLINEMM_ONLY 8 OPENCODE_ONLY 8; KEEP 84 ADOPT 7 ADAPT 6 UNREVIEWED 0; coverage rows 22 (20 PARTIAL, 2 EXAMINED).
CANDIDATE_CLINEMM_COMPARISON_PIN=2767b0f3797b2278df961dd3edd9eeefcbe8f62c / 1709f3ccda1f3d06c13c1dfe2dce2ecab3a4b71a (clean committed ENTRY_HEAD; new immutable key clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c)
OPENCODE_STABLE_SELECTION_AND_CUSTODY=v2.6.6 bd15a6c20e7fc1af357e209f5627f184e644c40c / 2ecf21f6f88ff20ee383e342f582af77cd90c9a2 verified in preserved bare snapshot /private/tmp/chp-opencode-stable (refs/tags/v2.6.6 only); no strictly newer stable tag verifiable without upstream fetch/execution; retained, not downgraded; opencode-dev 285ae0a4 observed only.
ACTIVE_COMPARISON_PINS_AT_EXIT=clinemm=2767b0f3797b2278df961dd3edd9eeefcbe8f62c/1709f3ccda1f3d06c13c1dfe2dce2ecab3a4b71a; opencode=v2.6.6 bd15a6c20e7fc1af357e209f5627f184e644c40c/2ecf21f6f88ff20ee383e342f582af77cd90c9a2
REPEAT_ADVANCE_PREFLIGHT_AND_BOUNDED_RED_GREEN_IF_NEEDED=YES: RED 1 pass/4 fail against original advance-comparison-snapshot.ts on synthetic committed-tree fixtures; narrow repair (preflight-before-write, immutable key rejection, append-only snapshots, per-key superseded epoch mapping, --act-id, --root, --content-reviewed); GREEN 5 pass/0 fail.
LEAF_ACCOUNTING_AND_PRODUCT_DRIFT_BY_SIDE=clinemm added 536 / changed 50 / removed 0 (old 22316 -> new 22852, pending 0); non-Factory product changes: apps/vscode 26 changed + 14 added, tools/formal-verification 13 changed + 12 added, .github/workflows 1 changed; opencode unchanged.
SOURCE_CONTENT_COVERAGE_SCOPE=14 paths actually content-reviewed at the new snapshot (contentReviewedCount=14); prior CHP-01 reviewed set not copied forward; all other classifications are accounting only, not content examination.
EXISTING_ID_DRIFT_DISPOSITIONS=UNCHANGED_REBOUND 85; CHANGED_REVIEWED 12 (obs.trace, cm.verification.twl, cm.verification.formal, cm.background.elm, cm.continuation.cardinality, cm.sandbox, cm.capture.provider, cm.qualification.cq, cm.policy.shadow, cm.resource.admission, cm.verification.baseline, cm.verification.verifiedexecution); STALE_UNQUALIFIED 0; REMOVED_OR_SUPERSEDED 0; NEWLY_ADJUDICATED 0.
ACTIVE_ANCHOR_SIDE_PIN_VALIDATION=validator PASS: all 353 clinemm anchors rebound to new snapshot key with new object ids; all 307 opencode anchors unchanged side; SIDE_IDENTITY/EVIDENCE_ANCHOR_BINDING/COMPARISON_TRANSITION unchanged.
NEGATIVE_SCOPE_AND_GATE_DEFAULT_RECONCILIATION=9 clinemm-side negative scopes re-run at new pin; 8 re-established, cm.verification.baseline perimeter changed and refreshed; opencode-side scopes retained (unchanged side); no gate defaults declared (gate null); dogfood append reviewed.
BRQ_BASELINE_RELATIVE_VERIFICATION_REASSESSMENT=cm.verification.baseline remains UNQUALIFIED / CODE_PRESENT_UNREACHABLE; new observation/settlement/coordinator/opt-in gate source exists; no production caller; default OFF in every profile; no TEST_EXECUTED/LIVE claim.
CQ_VERIFIED_EXECUTION_AND_HOST_AUTHORITY_REFRESH=CHANGED_REVIEWED: CQ freshness/requalify/registration/CI source and workflow changed; source-level only, no hosted runner activation; host authority anchors unchanged or append-adjacent.
DURABILITY_ORCHESTRATION_CONTEXT_AND_EVIDENCE_REFRESH=CHANGED_REVIEWED where anchors changed; others UNCHANGED_REBOUND (no observed relevant changed dependency/registration).
C8_NONBLOCKING_FIX_FORWARD=policy.provider consumer clarified (ctx.provider.transform + registry removal, no per-inference refusal asserted); commit abbreviation corrected to bd15a6c2 in successor claims; coverage mechanically reconciled (20 PARTIAL, 2 EXAMINED); cm.sandbox described as source-defined selector on applicable macOS route, not a security guarantee.
NEW_OR_ATOMIZED_IDS_AND_LINEAGE=NONE added; 97 IDs conserved; CI admittance/unattended qualification and TWL relative settlement recorded as linked refinements.
CANONICAL_BEFORE_AFTER_COUNTS_AND_INTENT=UNQUALIFIED 1, PARTIAL_OVERLAP 80, CLINEMM_ONLY 8, OPENCODE_ONLY 8 (unchanged); intent KEEP 84, ADOPT 7, ADAPT 6, UNREVIEWED 0 (unchanged); coverage 22 rows (20 PARTIAL, 2 EXAMINED).
CHANGED_OPERATOR_CONCLUSIONS=see operator-decision-brief.md
STALE_OR_UNQUALIFIED_DIMENSIONS_AND_EXACT_REOPEN=cm.verification.baseline UNQUALIFIED (reopen on production caller for relative admission/settlement with observed effect); cm.qualification.cq PARTIAL_OVERLAP (reopen on hosted/unattended execution receipt).
VALIDATOR_TESTS_AND_REAL_CLI=41 pass / 0 fail / 74 expect() calls / 4 files (36 conserved + 5 new); validate.ts PASS capabilities 97 coverageRows 22 failureCount 0.
RENDER_DETERMINISM=render-matrix.ts run twice; 4 projection hashes identical (see render-hashes-run1/2.txt).
MANDATORY_HOST_GATES=repository-hygiene exit 0 (PASS, 22872 tracked paths, 0 ephemeral root fixtures); extension-typecheck exit 0.
EVIDENCE_ROOT_AND_MANIFEST=.factory/evidence/ACT-CLINEMM-CHP-04-A/ (SHA256SUMS)
WORKTREE_AND_PROTECTED_STASHES=clean tracked/staged at FINAL; protected stashes untouched.
PRODUCTION_DELTA=NONE
NO_PUSH_NO_RELEASE_NO_VSIX=true
NO_UPSTREAM_EXECUTION_NO_LIVE_PROBES=true
CHP03_SELECTIVE_EXPERIMENT_LEADS=see operator-decision-brief.md (5 design-level leads at exact refreshed pins)
CHP04B_MAINTENANCE_HANDOFF=see maintenance-handoff.md
NEXT_ACT_ADMISSION=CHP-03 selective executable comparative qualification at refreshed pins, or CHP-04-B periodic incremental maintenance.

D1 is bounded: safe current source comparison epoch; no runtime qualification, no security certification, no feature parity score.
