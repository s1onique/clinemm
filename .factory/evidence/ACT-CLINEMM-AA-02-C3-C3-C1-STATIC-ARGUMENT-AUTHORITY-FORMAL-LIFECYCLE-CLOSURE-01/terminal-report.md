# ACT-CLINEMM-AA-02-C3-C3-C1-STATIC-ARGUMENT-AUTHORITY-FORMAL-LIFECYCLE-CLOSURE-01

Terminal disposition: **D1 AA02_C3_C3_C1_STATIC_ARGUMENT_AUTHORITY_SOURCE_QUALIFIED**

## Parent and qualifying source identity

- Parent repair commit: `7a8f549419be064fe2b6837f8c55d3c1ed7ead9b`
  (tree `b682c8b6632781f90c8c0a9152ff7f8386945c9d`, parent `451846b99174933495b790c299a6a8661806b0c5`).
  No production change was made in this ACT; the bounded C3-C3 correction in
  `sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts` is
  unchanged and re-qualified, not re-designed.
- Qualifying subject commit: `c9e19cb69717455d47fa6cfe99684330ea040203`,
  tree `5b26f57e8c9e99bab926b9ad0142a0cb525baadc`. Tracked/staged tree clean at
  every gate run (evidence root untracked until the final evidence commit).
- Evidence-only commit follows this report; no qualifying source changed after the gates.

## Delivered artifacts (formal + correspondence, no production change)

- `tools/formal-verification/verification/aa02c3c3c1.literal-argument-authority.dfy` (model; sha256 `ddba781c…`)
- `tools/formal-verification/verification/aa02c3c3c1.correspondence-harness.dfy` (executed oracle harness; sha256 `544705fc…`)
- `tools/formal-verification/verification/aa02c3c3c1.formal-verify.ts` (producer; sha256 `823dca6e…`)
- `tools/formal-verification/verification/aa02c3c3c1.formal-correspondence.ts` (runner)
- `apps/vscode/src/sdk/__tests__/act-clinemm-aa-02-c3-c3-c1.formal-correspondence.test.ts` (26-test correspondence suite)

## New-family authority contract (precise)

A simple-command leaf whose rendered argv is opaque may leave the
`rendered-opaque` refusal ONLY when the trusted parser helper (protocol v3+,
`argProvenance` present, length == argv length, every element `static`, argv
length > 0) proves every argv element static AND the command NAME does not
render opaque. The AST already fixed operator boundaries; a metacharacter
inside a parser-proven argument is DATA. Nothing else changes: the R5 hard
floor, the V1 safe rule, the R0 path-authority binding gate, the source-bound
requirement and the delegated task-ALL grant remain the only sources of
authority.

## P1–P6 and non-vacuity

Producer `dafny verify`: 59 verified, 0 errors, 0 timeouts; `dafny audit`: 0 findings;
no-bypass static scan CLEAN (no `assume`, `{:axiom}`, `{:verify false}`, `expect`, bodyless declarations).
Roster: 38 lemmas, 37 required lemmas present (missing 0), 6 witness methods present (missing 0).

- P1 parser-authenticated literal interpretation vs shell syntax, no authority from literal status alone;
- P2 incomplete/unavailable/stale/invalid/mismatched provenance or binding cannot justify an automatic decision;
- P3 member/batch governing refusal and hard-deny precedence truthful;
- P4 required execution plan, containment, owner/task grant and revalidation survive qualified admission;
- P5 completed qualified automatic occurrence: 0 publications, 0 waits, 1 admitted lifecycle, bound terminal;
- P6 equivalent representations do not amplify authority (quoting pair conserved).
Non-vacuity: witness methods P1–P6 + negative controls 1–5 compiled and executed through the harness;
25 executed oracle rows (8 LEAF + 12 REQ + 5 LIFE) compared against the real production seam.

## RED / necessity provenance

Parent C3-C3 did not commit a separate evidence bundle; the historical RED receipt is
NOT reproduced here and is not claimed. The necessity of the correction is re-derived
on this subject: the executed model carries `ClassifyLeafPreFix` columns and the
correspondence suite (test 12) drives the REAL production classifier with a
provenance-ablated v2 parser result, observing exactly the model's PRE-FIX column
(`rendered-opaque` / not authorized) against the corrected column
(`no-rule-match` / authorized) for the literal leaf and the hard-floor leaf.

## Executed model correspondence (per row, named outputs)

All 26 tests pass against named outputs of the executed verified model
(`correspondence/model-oracle-rows.txt`):

- LEAF (8 rows): STATIC_LITERAL_SINGLE_QUOTED (no-rule-match/true), STATIC_LITERAL_DOUBLE_QUOTED
  (same), DYNAMIC_ARGUMENT (rendered-opaque/false), LEGACY_PROTOCOL (rendered-opaque/false),
  NAME_OPAQUE (rendered-opaque/false), HARD_FLOOR_LITERAL (never-auto-approve/false),
  SAFE_RULE (auto-approve-eligible/true), DETERMINATE_NO_RULE (no-rule-match/true).
- REQ (12 rows): LITERAL_SINGLE / LITERAL_BATCH / PIPELINE_CONTROL allow with
  `risk_v2_structured_promotion`; DYNAMIC_UNPROVEN / LEGACY_UNPROVEN / NAME_OPAQUE_REQUEST /
  HARD_FLOOR_REQUEST / UNBOUND_PATH / UNBOUND_SOURCE ask with
  `host_mode_all_opaque_authority_indeterminate`; HARD_DENY_REQUEST deny `host_hard_deny`;
  ALL_SAFE_MULTI allow `host_mode_all_seatbelt_required`; MANUAL_MODE ask `host_mode_manual`.
