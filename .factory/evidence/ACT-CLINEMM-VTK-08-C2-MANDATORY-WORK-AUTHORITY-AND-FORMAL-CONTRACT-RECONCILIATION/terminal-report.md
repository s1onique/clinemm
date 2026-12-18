# VTK-08-C2 — Terminal report

ACT_ID=ACT-CLINEMM-VTK-08-C2-MANDATORY-WORK-AUTHORITY-AND-FORMAL-CONTRACT-RECONCILIATION
ENTRY_HEAD=a4e0268ebb1d4c554f66ac3da4f898d536020a8b
ENTRY_TREE=5954d737511da15b6356299af17a30bf16c0a0f8
C1_ARTIFACT_CUSTODY=present untracked at entry and byte-verified against the C1 digest:
 frozen-contract.md sha256 a2600c9ae19f0a97d6b6dcd19cff7ecdd6b8e354eafef66959943864d9868aab;
 predecessor-applicability.md sha256 bddcd0f1fb2e22b5ff7d67cec376b02a43117e711d8a0856810af48208c139c9;
 terminal-report.md sha256 3aaa1e475725eb770a46decbc207c1bc0aaea97bcd5b65fbb5f2bc84617c69c0;
 tools/formal-verification/verification/vtk08c1.terminal-success-admission.dfy sha256 59d540ff60e3de2c527cbc719adfda0becf9d7955ea701e3e540b4faf434aacd.
 Recovered in scoped commit cb068ff2e2e0001555e053c3993ade98e8e8d38a (original bytes preserved; no PASS claim added).
QUALIFICATION_SUBJECT_HEAD=cb068ff2e2e0001555e053c3993ade98e8e8d38a
QUALIFICATION_SUBJECT_TREE=588e857b487dd71a1eb93b2efdccbe3ac1cda0b7
FINAL_HEAD=(evidence-only closure commit after this report; subject remains cb068ff2)
FINAL_TREE=(see FINAL_HEAD)
C2_DISPOSITION=D2 — VTK08_CONTRACT_RECONCILIATION_PARTIAL
PARENT_VTK08_DISPOSITION=D2 (bounded V1/V2 only; parent V3 NOT established)

