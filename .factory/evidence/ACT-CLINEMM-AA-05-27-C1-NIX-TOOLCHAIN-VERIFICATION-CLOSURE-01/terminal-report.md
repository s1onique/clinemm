# ACT-CLINEMM-AA-05-27-C1-NIX-TOOLCHAIN-VERIFICATION-CLOSURE-01 — terminal report

ENTRY_HEAD=173b053a4b2c7087d5ba9c723255ff554fcac1b3
ENTRY_TREE=475649001434237e01a8d366e2d29f1198a378d7
QUALIFYING_HEAD=41f70e5b491392bac0a25bc18945f514748a2ac6
QUALIFYING_TREE=4843a5e74bbcde84cf5b8fb3be92ac82c7315f89
FINAL_HEAD=(evidence-only successor commit; see w4/final-head.txt written after commit)
FINAL_TREE=(see w4/final-head.txt)
FROZEN_DENOMINATOR=88 (predecessor ledger sha256 d25bb006d7d3b57dfcac7b5be433631a9ddf18a8002389ae1de81302608107ce unchanged)

T03_SOURCE_STATUS=DELIVERED (bounded Nix fixed version-probe through the incumbent operator producer/provider/consumer; T03 only, no other corpus row altered; no new occurrence).
T01_T02_UNCHANGED=true (not touched; out of scope).
PREDECESSOR_BYTES_CONSERVED=true (frozen aa0524/c1/c2 + aa0527 model/harness byte-identical to 173b053a; AA-05-27 workload-ledger and evidence dir diff vs 173b053a is empty; see w0/custody-digests.txt).

PRODUCTION_DELTA=Nix-only bounded extension. (1) apps/vscode/src/sdk/toolchain-verification-producer.ts TOOLCHAIN_VERIFICATION_CATALOG gains exactly one entry: { tool: nix, argv: ['--version'], identityPattern: /^nix \(Nix\) \d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/ }; the original four entries/order/argv/matchers are unchanged. (2) apps/vscode/src/sdk/vscode-run-commands-tool.ts TOOLCHAIN_READINESS_REQUIRED_TOOLS = ['bun','bunx','node','npx','nix']. (3) apps/vscode/src/extension.ts consent disclosure detail now derives the roster from TOOLCHAIN_VERIFICATION_CATALOG.map(e=>e.tool).join(', ') (so disclosure == minted/used roster); consent authority unchanged. No new command, no new consent mechanism, no shell, no PATH search, no retry, no automatic trigger.
CONSENT_ROSTER=bun, bunx, node, npx, nix (derived from the closed catalog; explicit five-identity disclosure; pre-extension subset grant excluding nix never launches nix).
FIXED_PROBE_AND_AUTHORITY: fixed identity nix, fixed argv ['--version'], shell:false, bounded execFile via incumbent produce, host-minted operator capability only, 15s default timeout, 16 KiB bound, abort honoured; version evidence is whole-output anchored match, never authenticates a binary.

NIX_POSITIVE_NEGATIVE_UNKNOWN: POSITIVE = real execFile success with anchored whole-output identity + accepted host observation -> VERIFIED_AVAILABLE + recorded=true + consumer KNOWN_AVAILABLE (observed row n2-positive). NEGATIVE = genuine isolated command-resolution negative in valid context -> OBSERVED_UNAVAILABLE + recorded=true + consumer KNOWN_UNAVAILABLE (n3-negative-resolution). UNKNOWN = fresh unobserved tool (n4-missing-unknown before=UNKNOWN/NO_TRUSTED_OBSERVATION) and any wrong/stale/foreign/revoked evidence (n4-wrong-context, n4-revoked). Non-qualifying outcomes (nonzero, wrong brand/bare version, malformed/trailing/multiline, timeout, abort, denied/forged/missing grant, provider reject/throw/dispose) record nothing (n3-*).
CONTEXT_LIFECYCLE: inherited C1/AA-05-24 semantics preserved (tool/environment/package/config-revision match, freshness <=600000, owner binding, disposal, invalidation). Wrong tool/env/pkg/config -> WRONG_TOOL/WRONG_ENVIRONMENT/WRONG_PACKAGE/CONFIGURATION_CHANGED; stale/future -> STALE_OBSERVATION; revoked/replaced/invalidated -> cleared (n4-revoked). Prior valid receipt is not re-labelled fresh (n4-prior-no-promotion; C2StatusRead launches=0).
FOUR_TOOL_CONSERVATION=true: all four original identities still verify VERIFIED_AVAILABLE independently (n5-four-regress allFiveVerified=true); their readiness does not depend on nix outcome (X5-d).