- LIFE (5 rows): LITERAL_AUTO and LITERAL_AUTO_BATCH allow `risk_v2_structured_promotion`
  (0 publish, 0 wait, admitted 1, terminal 1, constraint counts 2/2); LITERAL_UNPROVEN_ASK ask
  `host_mode_all_opaque_authority_indeterminate` (publish 1, wait 1, admitted 0, terminal 0);
  LITERAL_REVOKED allow-decision with 0 admission and error terminal; LITERAL_HARD_DENY deny
  with zero counters.

## New-family production lifecycle and constraint counts

Real composed seam (`fixtures/aa02c3c1.composed-lifecycle-seam.ts`: real normalizer, host
authorization closure, trusted `MvdanShHelper`, atomic evaluator, coordinator card/phase
writer, runtime admission/revalidation, intercepted executor) under the bound effective task
ALL grant and `sandboxMode: "seatbelt-experimental"`:

- LITERAL_AUTO: decision allow/`risk_v2_structured_promotion`, 0 manual publications,
  0 distinct committed approval waits, 1 admitted occurrence, 1 correlated terminal result,
  constraints 2/2 (`hardened-execution-plan`, `mandatory-seatbelt-containment`).
- LITERAL_AUTO_BATCH: same counters; per-member invocations of one admitted occurrence, all
  bound to the same toolCallId.
- LITERAL_UNPROVEN_ASK (helper unavailable): ask/`host_mode_all_opaque_authority_indeterminate`,
  1 card publication, 1 distinct committed wait, 0 admissions before and after operator refusal.
- LITERAL_REVOKED: ALLOW decision recorded, override revoked before dispatch, 0 admissions,
  error terminal (no stale admission).
- LITERAL_HARD_DENY: deny at the evaluator seam with the production host deny rule
  (`host_hard_deny`) and zero lifecycle counters at the composed seam (production hard-deny
  path via `cancel_command` malformed input).

## Conservative controls

Dynamic / legacy-v2 / opaque-NAME / hard-floor / unbound-path / unbound-source / manual-mode
all refuse (ask) or deny; the hard floor strengthens ASK and never allows; unbound R0 evidence
or an unbound parser source blocks promotion; the negative comparator control shows the
leaf, request and lifecycle comparators reject deliberately inconsistent values.

## Executed exact-subject gates

- `raw/gate-00-subject.log` — HEAD `c9e19cb6…`, tree `5b26f57e…`, clean tracked/staged.
- `raw/gate-01-repository-hygiene.log` — `bun factory/scripts/check-repository-hygiene.ts` PASS exit 0
  (24221 tracked paths, 0 ephemeral root fixtures, 0 non-portable paths).
- `raw/gate-02-extension-typecheck.log` — `cd apps/vscode && bun run check-types` exit 0.
- `raw/gate-03-aa02-regression.log` — `vitest run src/sdk/__tests__/act-clinemm-aa-02-*`: 6 files passed /
  4 oracle-gated skipped, 51 tests passed / 71 skipped, 0 failed, exit 0.
- `raw/gate-04-correspondence.log` — `AA02C3C3C1_CORRESPONDENCE=PASS`, SUBJECT_HEAD/TREE bound,
  `ORACLE_ROWS=25`, `VITEST_TOTAL=26 VITEST_PASSED=26 VITEST_FAILED=0 FAILURES=0`, exit 0.
- `raw/gate-05-core-command-policy.log` — core command-policy suite: 32 passed / 2 pre-existing
  failed suites (`structured-command-risk.phase2-provenance.test.ts` needs the v3 host-built helper;
  `path-authority.temporary-external.test.ts`), 1052 passed / 65 skipped, exit 1 (pre-existing,
  identical to parent C3-C2-C1).
- `raw/gate-06-c3c3-corpus.log` — frozen 22-row Factory corpus suite: 7/7 pass, exit 0.
- `raw/gate-07-c3c1-correspondence-regression.log` — AA-02-C3-C1 correspondence runner PASS, 16/16,
  14 oracle rows, exit 0.
- `raw/gate-08-containment-seatbelt-regression.log` — `seatbelt-all-r5-authority-implementation01.c1-green`:
  6/6 pass, exit 0.
- `raw/gate-09-parent-manifest-verify.log` — parent C3-C2 manifest 17/17 OK; parent C3-C2-C1
  manifest 20/20 OK.
- Formal producer: `correspondence/raw/01-formal-verify.log`, `correspondence/formal-verify-receipt.json`
  — `VERIFY_EXIT=0 VERIFIED=59 ERRORS=0 TIMEOUTS=0`, `AUDIT_EXIT=0 FINDINGS=0`, no-bypass CLEAN.

## Evidence identity, hashes and limitations

- Evidence root: `.factory/evidence/ACT-CLINEMM-AA-02-C3-C3-C1-STATIC-ARGUMENT-AUTHORITY-FORMAL-LIFECYCLE-CLOSURE-01/`
  with `SHA256SUMS` (verified after the evidence commit).
- Model / harness / producer hashes as recorded in `correspondence/aa02c3c3c1-correspondence-receipt.txt`.
- EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE. No OS-enforcement claim is made
  from a flag or an intercepted dispatch.
- Artifact status: NOT_PRODUCED (no VSIX built/installed; packaging is operator-owned).
- LIVE workload measurement: NOT_MEASURED; no population-wide impact is claimed from the corrected
  family alone. Residual approval friction outside this literal-argument family remains separate work.
