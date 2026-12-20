# ACT-CLINEMM-VE-BRQ-04-C3-C2 — Composed Settlement Qualification Closure

ACT_ID=ACT-CLINEMM-VE-BRQ-04-C3-C2
TERMINAL_DISPOSITION=D1_BRQ04_C3_C2_COMPOSED_SETTLEMENT_SOURCE_QUALIFIED

ENTRY_HEAD/TREE=5b25e773282025fcf3e2060f41dbf0503b97c0bd / 8c7b9004382c1d45a0ef1b897bc511a1e1eaa34a (branch main, origin git@github.com:s1onique/clinemm.git; tracked/staged tree clean; no MERGE/REBASE/CHERRY_PICK/BISECT state; no foreign worktree; no protected stashes).

PREDECESSOR_CONTENT_CUSTODY_AND_MANIFESTS=Verified at entry and again at final. SHA256SUMS OK for C3-C1 (11/11), C3 (11/11), C2 (11/11); predecessor evidence bytes never rewritten. C3-C1 content present as commits e1b426e79 (C3 source), e39c23ab4 (C3 evidence), fadb737da (C3-C1 source), 5b25e7732 (C3-C1 evidence). All five frozen sources byte-exact: Dafny model 7ae0539e52e68c453c89c118adbea8c32d5bc7cb0e75687a8e0a0b616a98a1c8, harness f6b06482bf7b331bb5d90afe060776a21405a050e42f1df15c73415f6bed04a5, decision cc4496babf2824dafa4e1b2a2c53982b6b318a2f67a34cd8ba03f963d3a2367e, formal-verify d3ed6960fe0a7e69c991309487832dba78cfea97e0cb3ca00eb3396b6a721507, correspondence 1b10d05e78976c2837000ec36de881f8bbfa3e9757ffaf08bc036198c28cac9f.

SUBJECT_HEAD/TREE=fbe2fef7d189692c49171b88ce368116ab874efa / 2146d681a8c4512bdb313701930c25c5a8363f9f (source + tests: dogfood-only default restored to DOGFOOD_DEFAULT_ON_QUALIFIED, A07/Q12 updated, new composed S02/S03/S06 witness suite).

FINAL_HEAD/TREE=evidence-only successor commit adding .factory/acts/ACT-CLINEMM-VE-BRQ-04-C3-C2/ (parent = SUBJECT_HEAD).

FROZEN_FORMAL_AND_DECISION_IDENTITIES=Unmodified; verified byte-exact at entry and final (five digests above).

TOOLCHAIN_CACHE_AND_COMPILED_ARTIFACT_IDENTITY=Compiled Elm artifact apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js sha256 79e2529c7e7def8160a84cf65e819a0c300a72c6e9cbe7bf50374f1f8c7b14cf, 256124 bytes; buildInputDigest sha256:04bf014f598370af95afd4125be1a84c6fbb03a4cccdcc113bda7667a8401b5f — matches current Elm sources (unchanged by C3-C2; last Elm change a2fbab5de), so no rebuild was required and the compiled suite ran against this artifact. Toolchain: bun 1.3.14, node v26.0.0, elm 0.19.2 (vendored binary), elm-test 0.19.2-1 (local pnpm snapshot, ELM_TEST_BIN), ELM_HOME=/tmp/elm-home (writable, registry.dat + packages), dafny 4.11.0. Offline readiness achieved with no certificate bypass and no package-integrity change (the earlier elm-test obstacle was the 0.19.1 system compiler requiring a network all-packages fetch; the vendored 0.19.2 resolved it).

S01_S07_AND_Q01_Q12_CLOSURE=ALL CLOSED on the final subject. Inherited C3/C3-C1 witnesses re-executed (Q01/Q02/Q03/Q04/Q05/Q09/Q10/Q12, S04/S05). New composed witnesses authored and green: S02 (2 tests), S03 (1 test), S06 (2 tests). See CLOSURE-MATRIX.md.

S02_COMPOSED_ASSURANCE_AND_REPEAT_CONSISTENCY=GREEN. Unsupported applicable assurance (executable_verification) refuses fail-closed `relative_settlement_ineligible:no host-owned assurance mapping for requirement: executable_verification` with ZERO committed effect, while the adjacent host_verification control through the same route commits a typed relative PASS. Contradictory baseline observations refuse establishment (`baseline_observations_inconsistent`); an altered retained artifact refuses `relative_settlement_authority_unresolved:observation_not_host_bound` with zero effect. Owned environment identity is `bro-owned-environment:<policyRevision>:<executableDigest>:<checkDefinitionDigest>` — a bounded compatibility identity, not OS isolation. Policy not lowered, not widened.