RED_GREEN_ABLATION: W0 RED at the real producer: genuine operator capability for nix refused unknown_tool_identity, zero nix children launched (sentinelCount=0), consumer omitted nix (w0/red-probe.log). ABLATION: removing ONLY the single nix catalog entry (successor witnesses held unchanged) made the positive C1 witness fail at the intended semantic assertions (12 failed / 5 passed, exit 1; w2/ablation-omit-nix-catalog.log); restore -> GREEN 17/17 (w2/ablation-restored-green.log). RESTORED source == committed.

DAFNY_VERIFY_AUDIT_MUTANTS (Dafny pin 4.11.0): dafny verify aa0527c1.nix-toolchain-verification.dfy -> 75 verified, 0 errors (exit 0); dafny audit -> 0 findings (exit 0); dafny verify/audit aa0527c1.correspondence-harness.dfy -> 6 verified 0 errors / 0 findings. Model sha256 6ff8632e...; harness sha256 2ff7da13.... Mutants (7, one per X1-X7, ISOLATED /tmp copies only): all rejected with semantic proof failure at intended lemma => ALL_MUTANTS_REJECTED=True; base re-verified => BASE_RESTORED_GREEN=True (w3/mutants.log, w3/mutants-receipt.json). See w3/formal/verify-audit.log.
DIRECT_ORACLE_CORRESPONDENCE: compiled oracle (dafny run --target:py) emitted 20 AA0527C1_ROW rows derived from the verified successor decisions; comparator w3/compare-rows.py vs real-seam observed rows -> CORRESPONDENCE_PASS: oracle_rows=20, observed_rows=17, matched_rows=17, model_only=3 (m-version-not-devshell, m-no-grant-from-readiness, m-frozen-88-unchanged), observed_only=0, mismatches=[], oracle_sha256=55df29b3..., observed_sha256=6a136d18... (w3/w3-receipt.json, w3/oracle-rows.txt, w3/observed-rows.txt).
PERTURBATION_CONTROLS: 18 controls, all rejected => SELFTEST_ALL_REJECTED=True (missing/extra/duplicate/malformed rows, mismatched value, old_grant_starts_nix, wrong_argv, false_recorded_on_inconclusive, false_positive_status, false_negative_status, producer_consumer_mismatch, wrong_context_age, mistaken_observation_promotion, false_test_devshell_completion, fabricated_correspondence, flip_only_nix_readiness_facts_unchanged, flip_only_recorded_status_outcome_unchanged).

SHORT_GATES (on committed QUALIFYING subject; independent exit recorded):
- repository-hygiene: PASS (REPO_HYGIENE_EXIT=0) — w4/repo-hygiene.log (SUBJECT_HEAD/TREE recorded).
- extension-typecheck (apps/vscode tsc --noEmit): TSC_EXIT=0 — w4/extension-typecheck.log (SUBJECT_HEAD/TREE recorded).
- focused biome lint (apps/vscode bun run lint): LINT_EXIT=0 — w4/vscode-lint.log (after removing one unused import in the new witness test).
- focused witnesses: C1 witness 17/17; aa0527 provenance 7/7? (5-file bundle 73/73); vscode-run-commands-tool.test.ts 47/47. NOTE: vscode-run-commands-tool.background-state.test.ts fails 6/6 with 'JSON Parse error: Unexpected EOF' — CAUSALITY CONFIRMED PRE-EXISTING/environmental (reverting only the roster line to four tools still fails 6/6 identically); NOT caused by the Nix change and out of ACT scope.

LEDGER_SETTLEMENT: host-verified children repository-hygiene + extension-typecheck; root semantic_attestation (attest_completion) after the evidence commit. No outstanding mandatory obligations.

MODEL_SELECTION=NOT_EXECUTED
LIVE_READINESS=UNKNOWN
LIVE=NOT_OBSERVED
ARTIFACT=UNBOUND
UX_IMPROVEMENT=UNMEASURED

A valid semantic attestation is NOT an execution or live verification of Nix.
RESIDUAL / OPERATOR HANDOFF: source D1 does not close live readiness. Only after ordinary operator-managed dogfood artifact install: bind exact source/version/VSIX digest and context, open a trusted workspace, choose the existing Verify Configured Toolchain action and confirm the explicit five-identity check, inspect the bounded Nix result + consumer diagnostic (UNKNOWN if no matched/trusted receipt), and independently validate the intended Nix devshell/test under ordinary operator authorization. No automatic probe, recovery loop, installation, reconfiguration or Nix command from this ACT.
No claim about historical original shell admission, all 88 objectives completed, Nix environment readiness, or approval reduction. Stop at bounded source qualification.
