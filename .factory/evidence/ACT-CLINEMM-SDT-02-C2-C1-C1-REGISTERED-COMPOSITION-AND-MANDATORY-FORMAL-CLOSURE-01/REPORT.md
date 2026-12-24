# ACT-CLINEMM-SDT-02-C2-C1-C1-REGISTERED-COMPOSITION-AND-MANDATORY-FORMAL-CLOSURE-01

TERMINAL DISPOSITION: **D1 SDT02_C2_C1_C1_REGISTERED_COMPOSITION_AND_MANDATORY_FORMAL_SOURCE_CLOSED_DOGFOOD_HANDOFF_READY** (source closure only)

## Custody
- Repository: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
- Origin: git@github.com:s1onique/clinemm.git ; branch: main
- ENTRY_HEAD/TREE: 2973b6ccd32a9fd48d6901d6cd229612acd01d7b / 2b9014dbbe6727faef75ad085ea1223e3689645b
  (parent ACT terminal commit; its own ENTRY 72f01ec/63f315f and SUBJECT b78d0d7/69dfe63 both exist with matching trees)
- Parent evidence root conserved byte-for-byte (REPORT.md + SHA256SUMS unchanged).
- Protected stash preserved: stash@{0} SEP01-baseline-vscode
- Foreign /private/tmp prunable worktrees NOT touched.

## Toolchain (actual, resolved in execution context)
- bun 1.4.4 ($HOME/.bun/bin/bun)
- node v26.0.0 (/opt/homebrew/bin/node)
- dafny 4.11.0 (/run/current-system/sw/bin/dafny)

## W0 dispositions (conserved recon; R1/R2/R3/R4/R5/R6/R7)
- R1 confirmed (real approval producer absent) — REPAIRED (see below).
- R2 confirmed (default registry allocated into stale options) — REPAIRED.
- R3 confirmed (replay recaptured fresh baseline) — REPAIRED.
- R4 confirmed (Date.now default; budget checked after provider promise) — REPAIRED.
- R5 confirmed (operation-id fallback; host approval key fell back) — REPAIRED.
- R6 confirmed (parent 36 tests lacked the 41 adapter tests) — CLOSED: 77 inherited green.
- R7 confirmed (no successor formal qualification) — CLOSED: see W2.

## W1 repairs (bounded, one cycle; production delta)
- native-formatter-approval-grants.ts (NEW): bounded host-owned grant store keyed by
  runtime toolCallId + exact path; fail-closed at capacity; revoke on deny/malformed.
- vscode-session-host.ts: wraps the INCUMBENT requestToolApproval callback to record a
  grant on an approved format_document decision (bound to toolCallId + input.path), and
  forwards the consumer predicate formatDocumentIsOperationApproved(operationId, requestPath)
  into createVscodeExtraTools. No auto-approval added.
- vscode-runtime-builder.ts: option signature widened to (operationId, requestPath).
- native-document-formatter-vscode-host.ts: R2 single invocationLifecycle owner closed over
  by depsFor (removed stale effectiveOptions path); approvalBound + applyPlan check
  (trustedCallId, requestPath); host consumes invocation.trustedCallId; approvalKey never
  falls back to operation id; return type accepts invocation binding.
- native-document-formatter.ts: R3 reserves the logical binding BEFORE capturing a fresh
  baseline and excludes the mutable version from the key (identical replay observes the
  original terminal result; changed path/URI/authority is a conflict); R4 default clock is
  performance.now (monotonic, receiver preserved) and an exhausted/invalid budget refuses
  provider_timeout BEFORE the provider promise is created.
- format-document-tool.ts: R5 refuses (authority_unavailable) when context.toolCallId is
  absent/empty/non-string, BEFORE the host runner; retired locally-minted operation id fallback.

## W2 mandatory formal qualification (FIRST ACTUAL PRODUCTION of the successor)
- tools/formal-verification/verification/sdt02c2c1.registered-formatter-lifecycle.dfy
- tools/formal-verification/verification/sdt02c2c1.correspondence-harness.dfy
- dafny verify: 44 verified, 0 errors (raw/dafny-verify.log).
- No assume/axiom/verify-false; explicit named premises P1..P6.
- Families C1-F1..C1-F6 with positive and negative nonvacuous witnesses.
- `dafny run --target:py` harness: 32 oracle rows (GNT 6, ADM 7, EFF 6, LIFE 8, ING 3, OPT 2).

## W3 executable correspondence + negative controls
- apps/vscode/src/sdk/sdt02c2c1c1.registered-composition.witness.test.ts (9 tests):
  real host/tool/grant-store/default-registry positive commit, authority negatives,
  R3 terminal replay, R5 trusted-identity refusal, R4 exhausted budget, R1 activation
  revocation, and GNT/ING/OPT correspondence rows equal to the Dafny oracle.
- 3 isolated negative controls (all discriminate, exit 1):
  r2-default-registry-disconnect (provider=2 vs 1), r1-authority-mutation (provider=1 vs 0),
  r3-replay-mutation (operation_conflict vs committed). Production source untouched.

## W4 focused regression + mandatory gates
- 77 inherited focused tests green (41 editor-mutation + 16 formatter + 20 lifecycle) +
  9 new = 86 passed (raw/focused-86-tests.log).
- repository-hygiene gate: exit 0 (raw/gate-repository-hygiene.log).
- extension-typecheck (apps/vscode check-types): exit 0 (raw/gate-extension-typecheck.log).

## Honest evidence classification
- Model: verified (Dafny 44/0). Harness: executed (32 rows).
- Witness/controls: SYNTHETIC_REAL via controlled editor transport + clock; NOT live/native.
- NATIVE_LIVE_QUALIFICATION=NOT_EXECUTED ; ECONOMIC_EFFECT=UNMEASURED.
- NO_PUSH_NO_RELEASE_NO_VSIX=YES.