A01_MANDATORY_OUTSTANDING=EXECUTED PASS. Real TWL ledger (attachTaskWorkLedgerForStartedSession -> sidecar -> coordinator -> compiled Elm kernel); mandatory child created by real proposeBreakdown (verificationCondition exists:<abs path>); projection().mandatoryOutstanding contains it; durable revision>0; production gate taskWorkLedgerCompletionGate/Hold HOLDS (hold string / non-undefined). No success authorised.
A02_ELIGIBLE_CONTROL=EXECUTED PASS. Same fixture: after real verifyItem settlement of child+root, mandatoryOutstanding empty and the SAME production gate returns undefined (RELEASED).
A03_INVALID_EVIDENCE=EXECUTED PASS. Missing artifact: real verifyItem never answers verified (lastItemObservation verdict != verified); obligation stays mandatory outstanding; gate still HOLDS.
A04_OPTIONAL_UNRELATED=EXECUTED PASS (unrelated-ledger form). A second independent ledger's outstanding child cannot manufacture a hold in the settled ledger's gate and cannot satisfy its local work.
A05_BOTH_BLOCKER_DOMAINS=NOT EXECUTED at the production seam (modelled only: T04 lemmas prove both clearing orders in the formal model).
FIRST_AUTHORITATIVE_REFUSAL_OR_CONTRADICTION=TWL completion authority consulted at AgentRuntime.getCompletionGateHold (sdk/packages/agents/src/agent-runtime.ts:3780; called at :4145 and :7529); installed at completionPolicy.completionGate (apps/vscode/src/sdk/cline-session-factory.ts:1920-1928) -> taskWorkLedgerCompletionGate (task-work-ledger/session-host.ts:2871). No contradiction (D4) observed.
UPSTREAM_AUTHORITY_MAPPING=producer: TWL kernel committed mandatory-outstanding state; consumed fact: mandatory obligations not currently qualified; correlation: sessionId (ledger binds taskId=sessionId); decision site: taskWorkLedgerCompletionGate -> SDK runtime completion gate; success effect: hold string re-prompts, {terminate:true} -> aborted; no admission. Deferred barrier (sdk-session-event-coordinator.ts:3161) does NOT read TWL mandatory work and commits setTurnPhase("completed") at :4016 after checkElmCompletionAuthority (:2747/:2768) + CFC10AR01 revalidation (:3971-3987).
IMMEDIATE_PATH=SEPARATELY CLASSIFIED, NOT COVERED: immediate turn_complete commit site at sdk-session-event-coordinator.ts:7063.
FORMAL_THEOREMS=model tools/formal-verification/verification/vtk08c2.mandatory-work-authority.dfy, dafny 4.11.0, 56 verified / 0 errors. T01 genuine mandatory B_TWL safety, gate holds; T02 evidence validity (subject/oracle/contract current) represented in Q; T03 observation settlement != receipt, conservation; T04 blocker domains independent, both clearing orders admit; T05 optional/unrelated ignored, success reachable; T06 ReRegister preserves candidate and never admits, invalid candidate rejected, later Authorize admits; T07 precedence and count-or-list guard; T08 bounded composition + honesty lemma (barrier alone can Admit while B_TWL non-empty => exclusion is upstream) + conditional barrier theorem on U.
CORRESPONDENCE=NOT EXECUTED for CP01-CP12 roster (only W2 A01-A04 witnesses executed; no separate correspondence harness built).
MUTATIONS=NOT EXECUTED for M01-M08 roster.
GATES=G01 PASS (repository-hygiene exit 0: 19146 tracked paths, 0 ephemeral root fixtures); G02 PASS (bun run check-types: protos + tsc + compat + webview, 0 errors); G03 partial (C1 predecessor applicability reused unchanged, C1 terminal report committed); G04 corrected contract frozen; G05 dafny verify 56/56 PASS + --analyze-proofs 56 verified 0 errors with 5 harmless proof-hygiene warnings; G06 partial (W2 only); G07 NOT EXECUTED; G08 NOT EXECUTED (no canonical VTK-08 registration exists in the incumbent gate); G09 partial (subject bound to cb068ff2).
MANDATORY_EXECUTABLE_REGISTRATION=root (semantic_attestation) + children repository-hygiene and extension-typecheck (executable_verification) pre-registered; no new capability population added.
MANDATORY_VERIFIED_RECEIPTS=repository-hygiene and extension-typecheck executed on the committed subject; receipts: logs/g01-repository-hygiene.log, logs/g02-extension-check-types.log.
MANDATORY_OUTSTANDING=see terminal ledger inspection (root outstanding until this attestation).
ROOT_ATTESTATION=see actual ledger judgement (not inferred).
PRODUCTION_SOURCE_DELTA=0 (no production source modified; only test + formal model + evidence).
PRODUCTION_SEMANTIC_DELTA=0
ASSURANCE=A01/A02/A03/A04 SYNTHETIC_REAL_PRODUCTION_SEAM (offline, not LIVE); model proofs DAFNY_VERIFIED (56); source authority map from read evidence at subject; A05/CP/M rosters NOT_EXECUTED.
EVIDENCE_MANIFEST=.factory/evidence/ACT-CLINEMM-VTK-08-C2-MANDATORY-WORK-AUTHORITY-AND-FORMAL-CONTRACT-RECONCILIATION (authority-map-delta.md, w2-discriminator.md, corrected-contract.md, logs/*)
PROTECTED_STASHES=2419b000f533af247bce3457bbfa29118e96eb35 (stash@{0} SEP01-baseline-vscode) preserved untouched.
WORKTREE=clean at cb068ff2 (evidence-only closure commit follows).
GLOBAL_CARDINALITY=NOT_ESTABLISHED_BY_THIS_ACT
LIVE_QUALIFICATION=NOT_EXECUTED
DOGFOOD=INDEPENDENT
FIRST_UNESTABLISHED_BOUNDARY=production-seam A05 (both-blocker-domain clearing orders); CP01-CP12 / M01-M08 correspondence and mutation rosters; G08 canonical VTK-08 registration; G09 exact-subject canonical qualification.
REOPEN_CONDITION=execute A05 real two-sequence witness and the focused CP/M correspondence+mutation rosters on the committed subject; then canonical VTK-08 registration/qualification.
