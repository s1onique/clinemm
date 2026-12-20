# W4 — Limitations and mandatory terminal report

## Honest limitations

- **No genuine STALE → CURRENT witness.** D1 requires one supported STALE subject.
  The committed subject has none: all 6 STALE subjects are `GATE_TARGET` receipts
  whose toolchain identity is never recorded, so they are unsupported and cannot
  reach CURRENT. No synthetic, manufactured or UNKNOWN-based substitute was used
  (`witness-binding.md`).
- **C04–C12 are deterministic fixture controls**, not live gate receipts. They
  exercise the real orchestration code with injected runner/clock/drift seams.
- **The real seams were observed healthy** (`preflightPinnedEnvironment` →
  `ok=true`, `gitDriftProbe` → `ok=true` on the committed subject) but the real
  `spawnQualificationRunner` path was not exercised on a live gate run, because no
  eligible supported subject exists to select.
- **VTK-10 remains uncovered.** `vtk10.elm-obligation-eligibility` stays UNKNOWN
  (`ARTIFACT_INPUT_UNOBSERVABLE`), unsupported as `ACT_LOCAL_COMPILED_ARTIFACT`.
  Its historical V3 qualification is intact; no compiled-scope CURRENT is claimed.
- **Legacy gate kernels remain UNKNOWN** (`LEGACY_UNRECORDED_REQUIRED_INPUTS`,
  `TOOLCHAIN_IDENTITY_INCOMPLETE`); requalification is optional for UNKNOWN and
  was not performed.
- No CI, scheduling, packaging, VSIX, provider campaign or production change.

## Mandatory terminal report (actual observed values)

