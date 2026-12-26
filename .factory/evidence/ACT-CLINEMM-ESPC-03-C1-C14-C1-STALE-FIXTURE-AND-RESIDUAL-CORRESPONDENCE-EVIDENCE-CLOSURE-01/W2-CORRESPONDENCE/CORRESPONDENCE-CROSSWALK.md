# ESPC-03 / C1 — C14 correspondence evidence crosswalk (C1/C14 residual closure)

ACT: ACT-CLINEMM-ESPC-03-C1-C14-C1-STALE-FIXTURE-AND-RESIDUAL-CORRESPONDENCE-EVIDENCE-CLOSURE-01

This is the previously missing **per-branch** crosswalk. It adds no
qualification: the canonical accepted campaign is C14's `invocation-2f8630b0ae9c`.
Rows marked `ESTABLISHED_BY_ACCEPTED_ARTIFACT` bind to that accepted invocation.
Rows marked `SUPPLEMENTARY_FOCUSED_EXECUTED` were NOT part of the accepted
campaign; they were executed fresh in C1 W2 on the current subject, are labelled
as ACT-level supplementary evidence, and never extend the accepted canonical scope.

## Accepted subject bound for every row

Field | Value
--- | ---
Subject | espc02.epistemic-progress-authority
Accepted ID | ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-32773f95ab24
QUALIFYING_HEAD / TREE | 2f8630b0ae9c13f5810eaee50cbb971b7cf591a6 / 4a483559c7cea61b40c5fdda7439e236b21324a4
Receipt SHA256 | d3c43d42d5d1f71ee46a9b253a8c46fc3d9b6247b854ac6338733f4379511443
Input fingerprint | b191bad5dc42d131517f63548bdd93f491f0baa82e16561ff5b5c9909d5e1582
Evidence seal | C14 root SHA256SUMS, 87/87 (unchanged by C1)