S03_COMPOSED_CONSUMPTION_CARDINALITY=GREEN. First consumption commits one typed relative receipt (`session-brq04c3c2-s03:5:consume_verification`, revision 5, state verified, receipt cardinality 1). Duplicate consumption refused `verification_request_required:rel-1`, revision unchanged, cardinality still 1. A SEPARATE valid request (rel-2) remains eligible and commits its own receipt. Durable readback via a new coordinator conserves exactly one receipt per item.

S04_PRIOR_OBLIGATION_ASSOCIATION=GREEN. authorizeComparison requires the complete association {taskId,sessionId,itemId,conditionId,requestRevision} BEFORE the candidate evaluation; settlement validates the stored association against the consuming request (never fills it). Obsolete association -> `relative_settlement_binding_stale:rel-1`, zero effect; fresh successor commits with the current association.

S05_ACTUAL_CONSUMING_BOUNDARY_AND_ORDERING_CONTRACT=GREEN. Consuming event = serialized `consume_verification` pre-check in `runBaselineRelativeConsume` (coordinator.ts:967-1064) which re-resolves owned evidence and re-derives the canonical decision against the exact snapshot the transition applies to. S05 witness: a legitimate fresh authorization queued AFTER the decision and BEFORE the serialized effect -> refuses `relative_settlement_authority_stale:<eval>` (resolution calls==2) with ZERO committed state, while the adjacent valid control commits a typed relative pass receipt (resolution calls==2). Q09 (supersession/disable) preserved. INVARIANT: a committed receipt represents an eligible authority state at the defined consuming event; a refused operation has no committed verification effect. Not a claim of commit-time linearization by the pre-check alone. See SETTLEMENT-BOUNDARY.md.

S06_INVENTORY_ADDITIVE_CONSERVATION=GREEN. Authorized additive candidate: requiredInventory 2 (complete baseline case universe), inventoryPolicy `authorized_additive`, admittedCaseKeys 3, additive row baselineOutcome `absent`/candidateOutcome `pass`, settlement commits a relative PASS (never absolute). Unauthorized additional case refused `unauthorized_additional_case` then settlement refused with zero effect. Dropped required case refused `required_case_missing`. Absolute-check semantics and the frozen PASS/BASELINE_PRESERVED/REGRESSION/INDETERMINATE distinction conserved (Q01/Q02/Q04/Q05).

ACTUAL_Q01_PASS_AND_Q02_BASELINE_PRESERVED_RECEIPTS=Q01 committed `rel-receipt-q01` (criterion `baseline_relative`, relativeResult `pass`, epoch 1, `session-brq04c3-q01:4:consume_verification`). Q02 committed `rel-receipt-q02` (relativeResult `baseline_preserved`, `session-brq04c3-q02:4:consume_verification`); incumbent absolute validator still returns valid=false for BOTH failing manifests; durable readback via a new coordinator conserves criterion/result/full binding. See first-settlement-receipts.txt.

ACTUAL_REFUSAL_AND_DURABLE_STATE_CONSERVATION=Every refusal asserts zero committed state: state unchanged, no receipt, revision unchanged (Q04/Q05/Q09/Q10/S02/S03 dup/S04 obsolete/S05 intervened/S06 unauthorized).

ABSOLUTE_ROUTE_AND_SCHEMA_CONSERVATION=CSQ02A absolute suites 29/29 on final subject; C2 A01-A07 16/16; representation brq04bc2 15/15 and brq04bc3 9/9; BRQ-03-C1 19/19; BRQ-04-A 9/9. v3 absolute readback and v4 relative state/schema barrier conserved; historical receipt readback grants no new settlement authority; generic/model-facing ingress remains closed (A07 no relative operation). No new public wire API, verification source or schema added.

CANONICAL_FORMAL_AND_CORRESPONDENCE_RECEIPTS=Executed fresh on the final subject: `bash tools/formal-verification/qualify.sh --target brq-baseline-relative-qualification` exit 0, BRQ_QUALIFICATION_VERDICT=PASS; BRQ_MODEL_IDENTITY sha256=7ae0539e... PASS; BRQ_IDENTITY_BINDING PASS; BRQ_EXTERNAL_GATE formal-verify executed fresh exit=0 receipt=a0be2383817670ed; BRQ_EXTERNAL_GATE correspondence executed fresh exit=0 receipt=3c0b5e91d7af7d50. Log raw-canonical-target.log. The Dafny proof remains bounded and does not prove runtime I/O or concurrency.