```
ACT_ID=ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION
TERMINAL_DISPOSITION=D2 CQ03_SELECTIVE_REQUALIFICATION_PARTIAL
ENTRY_HEAD/TREE=76cf71f7de63080c9ece9582c6f653c5fb94ca15 / 8e81e4063fbaf698831bce2761e5c86872ac9791
SUBJECT_HEAD/TREE=4ac1e19be7dc21bf18860984ab1ec78e3dedc0ff / 418ee478be861b8e0eb632bc1f030fcd9c97ff81
FINAL_HEAD/TREE=commit containing this file (discover via git log; never self-embedded)
CANONICAL_ROOT_AND_TARGET_CUSTODY=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth; origin git@github.com:s1onique/clinemm.git; branch main; clean tracked tree; no active git operation
PREDECESSOR_CUSTODY=bd9ae23a39208d4109db972f58443f7d9b23cf83 / c8ee0fefdb9c02d31d1c8450d2541eba7de9a65f; C1 receipt sha256 b66afb3e1ee0a1d99701f0427df5bcacd8ba372c6bd15d0c60f8b8c7234d43ef unchanged
W1_SCOPE_INTEGRITY_RED/GREEN=RED 0 pass/3 fail EXIT=1 (pre-repair blob 76cf71f7d accepted narrowed/duplicate/unregistered index scopes) -> GREEN 40 pass/0 fail EXIT=0 (37 incumbent + CQ03-C01/C02/C03)
W1_SUBJECT_PROVENANCE_CLOSURE=closed: SubjectProvenance + GitSnapshot.subjectProvenance resolve qualifiedSubjectCommit via local Git objects, require tree agreement and required-input binding at that immutable subject; typed refusals ACCEPTED_RECEIPT_SUBJECT_COMMIT_UNRESOLVED / _TREE_MISMATCH / _PROVENANCE_UNAVAILABLE / _INPUT_NOT_BOUND_TO_SUBJECT
STATUS_AUTHORITY_REUSE=evaluateStatus is the sole freshness decision-maker: plan built from its observations; validateCandidate re-runs it over a candidate FixtureSnapshot and publishes only on CURRENT for the exact declared scope
SELECTIVE_ENTRYPOINT_AND_EXPLICIT_EXECUTION_POLICY=tools/formal-verification/status/selective-requalify.ts; read-only plan by default; --execute requires explicit --select AND --receipt-dir; default --limit 1; serial; one attempt per subject; no retry/fallback/scheduling/autonomous commit/push
SUPPORTED_SCOPES_AND_UNSUPPORTED_REASONS=7 GATE_KERNEL routes -> allowlisted `qualify.sh --kernel <id>`; UNSUPPORTED_GATE_TARGET_ROUTE (all 6 STALE targets), UNSUPPORTED_ACT_LOCAL_COMPILED_ARTIFACT (VTK-10), UNSUPPORTED_NON_GATE_SUBJECT, UNSUPPORTED_REQUIRED_INPUT_CLOSURE_INCOMPLETE, UNSUPPORTED_ROUTE_UNKNOWN_BINDING, UNSUPPORTED_SCOPE_NOT_IN_ROSTER
INITIAL_CURRENT/STALE/UNKNOWN/NOT_QUALIFIED=1/6/13/1 (21 subjects, recomputed at ENTRY_HEAD 76cf71f7d)
PREFLIGHT_AND_EFFECTIVE_ENVIRONMENT=pinned nix devShell (path:./tools/formal-verification, offline, XDG_CACHE_HOME=/tmp/cq03-nixcache): dafny 4.11.0, z3 4.16.0, node v22.22.3 (major 22), bun 1.3.14; host nix 2.34.8+1; preflightPinnedEnvironment ok=true; gitDriftProbe ok=true
CASES_EXPECTED/EXECUTED/PASS/FAIL/NOT_EXECUTED=12/12/12/0/0
INCUMBENT_STATUS_AND_GATE_REGRESSIONS=status suite 40/40 EXIT=0; changed files are tools/formal-verification/status/{freshness-status.ts,freshness-status.test.ts,selective-requalify.ts,selective-requalify.test.ts} only (no gate/producer change)
GENUINE_STALE_WITNESS_SUBJECT_AND_SCOPE=NONE AVAILABLE: 0 supported STALE subjects (6 STALE are unsupported GATE_TARGET; 7 supported kernels are 1 CURRENT + 6 UNKNOWN)
GENUINE_RUN_SUBJECT_HEAD/TREE=NOT_EXECUTED
GENUINE_RUN_COMMAND_AND_EXIT=NOT_EXECUTED (no eligible supported STALE selection; no unearned CURRENT)
GENUINE_REQUIRED_GATE_RESULTS_AND_EXCLUSIONS=NOT_EXECUTED
SUCCESSOR_RECEIPT_SHA256/INPUT_FINGERPRINT/ACCEPTANCE_ID=NONE (no successor published)
PUBLICATION_CORRESPONDENCE_AND_PRIOR_EVIDENCE_CONSERVATION=accepted index unchanged (1 entry ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001); no receipt/index/evidence mutation; HISTORICAL_EVIDENCE_MUTATIONS=0
GENUINE_POST_PUBLICATION_CURRENT_OBSERVATION=not applicable (no successor); existing C1 CURRENT vtk-kernel.editor-auto-approval observed CURRENT at f42aad3d
REPEAT_RUN_INVOCATION_COUNT_AND_REUSE=control C11 REUSE with 0 invocations (fixture); no live repeat run (no published successor)
FINAL_CURRENT/STALE/UNKNOWN/NOT_QUALIFIED=1/6/13/1 at f42aad3df19a6fc4ae602a2e57ea2816cceb22c1 (tree 34fa39eaabede8787229e28b22d61ccdaa42dfdf)
VTK10_ARTIFACT_BINDING_AND_SUPPORT_STATUS=UNKNOWN (ARTIFACT_INPUT_UNOBSERVABLE); unsupported ACT_LOCAL_COMPILED_ARTIFACT; historical V3 intact; unresolved
AUTOMATIC_REQUALIFICATION=EXPLICIT_BOUNDED_INVOCATION_ONLY
CI_INTEGRATION=NOT_ACTIVATED
DEFAULT_GATE_SEMANTIC_DELTA=0
PRODUCTION_BEHAVIOR_DELTA=0
NEW_RUNTIME_AUTHORITIES=0
NEW_RUNTIME_DEPENDENCIES=0
NEW_VERIFICATION_FRAMEWORKS=0
HISTORICAL_EVIDENCE_MUTATIONS=0
GATES=verify:repository-hygiene EXIT=0 (21960 tracked paths, 0 ephemeral root fixtures) at f42aad3d; bun run -F clinemm check-types EXIT=0 at f42aad3d
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION/
PROTECTED_CUSTODY=protected stash and 2 prunable foreign worktrees preserved; foreign untracked tools/formal-verification/verification/harness_vtk05_correspondence-py/ untouched
WORK_LEDGER_OUTSTANDING=repository-hygiene and extension-typecheck host-verification children + root semantic attestation (see ledger)
NEXT_ACT_RECOMMENDATION=do not open CQ-04 CI integration on D2; a bounded follow-up recording load-bearing toolchain identity on GATE_TARGET receipts (or a supported STALE kernel witness) is required to earn D1
EXACT_REOPEN_CONDITION=(1) a supported registered GATE_KERNEL subject becomes genuinely STALE with a complete required-input closure and the pinned devShell preflight passes, OR (2) a GATE_TARGET receipt route records solver/pinned-env/node/lemmascript identity so parseGateTargetReceipt can reach CURRENT; then run selective-requalify.ts --execute --select <subjectId> --receipt-dir <dir> on the clean committed subject and record STALE -> CURRENT
```

```
