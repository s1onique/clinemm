# ACT-CLINEMM-VTK-AA-01-C1 — Terminal Report

## Mandatory terminal decision block

- ACT_ID: ACT-CLINEMM-VTK-AA-01-C1
- ENTRY_HEAD/TREE: 0b39a18f9ed7e209038ace19a07307d7937ff91d / e7d753d2e (admitted; tracked tree clean; protected stashes conserved by object id cb839fdfc7e47df720c924c98b9ec6a744b0226d and 7e501263a5a52a1793458e4d273ab29f9622461d)
- ACCEPTED_REPAIR_ANCESTRY: repair subject 580a3a358f635cdc57b3271344afd6af95946025 (tree 38b54bda24c4061fbb69df13c7714f11949a622f) conserved; entry 6bee5b8ae5b0b0d9acf32379e823ba2690727ebb
- PREDECESSOR_RECEIPTS_VERIFIED: YES (4 predecessor SHA-256SUMS entries verified against committed blobs; evidence-only commit 0b39a18f9)
- QUALIFICATION_SUBJECT_HEAD/TREE: 20e9fec2e3110d336ab33af640f3d2a86be42529 / 0f81a64645a3e452932cc2b958ec2426baf75590
- FINAL_HEAD/TREE: 20e9fec2e3110d336ab33af640f3d2a86be42529 / 0f81a64645a3e452932cc2b958ec2426baf75590 (evidence-only commit follows)
- TERMINAL_DISPOSITION: **D6 AUTO_APPROVAL_QUALIFICATION_INCOMPLETE**
- HISTORICAL_INCIDENT_ATTRIBUTION: CAPTURE_INSUFFICIENT (unchanged; no causal identity admitted)
- REPAIR_CONSERVATION: conserved. sdk-tool-policies.ts sha256 60f5a3656545ac4d47bc5bdb39b723cb4ab8e7e247a31d1b12617a568b284656
- W0_REVIEW_CORRECTIONS:
  - production composition: PARTIAL — full SdkController cannot be instantiated in a unit test; correspondence uses the real exported `buildSdkControllerEvaluateCommandToolApproval` factory + real SdkInteractionCoordinator + real SessionAutoApprovalStore + real policy helpers (`resolveHostAuthorization` closure mirrors SdkController.ts). Classified REAL_PRODUCTION_SEAM, not LIVE.
  - workspace-context extraction side effects: FIXED — `hostWorkspaceContext` (and `buildTempAuthorityEvidence`) moved inside the `isCommandTool(toolName)` branch; non-command/cancel paths no longer construct it. Command-tool behavior byte-identical.
  - baseline: stale assertions in `sdk-interaction-coordinator.session-autonomy.test.ts` corrected to `host_mode_safe_only_rule` (option-B allow rules give `echo hi` step-2 precedence; outcome ALLOW conserved). Remaining failure is the pre-existing edit-only VTK-04 timeout at line 137, scoped baseline not AA-owned.