COMPILED_ELM_AND_TS_TEST_GATES=Compiled Elm suite via the incumbent entrypoint scripts/test-elm.sh (ELM_BIN vendored 0.19.2, ELM_TEST_BIN elm-test 0.19.2-1, ELM_HOME=/tmp/elm-home): 83/83 passed, 0 failed (raw-elm-suite.log). TS suites on the final subject: 85/85 across 8 files (raw-ts-suites.log); CSQ02A 29/29 (raw-csq02a.log).

REPOSITORY_HYGIENE_AND_EXTENSION_TYPECHECK_RECEIPTS=`bun factory/scripts/check-repository-hygiene.ts` exit 0: PASS 22813 tracked paths, 0 ephemeral root fixtures (raw-repository-hygiene.log). `apps/vscode: ./node_modules/.bin/tsc --noEmit` exit 0, empty output (raw-extension-typecheck.log).

ACTUAL_PROFILE_MATRIX_AND_POLICY_PROVENANCE=dogfood no-override -> ON (authority DOGFOOD_PROFILE_DEFAULT); dogfood explicit ON -> ON (EXPLICIT_ENVIRONMENT_OVERRIDE); dogfood explicit OFF -> OFF (EXPLICIT_ENVIRONMENT_OVERRIDE); stable/default/unset/other no-override -> OFF (SDK_DEFAULT); explicit ON where incumbent policy admits -> ON (EXPLICIT_ENVIRONMENT_OVERRIDE); explicit OFF -> OFF. See PROFILE-MATRIX.md and A07/Q12.

DOGFOOD_DEFAULT=ON (DOGFOOD_DEFAULT_ON_QUALIFIED, twl-baseline-relative-admission)
STABLE_DEFAULT_OTHER_DEFAULTS=OFF (stable, default, unset, other; explicit operator override wins either direction)

EVIDENCE_PATH_AND_SHA256SUMS=.factory/acts/ACT-CLINEMM-VE-BRQ-04-C3-C2/ — terminal.md, CLOSURE-MATRIX.md, SETTLEMENT-BOUNDARY.md, PROFILE-MATRIX.md, artifact-identity.txt, first-settlement-receipts.txt, raw-canonical-target.log, raw-elm-suite.log, raw-ts-suites.log, raw-csq02a.log, raw-repository-hygiene.log, raw-extension-typecheck.log, raw-composed-controls-first-run.log, SHA256SUMS (verified against actual evidence bytes).

LEDGER_DISPOSITION_AND_OUTSTANDING=repository-hygiene and extension-typecheck host-verified obligations requested on the committed subject; root semantically attested as D1. BRQ-05 becomes READY_FOR_SEPARATE_OPERATOR_AUTHORIZATION (not executed).

PRODUCTION_SEMANTIC_DELTA=No settlement-authority production code changed in C3-C2 (C3-C1 already repaired it). Delta: apps/vscode/src/sdk/dogfood-feature-profile.ts (twl-baseline-relative-admission restored to DOGFOOD_DEFAULT_ON_QUALIFIED / dogfoodDefault:true, stableDefault:false, with a C3-C2 qualification justification); tests: task-work-ledger.brq04c2.host-relative-admission.test.ts (A07 promoted), task-work-ledger.brq04c3.relative-settlement.test.ts (Q12 promoted), NEW task-work-ledger.brq04c3c2.composed-controls.test.ts (S02/S03/S06).

BOUNDED_ASSURANCE_AND_UNPROVED_PREMISES=Bounded, in-process local host-owned committed-subject qualification. Agreeing independent repeats are empirical stability evidence within the approved family, not a universal flakiness proof. Owned environment identity is a bounded compatibility identity, not OS isolation. Report provenance, OS isolation, continuous integrity and durable cross-restart BRQ evidence authority remain NOT_ESTABLISHED; durable historical receipt readback is not durable evidence authority. No crash-atomicity or distributed exactly-once guarantee implied.

LIVE_QUALIFICATION=NOT_EXECUTED
PUSH_RELEASE_VSIX_INSTALL=NOT_AUTHORIZED
BRQ05_READINESS_AND_EXACT_REOPEN_CONDITION=BRQ-05 READY_FOR_SEPARATE_OPERATOR_AUTHORIZATION (not executed). Reopen condition if a future change touches the settlement route: re-run the canonical formal+c correspondence target, the compiled Elm suite, the TS suites (composed + conservation + CSQ02A), repository hygiene and extension typecheck on the new committed subject.

