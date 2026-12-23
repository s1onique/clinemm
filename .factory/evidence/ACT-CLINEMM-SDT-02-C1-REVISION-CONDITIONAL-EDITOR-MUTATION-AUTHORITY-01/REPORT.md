# ACT-CLINEMM-SDT-02-C1-REVISION-CONDITIONAL-EDITOR-MUTATION-AUTHORITY-01 — terminal report

ACT_ID=ACT-CLINEMM-SDT-02-C1-REVISION-CONDITIONAL-EDITOR-MUTATION-AUTHORITY-01
TERMINAL_DISPOSITION=D2 SDT02_C1_CONDITIONAL_MUTATION_PARTIAL
ENTRY_HEAD/TREE=c8c02a165b21c19eed40c113d579e3b0db0652a0 / 55feceafa6118448d6f01ab7ebb5706170e31006
SUBJECT_HEAD/TREE=37f0ae477f0fb02a04aed556e7fb467e89ab4813 / cf77ddd24e7f3332d9447baa8efbd26dc16cac9f
FINAL_HEAD/TREE=fd698b74408a3e79149139b3f3837823a5b9085c / 0f6c73c1daf07c45e1edc02336b89fadf19cdfc4 (evidence-closure commit). This report-finalization commit is the FINAL subject; a commit cannot embed its own object identity, so its exact HEAD/TREE is taken from git (git rev-parse HEAD HEAD^{tree}) and from pre-commit-identity.txt, not from this line.
CUSTODY_AND_PREDECESSOR_MANIFEST_CONSERVATION=origin s1onique/clinemm; branch main; clean entry; 2 protected stashes + foreign worktrees untouched; SDT-01/C1/C2, SDT-02, editor-write-scope, HAA-03 evidence preserved; frozen SDT-02 gate report NOT rewritten and its unexecuted gates NOT claimed passed.

W0_TOOLCHAIN_DETECTION_CORRECTION_CONTEXT_AUTHORITY_AND_RESOLUTION=cold-start PATH lacked bun/node (NOT_DETECTED_IN_CONTEXT); dafny on PATH. Operator-confirmed toolchain resolved by ABSOLUTE PATH (no PATH mutation, no install): bun, node, dafny. Gates run via absolute bun. Successor correction to SDT-02's NOT_DETECTED_IN_CONTEXT finding.
W0_ACTUAL_BUN_NODE_DAFNY_IDENTITIES_VERSIONS_OR_EXACT_UNAVAILABLE=bun /Volumes/UserData/Users/chistyakov/.bun/bin/bun 1.4.4; node /opt/homebrew/bin/node v26.0.0; dafny /run/current-system/sw/bin/dafny 4.11.0. All RESOLVED_AND_VERIFIED.
W0_PRIMARY_HOST_VERSION_COMMIT_SOURCE_BINDING=VSCodium 1.143.17232 (/Applications/VSCodium.app), bundled workbench read: out/vs/workbench/api/node/extensionHostProcess.js + out/vs/workbench/workbench.desktop.main.js.
W0_EXISTING_REVISION_WRITE_SCOPE_AND_CONDITIONAL_EFFECT_REUSE_DISPOSITION=IMPLEMENT_MINIMAL_HOST_ADAPTER. editor.ts = fs.writeFile after preflight; source-revision.ts disclaims CAS; editor-mutation-scope.ts = path-refusal only. Host supplies a real guarded primitive.
W0_ACTUAL_VERSION_IDENTITY_CAPTURE_TRANSPORT_AND_RECEIVING_SIDE_EFFECT=ExtHost TextEditorEdit captures this._documentVersionId=document.version synchronously at edit() and sends $tryApplyEdits(editorId, documentVersionId, edits). Main thread MainThreadTextEditor.applyEdits(o,e,t) begins `if(this._model.getVersionId()!==o||!this._codeEditor)return false` — rejects WITHOUT applying when the model version moved. Genuine revision-conditional effect.

W1_FROZEN_SUBJECT_BASELINE_PROPOSAL_AUTHORITY_RESULT_AND_BUFFER_CONTRACT=one op/one doc/one proposal; subject=URI+incarnation; baseline=buffer TextDocument.version+content digest (disk distinct); validated bounded single-doc edits with host limits (maxEdits 256, newText 1e6/edit, 2e6 total), overlap refusal; authority=incumbent write-scope/approval; conditional effect=live version+incarnation re-read in same sync turn before dispatch + host guard; outcomes committed/no_op/rejected_stale/rejected_refused/rejected_unknown/cancelled/indeterminate/unavailable; single dispatch, no blind retry, late cancel preserves commit; buffer only, no save/disk.
W1_RED_OR_REUSE_BASELINE_AND_CAUSAL_DISCRIMINATOR=source-disclosed preflight-vs-write gap (STRUCTURAL, not executed concurrency witness) + SYNTHETIC_REAL witness: last-boundary fixture moves version after capture → host rejects (false) → rejected_stale with newer text conserved (positive control: current-revision commit succeeds).