- BASELINE_DISPOSITION: session-autonomy 22 passed / 1 pre-existing edit-only timeout (Edit disabled + override all); AA-owned suites 3 files / 51 passed.
- AUTHORITY_CONTEXT_CONSERVATION_STATUS: PROVEN IN MODEL (AA01_CompositionConserves, 43 verified, 0 errors) and PRODUCTION-SEAM WITNESSED (P02 4 shapes under manual-base + task ALL).
- AA01_AA10_PROOF_MATRIX: model verified on Dafny 4.11.0 — 43 verified obligations, 0 errors, 0 timeouts; 37 lemmas; 6 non-vacuity witness methods. AA01–AA10 lemma families present (AA01 composition/AutoGrant/stale/evidence; AA02 deny absorption/independent/missing; AA03 pending; AA04 no own pending; AA05 dispatch grant; AA06 stale/foreign/invalid response inert; AA07 at-most-one/same-text; AA08 pre/post dispatch revoke; AA09 projection/pending survival; AA10 conditional progress).
- PROOF_AUDIT: dafny audit 0 findings; static no-bypass scan (no assume/axiom/verify false/expect) CLEAN; no bodyless lemmas.
- NON_VACUITY: 6 witness methods (AutoGrant, ManualWait, ManualApprovalDispatch, Deny, PreDispatchRevoke, IndependentPendingSurvivesDispatch) verified.
- FACT_CONSTRUCTION_CORRESPONDENCE: PARTIAL — inside-workspace positive and outside-workspace negative exercised at real seam; missing-evidence/mktemp probe count/symlink escape/seatbelt C2/C3 not re-established in C1.
- DECISION_CORRESPONDENCE: PARTIAL — P02/P03/C-SAFE-ONLY/C-MANUAL-NO-OVERRIDE exercised against real policy; P04/P06/P14 full sets not established.
- DISPATCH_AND_IDENTITY_CORRESPONDENCE: PARTIAL — admissions counted at coordinator result boundary (`admit()`); no mock execute before boundary; P09/P10/P11/P12/P16 not established.
- PROJECTION_CORRESPONDENCE: PARTIAL — own no-pending asserted at store/coordinator state; committed projection/UI label (P15/P07) not established.
- P01_P16_MATRIX: ESTABLISHED = P02, P03, P05, P08 (session mode-binding only), P14 (outside-workspace subset), plus auxiliary C-SAFE-ONLY, C-MANUAL-NO-OVERRIDE. PARTIAL/NOT_ESTABLISHED = P01 (causal reversion established at production AA-01 witness, not full controller→dispatch), P04, P06, P07, P08 response-binding, P09, P10, P11, P12, P13, P15, P16, C-DENY, C-SEATBELT, C-PATH-MISSING, C-MKTEMP-EVIDENCE-SCOPE.
- M01_M10_CAUSAL_REVERSION_MATRIX: M01–M10 proof-layer all KILLED (10/10) with named lemma discriminator; baseline+restoration verified with unchanged model sha256. M-CAUSAL production reversion KILLED (baseline PASS, mutant exit 1 with `host_workspace_realpath_authority` discriminator, restoration PASS, source sha unchanged). Proof-only mutants are not read as production-consumer protection; production kill exists only for M-CAUSAL.
- CANONICAL_REGISTRATION: NOT ESTABLISHED — AA target not yet registered in `tools/formal-verification/gate/kernels.ts` / `vtk-qualify.ts`; no canonical composed gate run for AA.
- CANONICAL_FRESH_GATE_RECEIPTS: NOT ESTABLISHED (no `qualify.sh --adversarial` run; no canonical registration).
- SOURCE_GATES: extension typecheck PASS (`cd apps/vscode && bun x tsc --noEmit` exit 0); repository hygiene PASS (`bun run verify:repository-hygiene` exit 0, 19069 tracked paths, 0 ephemeral root fixtures); AA-01 test + C1 correspondence + sdk-tool-policies = 51 passed.
- LIVE_STATUS: NOT LIVE (no packaging/install/live run).
- OPERATOR_HANDOFF: NOT PREPARED for packaging — source qualification incomplete (D6); LQ01–LQ06 remain operator-only after D2.
- TEMP_DIAGNOSTICS_STATUS: none added.
- PROTECTED_STASHES_CONSERVED: YES (cb839fdfc7e47df720c924c98b9ec6a744b0226d, 7e501263a5a52a1793458e4d273ab29f9622461d).
- WORKTREE_STATUS: clean tracked tree at subject; evidence directory committed separately.
- REOPEN_CONDITION: complete remaining P rows (P01 controller→dispatch, P04, P06, P07, P09–P13, P15, P16, auxiliary controls), register AA in canonical VTK and run canonical adversarial gate, run applicable lint, then re-evaluate D2.

## Evidence inventory

- aa01-formal-verify-receipt.json / aa01-formal.log — Dafny 4.11.0 verify (43 verified, 0 errors), audit 0, static no-bypass CLEAN.
- aa01-proof-mutants-receipt.json / aa01-mutants.log — M01–M10 proof mutants 10/10 KILLED, restoration PASS.
- aa01-causal-reversion-receipt.json / aa01-causal.log — M-CAUSAL production reversion killed + restoration PASS.
- aa01-typecheck.log — extension typecheck exit 0.
- aa01-hygiene.log — repository hygiene PASS.
- aa01-tests-aa.log — AA-01 + C1 correspondence + sdk-tool-policies 51 passed.
- gate-receipts.md — command/exit/receipt summary.
- SHA-256SUMS — evidence manifest.

## What is required to reach D2 (not done here)

1. Complete production correspondence for P01 (full controller→decision→registration/dispatch) and P04, P06, P07, P08 response-binding, P09–P13, P15, P16, plus auxiliary controls (C-DENY, C-SEATBELT, C-PATH-MISSING, C-PATH-OUTSIDE, C-MKTEMP-EVIDENCE-SCOPE, C-BASELINE).
2. Register AA in canonical VTK (`tools/formal-verification/gate/kernels.ts`, `vtk-qualify.ts`) and run `nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh --adversarial` on the frozen subject.
3. Production-layer kills for mutant families not covered by proof-only mutants and M-CAUSAL.
4. Applicable lint; operator packaging/LQ01–LQ06 remain separate after D2.
