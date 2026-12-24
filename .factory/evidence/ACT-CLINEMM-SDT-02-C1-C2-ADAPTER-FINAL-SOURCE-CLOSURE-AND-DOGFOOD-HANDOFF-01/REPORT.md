# REPORT — ACT-CLINEMM-SDT-02-C1-C2-ADAPTER-FINAL-SOURCE-CLOSURE-AND-DOGFOOD-HANDOFF-01

```
ACT_ID=ACT-CLINEMM-SDT-02-C1-C2-ADAPTER-FINAL-SOURCE-CLOSURE-AND-DOGFOOD-HANDOFF-01
TERMINAL_DISPOSITION=D1 SDT02_C1_C2_ADAPTER_SOURCE_CLOSED_DOGFOOD_HANDOFF_READY
ACTUAL_REPOSITORY_ROOT_ORIGIN_BRANCH=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth origin=git@github.com:s1onique/clinemm.git branch=main
ENTRY_HEAD/TREE=f13a3aa8c66dcc63a98a368ec58f0a34d1d2da5d / a64063f21bfd8e30c0ac739f571b28cd472754d9
SUBJECT_HEAD/TREE=see w4/final-identity.txt (the evidence-closure commit)
FINAL_HEAD/TREE=see w4/final-identity.txt (a commit cannot embed its own object id)
CUSTODY_PARENT_MANIFEST_AND_PROTECTED_STASHES=predecessor C1/C1-C1 source+evidence byte-intact here; reported C1-C1 FINAL 984aaca0 exists only in the sibling clinemm-review checkout; stash@{0} SEP01-baseline-vscode preserved; four prunable foreign worktrees untouched; no active git operation
TOOLCHAIN_CONTEXT_AND_ACTUAL_BUN_NODE_DAFNY_IDENTITIES=bun 1.4.4 ($HOME/.bun/bin, not on default PATH); node not on PATH (bun is the runtime); dafny 4.11.0 (/run/current-system/sw/bin/dafny); python3 3.12.14
W0_R1_R2_R3_RED_OR_REUSE_BY_FINDING=R1 REPRODUCED (different plan inherited the prior receipt, pending and terminal, 1 dispatch); R2 REPRODUCED (receivingGuardRejected:true with native_edit_invocations=0); R3 REPRODUCED (CRLF identity-via-normalized-newline → isPlanNoOp=false; undefined → planIsNoOp=false → committed); R4 confirmed 26 tests; no REUSE_EXISTING
W1_IMMUTABLE_PROPOSAL_AND_OPERATION_IDENTITY_BINDING=freezeRevisionConditionalPlan before any await; canonical length-prefixed planIdentityKey (SHA-256 for bounded retention, unbounded plans fail closed); baselineIdentityKey JSON tuple; registry.reserve(id, baseline, plan) binds baseline AND plan; frozen plan used for validation, plan fact and dispatch
W1_DIFFERENT_PLAN_PENDING_TERMINAL_CONFLICT_AND_REPLAY_WITNESSES=tests: same-id/different-plan after terminal (rejected_refused/operation_identity_reused, 0 new dispatch), while pending (conflict), same-plan replay (duplicateObservation=true, 1 dispatch), mutable-borrow conservation, canonical identity; correspondence rows SDT02C1C2_BIND 6/6 matched
W2_LOCAL_REFUSAL_NATIVE_CALL_GUARD_ACK_READBACK_SEPARATION=localRefusal (none|stale_before_native|subject_changed), nativeInvoked (invoked|not_invoked|unknown), receivingGuardRejected, acknowledgement, laterReadback carried separately; concrete binding returns typed local refusals with nativeInvoked:false and never receivingGuardRejected; bare false remains rejected_unknown; unobservable invocation → unknown
W2_LF_CRLF_PLAN_VALIDATION_NOOP_CHANGE_UNKNOWN_WITNESSES=planChangeFact proven_no_change|proven_change|unknown under observed host EOL; CRLF identity plan → proven_no_change; unsupported/mixed EOL → unknown → outcome accepted_change_unknown; LF controls correct; 6 tests + 5 correspondence PLAN rows matched
W3_SUCCESSOR_DAFNY_MODEL_FILE_SHA256_THEOREMS_AND_ASSUMPTIONS=tools/formal-verification/verification/sdt02c1c2.revision-conditional-source-closure.dfy (sha256 in SHA256SUMS); theorems C2-F1..C2-F5 + concrete LF/CRLF witnesses; explicit external premises GuardedHostPremise + host EOL normalization/line model; no assume/axiom/verify false
W3_DAFNY_VERSION_VERIFY_AUDIT_COUNTS_EXITS=dafny 4.11.0; verify 40 verified 0 errors exit 0; audit 0 findings exit 0; harness verify 1 verified 0 errors
W3_C1_98_C1C1_117_ROW_LINEAGE_AND_NEW_PRODUCTION_CORRESPONDENCE=C1 98 lineage unchanged (34 retained + 64 superseded, frozen); C1-C1 117 rows all retained byte-identical under the np→planChange mapping; successor delta +24 rows; CORRESPONDENCE_PASS 117/117 + 24/24, problems=0
W3_ISOLATED_NEGATIVE_CONTROL_RESULTS=nc1 plan identity omitted exit 1; nc2 local refusal as guard exit 1; nc3 unknown coerced to known change exit 1; each discriminated
W4_FOCUSED_GREEN_REGRESSIONS_AND_MANDATORY_HOST_GATES=focused suite 41/41 passed (was 26); extension typecheck clean; repository hygiene PASS; both run on the committed subject (w4/*.log)
W4_BUFFER_DISK_SCOPE_EXISTING_EDIT_AND_POLICY_CONSERVATION=no save/disk fallback/formatter entry/profile change; HAA-03 disk preflight and write-scope/approval unchanged; single bound document per host; adapter internal/default-inactive
W4_PARENT_P2_COUNT_RESIDUE=NON_BLOCKING (R4: predecessor documents say 24 while the suite has 26; corrected here, frozen predecessor files not rewritten)
EVIDENCE_ROOT_AND_SHA256SUMS=.factory/evidence/ACT-CLINEMM-SDT-02-C1-C2-ADAPTER-FINAL-SOURCE-CLOSURE-AND-DOGFOOD-HANDOFF-01/ + SHA256SUMS (manifest verified in w4/manifest-verify.txt)
WORKTREE_FINAL_STATE=see w4/final-identity.txt
PRODUCTION_DELTA=apps/vscode/src/sdk/revision-conditional-editor-mutation.ts, apps/vscode/src/sdk/revision-conditional-editor-mutation-vscode-host.ts, apps/vscode/src/sdk/revision-conditional-editor-mutation.test.ts, two predecessor *.mutation.ts type-alignment edits, new successor Dafny model + harness
HOST_GUARD_PREMISE_SOURCE_QUALIFICATION_AND_LIMITS=VSCodium 1.143.17232: applyEdits guard `this._model.getVersionId()!==o`, dispatch capture `_documentVersionId=t.version`, EOL normalization `replace(/\r\n|\r|\n/g, eol)` — source-qualified premise only; no native execution
NATIVE_QUALIFICATION=NOT_EXECUTED
NATIVE_TESTBED_REQUIRED_FOR_SOURCE_CLOSURE=NO
DOGFOOD_HANDOFF=ORDINARY_OPERATOR_DOGFOOD_AFTER_C2
SEATBELT_AND_EXISTING_AUTHORITY_CONSERVATION=unchanged; no new authority, no approval bypass, no Seatbelt change; source closure does not certify dogfood safety/security effectiveness
SDT02_FORMATTER_ACTIVATION=HOLD_UNTIL_C2
C2_CONSUMER_ADMISSION=GO
LIVE_QUALIFICATION=NOT_EXECUTED
ECONOMIC_EFFECT=UNMEASURED
NO_PUSH_NO_RELEASE_NO_VSIX=true
UNRESOLVED_DIMENSIONS_AND_EXACT_REOPEN=native receiving-side guard witness, real same-URI reopen and native stale-effect rejection are NOT_EXECUTED — ordinary dogfood after SDT-02-C2 is the intended route; exact changed content/race interval may be LIVE_UNOBSERVABLE and is then recorded UNKNOWN
NEXT_ACT_ADMISSION=SDT-02-C2 trusted native formatter proposal and revision-conditional composition (not started here)
```

## Evidence classes

* REAL_PRODUCTION_SEAM / SYNTHETIC_REAL: the focused suite, the W0 RED probe and the
  observed-rows emitter (real production modules with controlled in-memory fixtures).
* STRUCTURAL: the installed-host source receipts and the source-level conservation checks.
* NATIVE / LIVE: none executed in this ACT.
* The fixture that models the receiving-side guard is a FIXTURE, never labelled the native one.