W2_PRODUCTION_ADAPTER_OR_REUSE_ENTRYPOINT=apps/vscode/src/sdk/revision-conditional-editor-mutation.ts: applyRevisionConditionalEdit(host, proposal, authority) over RevisionConditionalEditorHost; pure decideRevisionConditionalAdmission + classifyRevisionConditionalOutcome; validateRevisionConditionalProposal.
W2_ADMISSION_EFFECT_AUTHORITY_AND_RECEIPT_COMPOSITION=admission composes authority.admitted + subjectAvailable + subjectMatches(URI+incarnation) + proposalValid + version equality; effect dispatched only if admitted & not cancelled; digest-before/after distinguishes committed vs no_op; versionMovedAtEffect distinguishes stale from unknown; refusal never dispatches.
W2_EXISTING_DISK_EDIT_AND_PROFILE_CONSERVATION=incumbent editor.ts fs.writeFile path unchanged & not composed; expected_revision/write-scope/approval unchanged; no new tool/formatter/wire; adapter INTERNAL, DEFAULT-INACTIVE.

W3_DAFNY_MODEL_FILE_SHA256_THEOREMS_AND_ASSUMPTIONS=tools/formal-verification/verification/sdt02c1.revision-conditional-editor-mutation.dfy (sha256 in SHA256SUMS); F1-F7 lemmas + 11 witnesses; explicit external premise GuardedHost (receiving-side guard), no assume/axiom/verify-false.
W3_DAFNY_VERSION_VERIFY_AUDIT_COUNTS_EXITS=dafny 4.11.0 verify: 43 verified, 0 errors, exit 0 (w3-dafny-verify.log).
W3_PRODUCTION_CORRESPONDENCE_AND_ISOLATED_NEGATIVE_CONTROL=oracle (dafny run --target:py, 98 rows) vs observed (real TS decision code, 98 rows): CORRESPONDENCE_PASS 98/98, selftest 7/7 rejected (w2/). Isolated negative control apps/vscode/src/sdk/sdt02c1.correspondence-mismatch.mutation.ts: exit 1 CORRESPONDENCE_MISMATCH_DETECTED (mutant ignoring expected revision differs from oracle; production matches oracle).

W4_NATIVE_HOST_CURRENT_REVISION_AND_LAST_EFFECT_BOUNDARY_WITNESSES=SYNTHETIC_REAL 12/12 (fixture modelling installed-host guard). Native extension-host testbed NOT_EXECUTED; receiving-side guard established by installed-host source proof + closest executable witness; stated limitation.
W4_DOCUMENT_INCARNATION_OR_REOPEN_IDENTITY_WITNESS=same URI + reused version + different incarnation → rejected_refused (subject_mismatch); no mutation.
W4_AUTHORITY_INVALID_PROPOSAL_NOOP_CANCEL_AND_RECEIPT_WITNESSES=authority refusal, invalid range, no_op (not committed), cancel-before-dispatch, ambiguous→indeterminate, boolean-failure→rejected_unknown (not auto-stale), duplicate no re-apply, late-cancel preserves commit.
W4_BUFFER_DISK_SCOPE_NO_IMPLICIT_SAVE_CONSERVATION=no fs write/save in adapter (diskWrites=0); F7 proves logical effect never sets diskWritten; disk edit path unchanged.

REGRESSION_TESTS_AND_MANDATORY_HOST_GATES=repository-hygiene PASS exit 0; extension-typecheck (bun -F @cline/vscode typecheck) exit 0; new focused suite 12/12; Dafny 43/0; correspondence PASS.
EVIDENCE_ROOT_AND_SHA256SUMS=.factory/evidence/ACT-CLINEMM-SDT-02-C1-REVISION-CONDITIONAL-EDITOR-MUTATION-AUTHORITY-01/ + SHA256SUMS
WORKTREE_FINAL_STATE=(see pre-commit-identity.txt)
PRODUCTION_DELTA=+ apps/vscode/src/sdk/revision-conditional-editor-mutation.ts; + witness .test.ts; + negative-control .mutation.ts; + tools/formal-verification/verification/sdt02c1.*.dfy; + evidence root
SDT02_FORMATTER_ACTIVATION=HOLD
C1_ADAPTER_CONSUMER_ADMISSION_AND_LIMITS=Entrypoint applyRevisionConditionalEdit; expected subject (URI+incarnation) + expected buffer version; receiving-side guarantee = MainThreadTextEditor.applyEdits rejects on version move; supported host VSCodium 1.143.17232; authority prerequisite = incumbent write-scope/approval admitted; editor-buffer only; NOT a universal concurrency guarantee; no model-facing formatter; SDT-02-C2 may consume after independent qualification.
LIVE_QUALIFICATION=NOT_EXECUTED
ECONOMIC_EFFECT=UNMEASURED
NO_PUSH_NO_RELEASE_NO_VSIX=CONFIRMED
UNRESOLVED_DIMENSIONS_AND_EXACT_REOPEN=native extension-host executable testbed witness NOT_EXECUTED; the receiving-side premise is source-proved, not natively executed.
NEXT_ACT_ADMISSION=SDT-02-C2 (smallest trusted native formatter proposal route integrating with this adapter) — not initiated here.
