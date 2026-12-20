# ACT-CLINEMM-CHP-04-A — CHP-04-B maintenance handoff

Input pins: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c (commit 2767b0f3, tree 1709f3cc); opencode-v2.6.6 (bd15a6c2/2ecf21f6). Historical immutable epoch: clinemm (b7898382/a6d30518), clinemm-current (20a7e051/05bc7738), opencode-v2.6.6, opencode-dev observed.

Immutable historical epoch: all prior snapshot keys, leaf manifests, pins and superseded epoch mappings are preserved (append-only). Snapshot keys are derived from full commit identity and never reused.

Drift ledger: machine-detect leaf drift with git plumbing (mode/type/path/object id), classify with existing classify.ts, then adjudicate semantics by reading only changed anchors/consumers/registration. ContentReviewedCount reflects actual newly reviewed content, never copied historically.

Evidence invalidation rules: when a side advances, re-run negative searches on that side at the new pin (else downgrade absence to UNKNOWN); rebind anchors to new snapshot key; a changed anchor blob invalidates UNCHANGED_REBOUND; validator SIDE_IDENTITY/EVIDENCE_ANCHOR_BINDING/COMPARISON_TRANSITION must not be weakened; static evidence never promotes to TEST_EXECUTED/LIVE.

Repeat-advance workflow: run factory/scripts/harness-parity/advance-comparison-snapshot.ts with --key <new immutable key> --act-id <ACT> --content-reviewed <json> --root <stage>; preflight rejects key reuse/mismatched tree/unsafe key; then rebind anchors, validate candidate in staging, publish only after candidate passes, render-matrix twice, hash-compare, commit substrate+evidence, run repository-hygiene and extension-typecheck.

Recommendation: stable-release detection for OpenCode plus bounded periodic ClineMM refresh (weekly or explicit significant source milestone). Do not create, enable or schedule a job in this ACT; CHP-04-B decides.