Path shorthand **C14/** = `.factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01/invocation-2f8630b0ae9c/phases/`

## Accepted-artifact inventory (measured SHA256, unchanged)

Artifact (under C14/) | SHA256 | Measured population
--- | --- | ---
PARENT_CORRESPONDENCE/parent-correspondence.json | 87d7dafab1cafe0a6c1520a60cbff985b1f941d4ea207e3e73e0719d0edf0d2e | 17 rows Q01–Q13, QF01–QF03, QC01; all MATCH; ok=true
F02_CORRESPONDENCE/f02-correspondence.json | b890b38d63d75764f66f5c3e2accbf3abd893425923813e768e295ae3023bfe6 | 5 rows H1–H5; allMatch=true; mismatches=[]
F08_CORRESPONDENCE/t-correspondence.json | 7b5e93d8b1257432a36a72dda608f83840bb6897f2c21118ee585e27418000b1 | T1–T4 MATCH; allMatch=true
F08_CORRESPONDENCE/esr01-report.json | f687948583cbdda7f1201bfdba3217bc6e0f340a15c82a42730f2af1570efaf9 | 12/12 passed; suite agent-runtime.execution-stagnation-progress-authority.esr01.test.ts
F08_CORRESPONDENCE/host-report.json | 7c6e87cf008ba24c1758591596526f773c3b9189c9bd9b352d1980233df1e288 | 11/11 passed; suite session-runtime-orchestrator.stop-resume-state-lifetime.esr01.test.ts
SHARED_WITNESSES/shared-witnesses-report.json | b502349d67171a6e37674716757dba34c89d5cfdbe083f69822f007167ddf4db | 16/16; suites sep01c01-history-bound (10) + sep01c01-novelty-bound (6)
SHARED_WITNESSES/r23-vscode-report.json | 654b38868ef91582218cf30c0d13c04f0ee34ab36c86e18e79c3e3cf4310dd5b | 77/77; suites vscode-run-commands-telemetry (22) + vscode-run-commands-tool (55); 12 R23-tagged names
PARENT_ADVERSE/parent-mutants.json | 43056f5ee1c8157615b71ba22f7efc9745673ec221c1dc93b4c607d51ca83474 | 11/11 failedAsIntended
CHILD_ADVERSE/child-mutants.json | 59cfd981e64920be3217a605c9c9ef58a14be9bc5cbb372adf786d2084135671 | 3/3 failedAsIntended
PARENT_MODEL.log / .audit.log | e238384a145f162fefb0b02b00125a06938fc39627838b8b39f3111ec46c9edb / c40b7394c6b9c33baae94cdd718de528c1db1ce60d663d1601a016c2aa00d9ed | 113 obligations, 0 errors/timeouts/findings
F02_MODEL.log / .audit.log | ee5c9cb104dc14afa38ff2c87904c1d555c2ece6c2b8f8664b4c98ccbbec9c0a / c40b7394c6b9c33baae94cdd718de528c1db1ce60d663d1601a016c2aa00d9ed | 58 obligations, 0 errors/timeouts/findings
F08_MODEL.log / .audit.log | c0bd09b6097668997653a11b018453d233084d0ffafb89abc72c737aa3a0255d / c40b7394c6b9c33baae94cdd718de528c1db1ce60d663d1601a016c2aa00d9ed | 47 obligations, 0 errors/timeouts/findings

Frozen models (verified, not re-executed): parent bbaaa8713f2d771ce6edc24eeedcc121c12f59eadd65e0fb9dc2824c17075c65 (113);
F02 27bfada113604651a2a6ef76d4d5b0f5335c10bb090b4986ab8e151b793756ee (58);
F08 407951448e41c085078b3a3d22834be5bb7002ba349b3b61a8b5053bd68a7c79 (47).

## P01–P07 — required actual correspondence

P01 — R23 eligible/authenticated/scope-bound complete positive terminal vs partial/untrusted/nonterminal.
- Seam: apps/vscode/src/sdk/vscode-run-commands-tool.test.ts + vscode-run-commands-telemetry.test.ts (R23a–e).
- Expected vs actual: a trusted identity ONLY for a COMPLETE eligible positive terminal output; NO trusted fact otherwise. Actual: R23a admits ONE stable identity across two job occurrences and still distinguishes CHANGED complete output; R23b (host line cap dropped), R23c (character cap elided), R23d (TRUNCATED `outputTruncated true`), R23e (cancelled/non-zero, closed mid-command, non-inspection/execution) emit NO identity; "reaches the trusted consumer fold with the admitted identity and the exact job reference". 12 R23 names passed of 77.
- Class: C14 canonical accepted. Artifact: C14/SHARED_WITNESSES/r23-vscode-report.json 654b3886… — pointer: the 12 `ESPC-03-C1-C8 / R23*` assertionResults.
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (MATCH).

P02 — mixed known+new succeeds, empty/all-known/duplicates/permutation and admitted identities.
- Seam: f02 H4 + parent Q05/Q06/Q11.
- Expected vs actual: mixed known+new must succeed; duplicates/empty/permutation handled. Actual: H4 match=true (mixed known/new, duplicate/empty, permutation-sensitive, ">32 incoming with known identity lost by premature tail truncation"); Q05 malformed 0, uppercase 0, failed 0, failedWithIdentity "streak=1,novelty=0", idleWithIdentity "streak=1,novelty=0"; Q06 mixed 1, permuted 1, noveltyA 1; Q11 permutationNovelty "1/1", retainedSeen 32, unique 32.
- Class: C14 canonical accepted. Artifacts: C14/F02_CORRESPONDENCE/f02-correspondence.json b890b38d… row H4; C14/PARENT_CORRESPONDENCE/parent-correspondence.json 87d7dafa… rows Q05,Q06,Q11.
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (MATCH).

P03 — debt break at exhausted entitlement, actual injection reset/charge and genuine progress precedence.
- Seam: parent Q09/Q10/Q12/QF02/QC01.
- Expected vs actual: debt breaks only at exhausted entitlement; injection reset/charge and genuine progress precedence. Actual: Q09 afterNovel 0, modelAfterNovelStreak 0, modelAfterNovelNovel 1, runChargesConserved "0->0", afterEdit 1; Q10 charges [5,10], terminal iteration 15 reason `execution_stagnation_recovery_exhausted`; Q12 terminal NONE, streak 0, runCharges 0; QF02 production overBoundAfter 0, noveltyAdvances 7, episodeCharges 2, runCharges 2, streak 0; QC01 migratedPost streak 0, episodeCharges 1, runCharges 5, noveltyAdvances 150.
- Class: C14 canonical accepted. Artifact: C14/PARENT_CORRESPONDENCE/parent-correspondence.json 87d7dafa… rows Q09,Q10,Q12,QF02,QC01.
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (MATCH).

P04 — full incoming before bounded stable distinct dual retention/eviction.
- Seam: f02 H2/H3/H4 + Q11 + shared history-bound.
- Expected vs actual: FULL incoming compared before trim, bounded stable distinct dual retention. Actual: H2 match=true (fill exactly 32 distinct, add 33rd, exact identity/order of BOTH retained buffers, eviction and retained duplicate); H3 match=true (re-observe evicted and retained, discriminate the second comparison buffer); H4 match=true; Q11 retainedSeen 32, unique 32; shared-witnesses actual: BOTH retained collections saturate under a single oversized BATCH, "the batch's COMPLETE evidence is preserved during the CURRENT decision", "eviction CANNOT replenish the novelty grace", "the history does NOT accumulate duplicates".
- Class: C14 canonical accepted. Artifacts: f02-correspondence.json rows H2,H3,H4; parent-correspondence.json row Q11; C14/SHARED_WITNESSES/shared-witnesses-report.json b502349d… (history-bound names).
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (MATCH).

P05 — real R1→R2 admission/delivery/actionability vs prospective, independent cause cannot authorise R2, migrated/legacy envelopes.
- Seam: QF01 + QC01 + esr01 Q02; supplementary R21 focused run.
- Expected vs actual: prospective R2 is not actionable; independent cause does not authorise R2; legacy vs migrated envelopes diverge. Actual: QF01 production notActionable=terminate (`execution_stagnation_reconnaissance_continuation_exhausted`), actionable=continue, omitted=terminate; QC01 legacyAdmission `allowance_exhausted` vs migratedAdmission `inject`, retiredLegacy false, retiredMigrated true; esr01 Q02 "qualified finite task-global composition ADMITS the recovery at run 4 (run 4→5)" and "legacy composition (unretired run-wide authority) REFUSES at run 4 and never charges 4→5".
- Class: C14 canonical accepted + C1 supplementary (R21). Artifacts: parent-correspondence.json rows QF01,QC01; C14/F08_CORRESPONDENCE/esr01-report.json f6879485…; FOCUSED-RUN-LOG.md.
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT + SUPPLEMENTARY_FOCUSED_EXECUTED (R21).

P06 — refined effective mode-indexed proof: legacy vs migrated divergent admission, actionability split, charged rank descent, alternating/reset/cap and finite intervention premises. NOTE: executable finite cases do NOT themselves prove liveness.
- Seam: QC01 + QF01 + parent model + MG01/MG02/MG03.
- Expected vs actual: effective mode-indexed authority, not legacy min-authority. Actual: QC01 modelOracle legacyInjectable false, migratedInjectable true, legacyEffectiveAuthority "0->0", migratedEffectiveAuthority "2->1", legacyMinAuthorityBefore 0; QF01 actionability split; parent model 113 obligations verified 0 errors/timeouts/findings; MF01/MG01/MG02/MG03 rejected with intended named diagnostics.
- Class: C14 canonical accepted. Artifacts: parent-correspondence.json rows QF01,QC01; C14/PARENT_MODEL/PARENT_MODEL.log e238384a…; C14/PARENT_ADVERSE/parent-mutants.json 43056f5e….
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (MATCH; liveness NOT claimed).

P07 — applied exact cause, occurrence, terminal absorption/no next dispatch outside actual authorization, concrete receiver truth.
- Seam: t T2/T3/T4 + host + esr01 Q05/Q06/Q08.
- Expected vs actual: one terminal application, no dispatch afterwards, exact cause published, operator Resume separates. Actual: T2 named tests passed ("conserves one charge and one delivery per attempt and one terminal application"; "stops at the bounded terminal decision and dispatches nothing afterwards"); T3 ("publishes the canonical stop reason and authority on the observed channels"); T4 operator Resume separates and does not resurrect old authority; esr01 Q05/Q06/Q08 passed; host 11/11 stop/Resume state-lifetime.
- Class: C14 canonical accepted. Artifacts: C14/F08_CORRESPONDENCE/t-correspondence.json 7b5e93d8… rows T2,T3,T4; esr01-report.json f6879485…; host-report.json 7c6e87cf….
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (MATCH).


## M1–M7 — required current rejection (M-rows are CATEGORIES, not literal mutant ids)

Named 14 semantic mutant rejections preserved (never inferred from exit alone; `allFailedAsIntended=true`):
C14/PARENT_ADVERSE/parent-mutants.json 43056f5e… (11): M1-admit-unsupported-evidence, M2-duplicate-buys-credit, M3-unlimited-grace, M4-terminal-below-threshold-or-with-authority, M5-erase-admitted-evidence, M6-empty-history-guard-restored, MF01-independent-cause-removed, MF02-inject-preserves-overbound, MG01-migrated-authority-as-legacy-minauthority, MG02-migrated-admission-excludes-actual-charge, MG03-exhausted-advance-resets-overbound.
C14/CHILD_ADVERSE/child-mutants.json 59cfd981… (3): F02-M1-omit-eviction, F08-M-T1-bypass-continuation-guards, F08-M-T2-dispatch-after-applied-terminal.

M1 — admit unsupported/untrusted/nonpositive/incomplete/nonterminal fact; R23 controlled partial-output negative.
- Actual: parent `M1-admit-unsupported-evidence` rejected as intended; R23b/c/d/e emit NO trusted fact for partial/truncated/cancelled/non-zero/non-inspection output (12 R23 names passed of 77).
- Class: C14 canonical accepted. Artifacts: parent-mutants.json 43056f5e…; r23-vscode-report.json 654b3886….
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (REJECTED_AS_INTENDED).

M2 — restore all-unseen or admit repeat-only; duplicate buys credit.
- Actual: parent `M2-duplicate-buys-credit` rejected; QF03 supersededAllUnseenIsNovel false with production novelty "1->2", streak 0.
- Class: C14 canonical accepted. Artifacts: parent-mutants.json; parent-correspondence.json row QF03.
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (REJECTED_AS_INTENDED).

M3 — preserve/increment debt on advance, replenish entitlement/charge, wrongly preserve injection over-bound (MF02).
- Actual: parent `M3-unlimited-grace` and `MF02-inject-preserves-overbound` rejected; QF02 production overBoundAfter 0 vs supersededPreservedOverBound 3.
- Class: C14 canonical accepted. Artifacts: parent-mutants.json; parent-correspondence.json row QF02.
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (REJECTED_AS_INTENDED).

M4 — compare trimmed rather than full incoming; break bounded distinct tail/eviction.
- Actual: child `F02-M1-omit-eviction` rejected; f02 H2/H3/H4 match=true (retained buffers, eviction, ">32 incoming with known identity lost by premature tail truncation").
- Class: C14 canonical accepted. Artifacts: child-mutants.json 59cfd981…; f02-correspondence.json rows H2,H3,H4.
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (REJECTED_AS_INTENDED).

M5 — prospective R2 treated actionable; independent cause authorises R2 or preempts actual pending/active opportunity.
- Actual: supplementary focused R21a run passed "stops with the distinct reconnaissance reason at streak 0 with a spent run ceiling and an eligible but unadmitted R2", and the R1→R2 positive control "a genuinely exhausted R1 with an eligible parent/context and selection budget DOES emit a real R2 activation event"; parent model 113 obligations verified (no independent-cause authorisation of R2).
- Class: C1 SUPPLEMENTARY_FOCUSED_EXECUTED (not in accepted campaign) + accepted model obligations. Artifact: FOCUSED-RUN-LOG.md; C14/PARENT_MODEL/PARENT_MODEL.log e238384a….
- Status: SUPPLEMENTARY_FOCUSED_EXECUTED (GREEN) + ESTABLISHED model obligations.

M6 — bypass below-threshold independent termination (MF01) and invalidate refined combined mixed local finite-bound theorem incl. migrated charged authority and incorrect over-bound reset; MG03 targets P06_PotentialDecreases (exhausted advance resetting the counter).
- Actual: parent `MF01-independent-cause-removed`, `M4-terminal-below-threshold-or-with-authority`, `MG01`, `MG02`, `MG03-exhausted-advance-resets-overbound` all rejected with intended diagnostics (MG03 mapped to P06_PotentialDecreases, not mislabelled). No rerun.
- Class: C14 canonical accepted. Artifact: parent-mutants.json 43056f5e….
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (REJECTED_AS_INTENDED).

M7 — collapse applied independent cause to ordinary/unknown; break exact occurrence/application or absorption/no-dispatch. Typed receiver adverse controls outside the model.
- Actual: child `F08-M-T1-bypass-continuation-guards` and `F08-M-T2-dispatch-after-applied-terminal` rejected; T2/T3 absorption/no-dispatch named tests passed; supplementary focused R22 run passed "RUNTIME_STOP_REASON_CLASSES admits the reconnaissance token (no UNKNOWN degradation)" and "controls: the incumbent causes are conserved and an out-of-vocabulary value is DROPPED" (7 tests passed) with not-applied / operator / unknown controls.
- Class: C14 canonical accepted + C1 supplementary (R22). Artifacts: child-mutants.json 59cfd981…; t-correspondence.json rows T2,T3; FOCUSED-RUN-LOG.md.
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT + SUPPLEMENTARY_FOCUSED_EXECUTED (R22).


## R21a/b, R22a/b, R23a–e, R24/Q07, R04 — required actual discriminators

R21a/R21b — preserve the real runtime.subscribe status-notice observer; actual R1→R2 selection_started positive; independent cap grants no activation/no extra dispatch; active/pending vs prospective; disabled/denied/legacy+migrated controls.
- Seam: sdk/packages/agents/src/agent-runtime.execution-stagnation-actionability.espc03c1c2.test.ts (2 tests).
- Actual (focused, fresh): PASS 2/2 — "stops with the distinct reconnaissance reason at streak 0 with a spent run ceiling and an eligible but unadmitted R2" (prospective R2 NOT treated as actionable) and "a genuinely exhausted R1 with an eligible parent/context and selection budget DOES emit a real R2 activation event" (positive control sees a REAL activation).
- Class: C1 SUPPLEMENTARY_FOCUSED_EXECUTED (not in accepted campaign). Artifact: FOCUSED-RUN-LOG.md §1.
- Status: SUPPLEMENTARY_FOCUSED_EXECUTED (GREEN). Not claimed as canonical C14 phase.

R22a/R22b — actual applied stop exact run/occurrence through turn-abort-origin / terminal-occurrence-attribution, typed history/incident projector, settlement and operator pause; distinct reason/evaluation/counters; ordinary/undelivered/operator/unknown/not-applied/wrong-occurrence controls; not classifier-only.
- Seam: apps/vscode/src/sdk/__tests__/execution-stagnation-reconnaissance-cause-conservation.espc03c1c2.test.ts (7 tests).
- Actual (focused, fresh): PASS 7/7 — projectMbtPayload retains stopReason+stagnationStopReason (never drops to {}), projectStagnationDecisionHistory retains stopReason+evaluationReason, RUNTIME_STOP_REASON_CLASSES admits the reconnaissance token (no UNKNOWN degradation), controls: incumbent causes conserved and out-of-vocabulary value DROPPED, classifier keeps taxonomy unchanged, distinct truthful label/detail (NOT "consecutive unproductive rounds"), old stagnation presentation + not-applied/operator/unknown controls conserved.
- Class: C1 SUPPLEMENTARY_FOCUSED_EXECUTED. Artifact: FOCUSED-RUN-LOG.md §2.
- Status: SUPPLEMENTARY_FOCUSED_EXECUTED (GREEN).

R23a–e — frozen real R23a–e complete/partial host cases, actual core observation consumer and delivery/job references. No new repair/repeat/ablation.
- Seam: apps/vscode/src/sdk/vscode-run-commands-tool.test.ts + vscode-run-commands-telemetry.test.ts.
- Actual (C14 accepted): 12 R23-tagged names passed of 77 ("R23a admits ONE stable trusted identity for COMPLETE positive output across two job occurrences"; "still distinguishes genuinely CHANGED complete positive output"; R23b/c/d/e negatives; "reaches the trusted consumer fold with the admitted identity and the exact job reference").
- Artifact: C14/SHARED_WITNESSES/r23-vscode-report.json 654b3886…; linked C14/SHARED_WITNESSES/r23-artifact-freshness.json + r23-generated-dependency-provenance.json.
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (MATCH). No rerun.

R24/Q07 — actual 150 entitled + 5 over-bound, zero streak/charges, distinct stop/no dispatch; before/at/after, alternating accumulation, injection reset and repeat/untrusted controls. Reuse ESR-01 where exact.
- Seam: esr01-report.json (agent-runtime...esr01.test.ts, 12/12) + parent Q08/QF02/QC01.
- Actual: ESR-01 Q07 "repeated identical trusted observations are charged to the streak like inspection"; "a NOVEL trusted observation identity is a BOUNDED grace, never accepted progress"; "the SAME envelope from an UNTRUSTED producer name grants no observation identity"; Q08 parent atBound "streak=0,novelty=150", remaining 0, afterBound "streak=0,novelty=150,overBound=1"; QC01 migratedPost runCharges 5, noveltyAdvances 150, streak 0, overBound 0; Q05/Q06 one charge/delivery/terminal application and "dispatches nothing afterwards".
- Artifact: C14/F08_CORRESPONDENCE/esr01-report.json f6879485…; C14/PARENT_CORRESPONDENCE/parent-correspondence.json 87d7dafa… rows Q08,QF02,QC01.
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (MATCH).

R04 — deterministic incident-shaped actual runtime mixed native/shell inspections, policy refusal then permitted adaptation, no-match/error and final useful discovery; no inappropriate recovery/park with available grace; NOT matched live replay.
- Seam: sdk/packages/core/src/extensions/tools/execution-stagnation-incident-shaped.sep01.test.ts (5 tests).
- Actual (focused, fresh): PASS 5/5 — PROBE 1 incident shape read as INSPECTIONS (status=completed terminations=[] modelRequests=32 rounds=31); PROBE 2 read as EXECUTIONS; PROBE 3 GENUINE stagnation control (same shape, identical content → status=aborted terminations=["execution_stagnation_recovery_exhausted"] modelRequests=17); PROBE 4 ANTI-GAMING novel ARGUMENTS alone cannot buy continuation (aborted, recovery_exhausted, modelRequests=16); PROBE 5 UNTRUSTED producer cannot assert progress (aborted, recovery_exhausted, modelRequests=15). EVIDENCE CLASS: deterministic incident-shaped, NOT live replay.
- Class: C1 SUPPLEMENTARY_FOCUSED_EXECUTED. Artifact: FOCUSED-RUN-LOG.md §3.
- Status: SUPPLEMENTARY_FOCUSED_EXECUTED (GREEN; not LIVE).


## G01–G08 — required actual discriminators

G01/G02 — mixed novelty interrupts actual debt; empty/all-known/first/mixed/duplicates/permutation/malformed/untrusted, full incoming-before-trim, retained A/B and eviction recurrence.
- Seam: f02 H1–H5 + parent Q02–Q06/Q11 + shared history-bound.
- Actual: H1 match=true (empty history, first valid observation and identical repeat; first-observation guard passes and consumes normal finite grace); H2/H3/H4 match=true; H5 match=true (productive reset and recovery-charge transition with nontrivial histories, exact buffer, debt and authority conservation); Q02 identities 1, streakBefore 0, streakAfter 0, noveltyAdvances 1, remainingEntitlement 149, terminal continue (novelty interrupts debt); Q03/Q04 streak "0->1", novelty "1->1"; Q05 malformed 0/uppercase 0/failed 0; Q06 mixed 1, permuted 1; Q11 permutationNovelty "1/1", retainedSeen 32, unique 32; shared-witnesses: "the history does NOT accumulate duplicates", "repeat detection is PRESERVED", "a PRODUCTIVE round resets the STREAK and the comparison reference".
- Artifacts: C14/F02_CORRESPONDENCE/f02-correspondence.json b890b38d… rows H1–H5; C14/PARENT_CORRESPONDENCE/parent-correspondence.json 87d7dafa… rows Q02–Q06,Q11; C14/SHARED_WITNESSES/shared-witnesses-report.json b502349d….
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (MATCH).

G03/G04 — recognised authorised complete shell raw/delivered identity/change polarity/scope/occurrence; negative/error/denial/spawn/cancel/running/detached/unobserved/partial do NOT confer a positive fact; true successful sibling edit/execution, actual waiting, trace-OFF neutrality; use C8 controls and complete only genuinely uncovered cases.
- Seam: sdk/packages/core/src/extensions/tools/execution-stagnation.espc03-shell-producer.test.ts (8 tests) + C8/R23 controls (accepted).
- Actual (focused, fresh): PASS 8/8 — "emits a canonical observation identity carrying the delivered output digest", "keeps the SAME delivered observation identical across repeated execution", "changes the identity only when the delivered observation changes", "does NOT include the command spelling or arguments in the identity", "emits NO fact for a FAILED inspection (nonzero exit / no match)", "emits NO fact for a recognised EXECUTION command", "emits NO fact for a structured argv command", "emits NO fact for an UNKNOWN command the classifier cannot justify".
- The partial/truncated/cancelled/non-zero terminal-completeness part of G04 is additionally ESTABLISHED by accepted C14 r23-vscode-report.json 654b3886… (R23b/c/d/e). The shell-producer part was NOT in the accepted campaign.
- Class: SUPPLEMENTARY_FOCUSED_EXECUTED + accepted C8 controls. Artifact: FOCUSED-RUN-LOG.md §4; C14/SHARED_WITNESSES/r23-vscode-report.json.
- Status: SUPPLEMENTARY_FOCUSED_EXECUTED (GREEN) + ESTABLISHED_BY_ACCEPTED_ARTIFACT (C8 controls).


G05/G06 — repeat/unknown/error/no-tool reaches incumbent R1, actual charge/opportunity/delivery and genuine R1→R2; pending/active protected; mixed no-qualified-progress/alternating, bounded recurrence, actual legacy/migrated/disabled envelope, independent bound and actual resource authority.
- Seam: esr01-report + host-report + parent QF01/QF02/QC01 + shared novelty-bound.
- Actual: esr01 Q01 "reproduces the recorded decision sequence: charge at 5 and 10, terminal at 15" (incident tail on the real production seam, SYNTHETIC_REAL); Q02 qualified finite task-global composition ADMITS recovery at run 4 and legacy REFUSES; Q05 conserves one charge and one delivery per attempt and one terminal application; Q06 stops at the bounded terminal decision and dispatches nothing afterwards; Q03 boundary deterministic precedence (legacy both_exhausted vs migrated episode_allowance_exhausted); host C04 "an exhausted task-global inference entitlement stays exhausted across Resume and is NOT replenished", C05 internal continuation conservation; shared novelty-bound "the novelty allowance is FINITE and is NOT automatically renewed by the novelty event that consumes it", "a continually NOVEL but IRRELEVANT sequence ACTUALLY TERMINATES at the bounded terminal stop"; QC01 legacy/migrated divergence.
- Artifacts: C14/F08_CORRESPONDENCE/esr01-report.json f6879485…; C14/F08_CORRESPONDENCE/host-report.json 7c6e87cf…; C14/PARENT_CORRESPONDENCE/parent-correspondence.json rows QF01,QF02,QC01; C14/SHARED_WITNESSES/shared-witnesses-report.json.
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (MATCH).

G07/G08 — actual terminal arbitration/application/export/settlement exact identity, no next dispatch outside authorised continuation, operator stop/resume; cause truth in typed decision/history/incident/UI, factual counters and no raw observation content.
- Seam: t T2/T3/T4 + host + esr01 Q05/Q06/Q08 + supplementary R22 focused run.
- Actual: T4 named tests passed including "R1: an interrupted epoch's repetition episode does not decide the resumed epoch" and "C04 (TASK-GLOBAL AUTHORITY): an exhausted task-global inference entitlement stays exhausted across Resume and is NOT replenished"; T2/T3 terminal absorption/no-dispatch named tests passed; esr01 Q08 "publishes the canonical stop reason and authority on the observed channels"; host W3.2/W4.1/W1.1/C02b/C01b/C03b/R1/C04/C05 passed 11/11; supplementary focused R22 run passed typed decision/history retention and truthful operator presentation (distinct label/detail, taxonomy unchanged, not-applied/operator/unknown controls).
- Artifacts: C14/F08_CORRESPONDENCE/t-correspondence.json 7b5e93d8… rows T2,T3,T4; esr01-report.json f6879485…; host-report.json 7c6e87cf…; FOCUSED-RUN-LOG.md §2.
- Status: ESTABLISHED_BY_ACCEPTED_ARTIFACT (MATCH) + SUPPLEMENTARY_FOCUSED_EXECUTED (R22 operator/cause-truth controls).

## Residual / honesty statement

- No row is UNESTABLISHED. Every P/M/R/G clause has a recorded discriminating expected-vs-observed row above.
- SUPPLEMENTARY rows (R21a/b, R22a/b, R04, G03/G04 shell-producer part, M5, M7 typed-receiver controls) were executed fresh in C1 on the current committed subject. They are explicitly NOT registered C14 phases and were NOT retroactively incorporated into the accepted canonical campaign. The accepted receipt and its scope are unchanged.
- The accepted C14 canonical artifacts and the 14 named mutant receipts were NOT re-executed; their SHA256s are recorded above and are unchanged.
- P06 explicitly does not claim runtime liveness from executable finite cases.
- R04 is deterministic incident-shaped (sep01), NOT a live replay. LIVE_CAUSAL_ATTRIBUTION remains CAPTURE_INSUFFICIENT.
- Row counts: P 7 (all established, 1 with supplementary R21), M 7 (M1-M4/M6 established; M5 supplementary+model; M7 established+supplementary R22), R 5 groups (R23a-e + R24/Q07 established; R21a/b + R22a/b + R04 supplementary), G 4 groups (G01/G02 + G05/G06 + G07/G08 established; G03/G04 supplementary + accepted C8 controls).

