# ACT-CLINEMM-VTK-09-C2-SUPERSEDED-IDENTITY-CONSERVATION-01 — terminal report

## Decision block

```
ACT_ID=ACT-CLINEMM-VTK-09-C2-SUPERSEDED-IDENTITY-CONSERVATION-01
TERMINAL_DISPOSITION=D1 VTK09_C2_SUPERSEDED_IDENTITY_CONSERVATION_SOURCE_QUALIFIED
PARENT_VTK09_DISPOSITION=D4 (conserved)
PREDECESSOR_C1_DISPOSITION=D1 bounded (conserved)
ENTRY_HEAD=d5094d4b378707685d6e09dd76a71b97ab476638
ENTRY_TREE=880f7bb668f7e50f1f77ffd91aceebc7136e8e86
SUBJECT_HEAD=215c68588af16db30caa59cec1fef3fef325de5e
SUBJECT_TREE=2a080ef2c080ccebaf68f07fd0a51b4efa9b804c
FINAL_HEAD=the evidence commit that contains this report (a commit cannot embed its own object id; identity reported at ACT closure)
FINAL_TREE=tree of that evidence commit
C1_EVIDENCE_CUSTODY=42/42 files SHA-256 verified from the C1 root (41/41 manifest OK; root untouched; w0/c1-evidence-custody.txt)
PARENT_REPAIR_CUSTODY=published-task-state.ts sha256 2942832e... unchanged (hoisted VTK-09 epoch fence conserved)
SELECTED_PRODUCTION_AUTHORITY=PublishedTaskStateStore.capture + projectControlSeamTaskState (read fence) composed with the live publication identity/epoch authority in SdkController (getStateToPostToWebview carrier, resetMessageTranslatorAndFence, raiseCancelFence, clearTask, dispose)
ACTUAL_OWNER_OCCURRENCE_SEMANTICS=owner = (sessions.getActiveSession().sessionId, this.task.taskId), sampled synchronously at snapshot construction (SdkController.ts:9177-9179) and carried non-enumerably to the post-handoff capture (9727-9732, 8963-8965, 9022). Owner occurrence is the live identity+epoch pair; it is never derived from the store. No explicit retirement/occurrence token exists in production; retirement is realized by the epoch advance at the ownership transition.
SAME_EPOCH_OWNER_CHANGE_REACHABILITY=NOT REACHABLE for an ownership transition: every identity-changing path executes resetMessageTranslatorAndFence (bumpEpoch + invalidate); non-bumping rebuild paths preserve the identity (config.sessionId=oldSessionId honored by local-runtime-host.startSession). The only same-epoch identity change is the transient hybrid window of follow-up resume before its synchronous bump (w1 [8]; VTK09C2-P05).
DELAYED_OLD_CANDIDATE_PROVENANCE=the real snapshot object built before the transition (identity/epoch from the non-enumerable carrier, stateVersion from the builder); delay source = the await sendStateUpdate between snapshot construction and capture
AUTHORITATIVE_RETIREMENT_BOUNDARY=resetMessageTranslatorAndFence (bumpEpoch:9069 + invalidate:9081) at every ownership change; raiseCancelFence (bump only, 3517); clearTask invalidate (6675) then bump via clearTaskForOperation (473); dispose invalidate (5013)
INDEPENDENT_INVALIDATION_CALLSITE_DISPOSITIONS=5013 dispose: terminal (controller disposed, no further publication); 6675 clearTask: independently clears, followed by the bump in the same flow; pre-bump window admits only live-identity projection (VTK09C2-P04); 9081: paired with the bump
INDEPENDENT_EPOCH_BUMP_CALLSITE_DISPOSITIONS=3517 raiseCancelFence: epoch advances without invalidation; identity unchanged; pre-bump record non-projectable, pre-bump candidate rejected once a successor record exists (VTK09C2-P03)
COUNTEREXAMPLE_MODEL_DISPOSITION=REPRODUCED AT THE DRY KERNEL ONLY (VTK09C2-P01 / L_C2_SameEpochCrossIdentityAdmitted); admissible by design (I6 owner-change rule); production-reachable only in the transient hybrid window where projection is already unsatisfiable and never fabricated (VTK09C2-P05)
PRODUCTION_REACHABILITY_DISPOSITION=EXCLUDED (Branch B) — source-backed premise P2 + P3 with witnesses P02..P06
CAUSAL_RED_AND_DISCRIMINATOR=no production RED (no prohibited resurrection reproduced). Discriminator = the epoch boundary: repaired relation rejects the superseded lower-epoch candidate and conserves the successor; defective (nested) relation accepts and displaces it (L_C2_DefectiveEpochFenceDisplacesSuccessor)
NECESSITY_ABLATION=model: L_C2_DefectiveEpochFenceDisplacesSuccessor; production: P01/P02/P09 killed (P09 removes bumpEpoch from the real resetMessageTranslatorAndFence and fails VTK09C2-P02/P04/P05/P06)
PRODUCTION_DELTA=0 (only model/harness/gate/test files changed; published-task-state.ts, control-seam-authority.ts, SdkController.ts unchanged)
POSITIVE_SUCCESSOR_AND_REACTIVATION_CONSERVATION=YES (L_S01_*, L_S04_*, witnesses P02, P06, lifecycle traces)
ACTUAL_READ_PROJECTION_CONSERVATION=YES — projection is sound against the LIVE owner+epoch (L_S03_*, L_S07_TraceProjectionSound; witnessed P03/P04/P05; lifecycle rows compare the live projection)
DECLARED_TRANSITION_ALPHABET={LECapture(r), LEOwnershipChange(owner), LEEpochAdvance, LEInvalidate} (compound ownership change atomic because bumpEpoch+invalidate is synchronous and adjacent in resetMessageTranslatorAndFence)
SOURCE_BACKED_EXTERNAL_PREMISES=P1 snapshot epoch <= live epoch (sampled synchronously at build); P2 ownership change advances epoch (all identity-change paths bump; non-bumping rebuilds preserve identity); P3 read fence compares against LIVE owner identity+epoch
S01_S07_DISPOSITIONS=S01 PASS (L_S01_*); S02 PASS DELIMITED (lower-epoch cannot displace an established record or change the live projection — L_S02_*; stronger unconditional claim explicitly delimited to projection safety); S03 PASS (L_S03_*); S04 PASS (L_S04_*); S05 PASS (L_S05_*); S06 PASS (L_S06_* + retained F02/F05); S07 PASS (InvL induction, epoch monotone, trace projection soundness over arbitrary finite traces)
DAFNY_PROOF_COUNTS_AND_EXIT=59 verified, 0 errors (dafny verify exit 0; w3/dafny-verify.log)
C1_CORRESPONDENCE_CONSERVATION=YES (6561/6561/6561 Cartesian, 81 EMPTY_INIT, 6561 INVALIDATE_SEED, 2187 READ_FENCE, 13 TRACE, POST_STATE_MATCHED=YES, C1 negative control REJECTED — byte-identical model vs production)
NEW_CORRESPONDENCE_EXPECTED_EXECUTED_UNIQUE_MATCHED=400/400/400/400 (#LIFECYCLE focused subcampaign; negative control truncated stream REJECTED)
MODEL_MUTANTS_EXPECTED_KILLED=9/9 (M01,M02,M04,M05_READFENCE,M06_INVALIDATE,M07_CONSERVE,M08_ACCEPTALL,M09_OWNERSHIP_NO_BUMP,M10_INVALIDATE_NOOP)
PRODUCTION_MUTANTS_EXPECTED_KILLED=9/9 (P01..P08 + P09_OWNERSHIP_EPOCH_ADVANCE_REMOVED)
PRODUCTION_DETAIL_INTEGRITY_CONTROLS=vtk09VerifyProductionDetail adapted from the incumbent VTK-08 discipline + semantic VARIANT roster validation (exact registered roster, no missing/duplicate/extra block, required fields, KILLED + EXIT!=0 + designated witness in FAILED_CASES, clean baseline+restored); validated on the real fresh detail. Note: the negative-control micro-tests for the new validator were exercised through the canonical run's real detail; explicit crafted-hash negative controls for the new semantic checks are NOT separately asserted in the incumbent gate suite (see Notes)
CANONICAL_QUALIFICATION=PASS via bash tools/formal-verification/qualify.sh --target vtk-09-publication-fencing (exit 0) on SUBJECT (w5/canonical-qualification-receipt.txt)
GATE_IMPLEMENTATION_DELTA=target-specific: kernels.ts registration extension (model sha, verified 59, C2 witness suite, M09/M10, P09, lifecycle markers, binding file), vtk-qualify.ts VTK09 receipt-key allowlist + VTK09C2 case prefix + vtk09VerifyProductionDetail; no incumbent VTK-08 behaviour changed (83/83 gate tests pass)
REPOSITORY_HYGIENE=PASS exit 0
EXTENSION_TYPECHECK=PASS exit 0
ASSURANCE_LEVEL_AND_BOUNDARY=V3 bounded: source-bound frozen model + verified lemmas + executable correspondence (C1 + C2) + model/production mutation layers + canonical target; projection safety of the publication read fence at the store/read/api publication boundary
UNQUALIFIED_PUBLICATION_PATHS=webview wire/transport commit and UI rendering; TurnStateTracker/setWithWriter; coordinator marker.epoch checks; SdkController expectedEpoch checks; workspace-only checkpoint restore without a new session id; V4 refinement; V5 composition; live GUI dogfood
LIVE_QUALIFICATION=NOT_EXECUTED
V4_REFINEMENT=NOT_ESTABLISHED
V5_COMPOSITION=NOT_ESTABLISHED
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-VTK-09-C2-SUPERSEDED-IDENTITY-CONSERVATION-01/
MANIFEST_VERIFICATION=PASS (SHA-256SUMS verified from the evidence root before semantic completion)
PROTECTED_STASHES=none (git stash list empty)
WORKTREE_STATUS=clean tracked worktree at FINAL; evidence committed separately
NEXT_ACTION=none for mandatory items; bounded VTK-09 coding track may close. Optional (non-blocking, P2): add crafted-hash negative-control unit tests for the new semantic production-detail checks.
```

## Notes / limitations
- Delimited contract: PROJECTION SAFETY, not storage prohibition. The store still admits a
  different identity at an equal epoch (I6); production excludes the harmful same-epoch
  ownership transition because every identity change advances the epoch and the read fence
  compares against the LIVE owner+epoch. A superseded candidate can only make the projection
  absent in transient pre-bump windows; it can never fabricate a current projection and can
  never displace an established successor record.
- The transient hybrid-identity window in follow-up resume (new sessionId installed before
  task.taskId re-bind and resetMessageTranslator) is a real production ordering; it is
  recorded as an unqualified observation (projection remains safe) and no production change
  was made.
- The canonical production-detail semantic integrity check was validated against the real
  fresh detail artefact of the qualification run; dedicated negative-control unit tests for
  each new semantic rejection predicate were not added to the incumbent gate suite (P2).
