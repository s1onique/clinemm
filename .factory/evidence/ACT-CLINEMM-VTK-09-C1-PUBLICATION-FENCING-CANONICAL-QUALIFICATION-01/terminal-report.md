# ACT-CLINEMM-VTK-09-C1-PUBLICATION-FENCING-CANONICAL-QUALIFICATION-01 — terminal report

## Decision block

```
ACT_ID=ACT-CLINEMM-VTK-09-C1-PUBLICATION-FENCING-CANONICAL-QUALIFICATION-01
TERMINAL_DISPOSITION=D1 VTK09_C1_PUBLICATION_FENCING_V3_SOURCE_QUALIFIED (bounded to the declared store lifecycle domain and transition alphabet)
PARENT_DISPOSITION=D4 (conserved, unchanged)
ENTRY_HEAD=8fe4e406f6de8cb32ec3f588f30c88c04ff9d530
ENTRY_TREE=348d810fed2dc5bfd655c7c3b53278ffe19b7a3c
SUBJECT_HEAD=1a9ede12f5cea78d4aa9186caef0f262adf45462
SUBJECT_TREE=d9e277dd629dcfe533e1c5d5ccdfb599c2ff7184
PARENT_REPAIR_CUSTODY=parent repair (ba17b819b, evidence commit 8fe4e406f) unchanged; PublishedTaskStateStore.capture epoch fence remains hoisted out of identity scope (sha256 2942832e...)
PARENT_EVIDENCE_CUSTODY=PARENT_MANIFEST_ABSENT (no SHA-256 manifest in parent root); retrospective C1 custody inventory in w0/parent-custody.txt (18/18 files fs==git-blob, 0 DIFFER)
EPOCH_DOMAIN_COMPARABILITY=ESTABLISHED: single MessageIdMinter per extension process owned by SdkController (MessageTranslatorState.minter), single PublishedTaskStateStore per controller; same controller/process lifetime => epoch counter and store share one monotone domain (w1/epoch-authority-source.txt)
EPOCH_COUNTER_LIFETIME=SdkController/process lifetime; epochCounter private, incremented ONLY by bumpEpoch(); resetMessageTranslatorAndFence calls getMinter().bumpEpoch() then publishedTaskState.invalidate() (bump before await); no session-replacement/rehydration reset of the counter within the process
SAME_EPOCH_IDENTITY_SEMANTICS=admitted: different identity at same epoch is an owner change (Accept=true in non-empty store); same identity same epoch requires strictly greater stateVersion (exact duplicate rejected); modelled in L_F04/L_F05 and witness VTK09C1-F04
INVALIDATION_EMPTY_WINDOW=invalidate() clears the store; a late old-epoch candidate captured into the empty window IS stored but NOT projectable at the bumped live epoch (read fence requires epoch==currentEpoch) — F07+F09 composition (L_F07_*, witness F07/F11)
ACTUAL_PUBLICATION_BOUNDARY=store admission/write (PublishedTaskStateStore.capture) and read projection (projectControlSeamTaskState); webview transport commit / UI rendering NOT claimed (webview send occurs before capture; a rejected capture may still have published wire state — delimited, not claimed end-to-end)
INPUT_AND_PROVENANCE_BINDING=identity from non-enumerable carrier attached at snapshot construction (SdkController.ts); epoch/stateVersion from submitted ExtensionState; projection.seq carried as provenance payload (varied 1/2 in correspondence to detect replacement/corruption)
F01_F11_DISPOSITIONS=F01 PASS(lemma+correspondence+empty-init); F02 PASS(lemma+cross-identity); F03 PASS(lemma+retired-writer); F04 PASS(lemma+same-epoch identity/scope); F05 PASS(lemma+ordering); F06 PASS(lemma+successor); F07 PASS(lemma+invalidate/reseed empty window); F08 PASS(lemma+conservation); F09 PASS(lemma+read-fence mismatch/provenance); F10 PARTIAL(explicit numeric boundary witnesses; formal nat domain covers integer admission subdomain only — fractional/unsafe admitted by guards, documented, not counted as verified); F11 PASS(trace invariant+monotonic epoch over declared alphabet)
DECLARED_TRANSITION_ALPHABET={EvCapture(r), EvBump}; EvBump = bumpEpoch()+invalidate(); sole external premise r.epoch<=currentEpoch (WFEvent)
NUMERIC_DOMAIN_AND_EXCLUSIONS=Dafny nat model covers integer {3,4,5}/{99,100,101} domain; NaN/+Infinity/negative rejected by production finite/non-negative guards (witness F10); fractional and unsafe-integer values are ADMITTED by the guards (out-of-domain, documented, not verified); no guard change (no real RED)
BASELINE_ROWS=6561 executed / 2187 distinct (historical review) — confirmed: w0/baseline-duplication.txt
PARENT_CARTESIAN_EXPECTED_EXECUTED_UNIQUE_MATCHED=6561/6561/6561/6561 (corrected TASKS[cj]; independent expected key set)
POST_STATE_CORRESPONDENCE=YES (byte-identical model vs production across 15408 rows; post record + read-fence projection compared per row; w2/correspondence.diff empty)
ADDITIONAL_LIFECYCLE_CASES=EMPTY_INIT 81; INVALIDATE_SEED 6561; READ_FENCE 2187; TRACE 13; plus vitest witness F01-F11 (11 real-seam tests)
REPAIR_EQUIVALENCE_THEOREM=L_Repair_DiffersOnlyOnCrossIdentityStale (bidirectional) + L_Repair_PostStateDiffersOnCrossIdentityStale + L_Repair_AgreesOutsideClass
DAFNY_PROOF_COUNTS_AND_EXIT=31 verified, 0 errors (dafny verify exit 0); audit 0 findings
MODEL_MUTANTS_EXPECTED_KILLED=7/7 (M01,M02,M04,M05_READFENCE,M06_INVALIDATE,M07_CONSERVE,M08_ACCEPTALL)
PRODUCTION_MUTANTS_EXPECTED_KILLED=8/8 (P01..P08) via real source injection + exact read-back + exact restoration
CANONICAL_INTEGRITY_CONTROLS=negative control duplicated-index stream REJECTED; independent expected key population; exact subject/identity binding; fresh receipts; incumbent vtk-qualify gate tests 83 pass 0 fail
CANONICAL_QUALIFICATION=PASS via tools/formal-verification/qualify.sh --target vtk-09-publication-fencing (exit 0) on SUBJECT (w5/canonical-qualification-receipt.txt)
GATE_IMPLEMENTATION_DELTA=additive target registration only (kernels.ts VTK_09_PUBLICATION_FENCING_TARGET + vtk-qualify.ts vtk09Main/validate/execute); no incumbent VTK-08 behaviour changed (83 gate tests pass)
PRODUCTION_DELTA=0 (PublishedTaskStateStore / control-seam-authority unchanged; parent repair conserved)
ADDITIONAL_REPAIR_CAUSAL_DISPOSITION=NONE REQUESTED (no new production RED; only correspondence/qualification defects corrected)
REPOSITORY_HYGIENE=PASS exit 0 (19736 tracked paths, 0 ephemeral root fixtures)
EXTENSION_TYPECHECK=PASS exit 0 (protos+tsc+compat+webview); tracked worktree clean after
ASSURANCE_LEVEL=V3 (source-bound hand-authored frozen model + verified lemmas + executable correspondence + model/production mutation layers + canonical target)
UNQUALIFIED_PUBLICATION_PATHS=TurnStateTracker/setWithWriter, coordinator marker.epoch checks, SdkController expectedEpoch checks, webview transport/UI commit, V4 refinement, V5 composition
LIVE_QUALIFICATION=NOT_EXECUTED
V4_REFINEMENT=NOT_ESTABLISHED
V5_COMPOSITION=NOT_ESTABLISHED
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-VTK-09-C1-PUBLICATION-FENCING-CANONICAL-QUALIFICATION-01/
MANIFEST_VERIFICATION=PASS (SHA-256SUMS verified from evidence root)
PROTECTED_STASHES=none (git stash list empty)
WORKTREE_STATUS=clean tracked worktree at SUBJECT; evidence root committed separately
```

## Notes / limitations
- F10 numeric: the Dafny model quantifies over `nat`; runtime enforcement is demonstrated only for NaN/Infinity/negative rejection. Fractional (`9.5`) and unsafe-integer (`MAX_SAFE_INTEGER+2`) epochs are ACCEPTED by the production guards — documented as out-of-domain, not counted as verified. No guard change was made (no demonstrated RED).
- The correspondence compares the store admission decision, the resulting store record (provenance seq varied), and the read-fence projection. It does NOT model webview wire-transport commit ordering; `sendStateUpdate` precedes capture, so a rejected capture may still have published stale wire state — this is delimited and not claimed as end-to-end fencing.
- F11 trace composition is proved over the declared alphabet {Capture, Bump} with the sole external premise r.epoch<=currentEpoch; the executable TRACE subcampaign (13 bounded traces) witnesses the late-candidate/empty-window composition.
