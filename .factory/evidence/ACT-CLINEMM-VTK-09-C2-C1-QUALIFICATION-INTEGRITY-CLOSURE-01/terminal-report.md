# ACT-CLINEMM-VTK-09-C2-C1-QUALIFICATION-INTEGRITY-CLOSURE-01 — terminal report

ACT_ID=ACT-CLINEMM-VTK-09-C2-C1-QUALIFICATION-INTEGRITY-CLOSURE-01
TERMINAL_DISPOSITION=D1 VTK09_C2_C1_QUALIFICATION_INTEGRITY_CLOSED
PARENT_D4_C1_D1_C2_D1_CUSTODY=CONSERVED (C2 manifest 37/37 OK; C1 Cartesian 6561 conserved; C2 evidence tree untouched)
ENTRY_HEAD/TREE=8faeaef0a71e18f13b32329e46ed0ce619638e77 / 83e98a5ac9ff9c170e34dcedd7c8cacb627282fd
SUBJECT_HEAD/TREE=493d9e4c74193f557e38084e93696e3a669bc09a / becf61e514228ca73b8b93fcf0f8f4e5da11db81
FINAL_HEAD/TREE=see the evidence commit of this root (discovered, not predicted)

BASELINE_RED_DISPOSITIONS=8 RED reproduced on the untouched baseline validator in a detached ENTRY_HEAD worktree
  (K02 duplicate field/block accepted; K03 duplicated scalar accepted; K04 EXIT=,abc,01,2,-1,' 1' accepted; K05 wrong/unregistered witness
  accepted; K06 wrong FILE / malformed digest accepted; K07 duplicate FAILED_CASES and BASELINE_TOTAL=17 accepted; W2-POSITIVE and
  W2-DRIFT RED because SdkController.ts/message-id-minter.ts were not bound). K01 and W2-MISSING already held. I02 producer classification:
  NOT_REPRODUCED_AT_BASELINE (no classifier function existed); corrected in the same bounded wave and covered by GREEN controls.
I01_STRICT_SCHEMA_ROSTER=DONE — vtk09VerifyProductionDetail is an exact fail-closed schema derived from the ONE registered spec
  registry VTK09_PRODUCTION_MUTANT_SPECS (kernels.ts) + the registered witness roster: canonical integer grammar with verified domain
  (mutant EXIT must be the semantic test-failure exit 1), exactly-once fields/scalars (no last-write-wins), one contiguous block per
  registered mutant, registered FILE/DESIGNATED_CASE, duplicate-free FAILED_CASES subset of the registered roster containing the
  designated witness, clean BASELINE/RESTORED with TOTAL == registered case cardinality; filename/regular-file/containment/raw-byte
  digest checks preserved.
I02_AUTHENTIC_MUTATION_FAILURE=DONE — producer keeps exitCode(null)/signal/spawnFailed/timedOut/report(null), clears the report path
  before each run, and classifies KILLED only for a normal exit 1 with exactly one designated case in its registered suite, explicit
  "failed" status and an AssertionError reason; skipped/pending/todo/unknown, missing/ambiguous case, non-assertion exception, exit 0
  and exit != 1 are NOT kills. Injection read-back, byte-identity restoration and restored positive preserved; mutation meanings unchanged.
K01_K10_EXPECTED_EXECUTED_PASSED=K01..K07 (validator) + K08/K09 (producer classifier) + K09-POSITIVE + K08/K09-BASELINE: 14/14 executed and passed
CRAFTED_HASH_NEGATIVE_CONTROLS=YES — every control recomputes the claimed SHA-256 of its own bytes before submission to the real
  exported validator; rejection is never due to a changed hash
LIFECYCLE_BINDING_FILES_AND_DECLARATIONS=added apps/vscode/src/sdk/SdkController.ts (ownership-epoch transition
  resetMessageTranslatorAndFence -> bumpEpoch) and apps/vscode/src/sdk/message-id-minter.ts (epoch minter/translator) to
  VTK_09_PUBLICATION_FENCING_TARGET.bindingFiles; published-task-state.ts (carrier + capture ingress) and control-seam-authority.ts
  (read fence) already bound. Claim 1 (file conservation during an invocation) is conserved; claim 2 (detection of semantic drift in a
  relied-upon premise) is now backed by the bound identity digest + drift assertions.
BINDING_DRIFT_CONTROL=W2-DRIFT (both premise digests mutated -> VTK08_IDENTITY_DRIFT) and W2-MISSING (absent binding entry ->
  VTK08_IDENTITY_BINDING), with W2-POSITIVE valid identity.
C2_MODEL_SHA_CONSERVED=6f1ff73de6eb1790a3e3ed2ad2295f9f206852214b4055fa5ca9ec623d61145d (unchanged)
DAFNY_VERIFIED=59 (canonical gate, fresh run)
CORRESPONDENCE_EXPECTED_EXECUTED_UNIQUE_MATCHED=6561/6561/6561 Cartesian; 81 empty-init; 6561 invalidate-seed; 2187 read-fence;
  13 trace; 400/400/400 lifecycle; negative controls REJECTED; witness required 18/18 passed, 0 failed; 15,809 lines = 6 headers +
  15,803 data rows, model and production streams byte-identical to C2
MODEL_MUTANTS=9/9 KILLED, baseline PASS, restored baseline PASS
PRODUCTION_MUTANTS=9/9 KILLED, baseline PASS (TOTAL=18, FAILED=0), restored positive PASS (TOTAL=18, FAILED=0)
CANONICAL_QUALIFICATION=PASS — tools/formal-verification/qualify.sh --target vtk-09-publication-fencing on the exact subject,
  fresh invocation-owned run dir, all layers executed fresh
INCUMBENT_GATE_REGRESSIONS=97/97 pass (full tools/formal-verification/gate/vtk-qualify.test.ts, including the VTK-08 K06 detail cases)
REPOSITORY_HYGIENE=PASS (19880 tracked paths, 0 ephemeral root fixtures)
EXTENSION_TYPECHECK=PASS (apps/vscode: protos + tsc --noEmit + check-types:compat + check-types:webview, exit 0)
PRODUCTION_DELTA=0
DAFNY_MODEL_DELTA=0
GATE_DELTA=MINIMAL_TARGET_SPECIFIC_INTEGRITY_AND_BINDING
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-VTK-09-C2-C1-QUALIFICATION-INTEGRITY-CLOSURE-01/
MANIFEST_VERIFICATION=SHA-256SUMS verified from the evidence root (manifest excluded from itself)
PROTECTED_STASHES=2 (preserved)
WORKTREE_STATUS=clean tracked tree; evidence-only final delta
ASSURANCE_BOUNDARY=V3 bounded projection safety (conserved)
LIVE_QUALIFICATION=NOT_EXECUTED
VTK09_CODING_TRACK=CLOSED (bounded C2 projection-safety claim preserved; projection availability, transport/UI commit, hybrid interval,
  TurnStateTracker, coordinator expectedEpoch and full system refinement are NOT claimed)
NEXT_ACTION=continue VTK-10 separately
